import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { mkdir, writeFile, chmod, rm, rename } from 'node:fs/promises'
import path from 'node:path'

const DROP_ENV = new Set([
  'PUREGAMMA_LEGACY_API_TOKEN',
  'JWT_SECRET',
  'SESSION_SECRET',
  'ENCRYPTION_MASTER_KEY',
  'POSTGRES_PASSWORD',
  'REDIS_PASSWORD',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
])

export function hostKey(userId) {
  return createHash('sha256').update(userId).digest('hex').slice(0, 32)
}

function hostEnv(base, extras) {
  const env = {}
  for (const [key, value] of Object.entries(base)) {
    if (value === undefined || DROP_ENV.has(key)) continue
    env[key] = value
  }
  return { ...env, ...extras }
}

export class HostManager {
  constructor(options) {
    this.hostsRoot = options.hostsRoot
    this.dshBin = options.dshBin
    this.profile = options.profile
    this.trustedHost = options.trustedHost
    this.apiBaseUrl = options.apiBaseUrl
    this.baseEnv = options.baseEnv ?? process.env
    this.launch = options.launch ?? defaultLaunch
    this.hosts = new Map()
    this.starting = new Map()
  }

  async acquire(userId, token) {
    const key = hostKey(userId)
    const existing = this.hosts.get(key)
    if (existing) {
      await this.writeToken(existing, token)
      return existing
    }
    const pending = this.starting.get(key)
    if (pending) {
      const host = await pending
      await this.writeToken(host, token)
      return host
    }
    const start = this.start(userId, key, token)
    this.starting.set(key, start)
    try {
      const host = await start
      this.hosts.set(key, host)
      return host
    } finally {
      this.starting.delete(key)
    }
  }

  async writeToken(host, token) {
    const tmp = `${host.tokenFile}.${process.pid}.${Date.now()}.tmp`
    await writeFile(tmp, `${token}\n`, { mode: 0o600 })
    await chmod(tmp, 0o600)
    await rename(tmp, host.tokenFile)
    await chmod(host.tokenFile, 0o600)
  }

  async start(userId, key, token) {
    const root = path.join(this.hostsRoot, key)
    const home = path.join(root, 'home')
    const tokenFile = path.join(root, 'session.token')
    await mkdir(home, { recursive: true, mode: 0o700 })
    await this.writeToken({ tokenFile }, token)
    const launched = await this.launch({
      dshBin: this.dshBin,
      profile: this.profile,
      trustedHost: this.trustedHost,
      home,
      tokenFile,
      apiBaseUrl: this.apiBaseUrl,
      env: hostEnv(this.baseEnv, {
        DSH_HOME: home,
        HOME: home,
        PUREGAMMA_USER_SESSION_TOKEN_FILE: tokenFile,
        PUREGAMMA_LEGACY_API_URL: this.apiBaseUrl,
      }),
    })
    const host = { userId, key, tokenFile, home, ...launched }
    launched.child?.on('exit', () => {
      if (this.hosts.get(key) === host) this.hosts.delete(key)
    })
    return host
  }

  async releaseUser(userId) {
    const key = hostKey(userId)
    const host = this.hosts.get(key)
    if (!host) return
    this.hosts.delete(key)
    host.child?.kill('SIGTERM')
    await rm(host.tokenFile, { force: true })
  }

  async close() {
    for (const host of this.hosts.values()) host.child?.kill('SIGTERM')
    this.hosts.clear()
  }
}

async function defaultLaunch({ dshBin, profile, trustedHost, env }) {
  const child = spawn(dshBin, ['--profile', profile, '--host', '127.0.0.1', '--port', '0', '--no-open', '--trusted-host', trustedHost], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env,
  })
  const ready = await waitForReady(child)
  const cookie = await exchangeLaunchToken(ready)
  return { child, port: ready.port, cookie }
}

function waitForReady(child) {
  return new Promise((resolve, reject) => {
    let buffer = ''
    const onData = (chunk) => {
      buffer += chunk.toString()
      const match = buffer.match(/dsh web: https?:\/\/127\.0\.0\.1:(\d+)\/\?token=([A-Za-z0-9._~-]+)/)
      if (!match) return
      cleanup()
      resolve({ port: Number(match[1]), token: match[2] })
    }
    const onExit = (code) => {
      cleanup()
      reject(new Error(`dsh exited before ready (${code})`))
    }
    const cleanup = () => {
      child.stdout?.off('data', onData)
      child.off('exit', onExit)
    }
    child.stdout?.on('data', onData)
    child.stderr?.on('data', (chunk) => process.stderr.write(chunk))
    child.on('exit', onExit)
  })
}

async function exchangeLaunchToken(ready) {
  const response = await fetch(`http://127.0.0.1:${ready.port}/?token=${encodeURIComponent(ready.token)}`, { redirect: 'manual' })
  const setCookie = response.headers.getSetCookie?.() ?? []
  return setCookie.map(item => item.split(';', 1)[0]).join('; ')
}
