#!/usr/bin/env node
/**
 * Production Harness edge. Authenticates every caller against FastAPI `/me`,
 * then proxies only to that user's isolated DSH Host. DSH remains a
 * single-operator runtime, so tenant isolation is process isolation.
 */
import { createServer, request as httpRequest } from 'node:http'
import { mkdir } from 'node:fs/promises'
import { identifyRequest, authStatus } from './identity.mjs'
import { HostManager } from './hosts.mjs'

const listenHost = process.env.HARNESS_LISTEN_HOST ?? '0.0.0.0'
const listenPort = Number(process.env.HARNESS_LISTEN_PORT ?? '3080')
const apiBase = (process.env.PUREGAMMA_LEGACY_API_URL ?? 'http://api:8000').replace(/\/+$/, '')
const cookieName = process.env.SESSION_COOKIE_NAME ?? 'pg_session'
const hostsRoot = process.env.PUREGAMMA_DSH_HOSTS_ROOT ?? '/var/lib/puregamma/dsh-hosts'
const dshBin = process.env.DSH_BIN ?? 'dsh'
const profile = process.env.HARNESS_PROFILE ?? 'puregamma'
const trustedHost = process.env.APP_DOMAIN ?? 'localhost'
const publicOrigin = process.env.PUREGAMMA_DSH_PUBLIC_ORIGIN
  ?? (process.env.APP_DOMAIN ? `https://${process.env.APP_DOMAIN}` : '')

let apiReady = false

const hosts = new HostManager({
  hostsRoot,
  dshBin,
  profile,
  trustedHost,
  apiBaseUrl: apiBase,
})

function json(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(body))
}

async function probeApi() {
  try {
    const response = await fetch(`${apiBase}/ready`)
    apiReady = response.ok
  } catch {
    apiReady = false
  }
}

function loginPage() {
  return `<!doctype html>
<html lang="zh"><head><meta charset="utf-8"><title>PureGamma Harness</title>
<style>
  body { font-family: ui-sans-serif, system-ui; background: #111; color: #f4f1ea; display: grid; place-items: center; min-height: 100vh; margin: 0; }
  form { display: grid; gap: 12px; width: min(360px, 92vw); }
  input, button { font: inherit; padding: 10px 12px; border-radius: 8px; border: 1px solid #444; }
  button { background: #f4f1ea; color: #111; font-weight: 600; }
  p, label { color: #c8c2b6; }
  #puzzle { position: relative; width: 320px; height: 120px; background: #222; }
  #piece { position: absolute; width: 42px; height: 42px; }
</style></head>
<body>
  <form id="login">
    <h1>PureGamma Harness</h1>
    <p>使用 PureGamma 账户登录。会话由服务端校验，浏览器不能指定用户身份。</p>
    <input name="email" type="email" autocomplete="username" required placeholder="email">
    <input name="password" type="password" autocomplete="current-password" required placeholder="password">
    <div id="puzzle"><img id="bg" alt="captcha" width="320" height="120"><img id="piece" alt=""></div>
    <label>拖动滑块完成验证 <input id="slider" type="range" min="0" max="278" value="0"></label>
    <button type="submit">登录</button>
    <p id="status"></p>
  </form>
  <script>
    const puzzle = { id: '', y: 0 };
    const bg = document.getElementById('bg');
    const piece = document.getElementById('piece');
    const slider = document.getElementById('slider');
    const status = document.getElementById('status');
    async function loadCaptcha() {
      const response = await fetch('/auth/captcha/puzzle');
      const data = await response.json();
      puzzle.id = data.captcha_id;
      puzzle.y = data.piece_y;
      bg.src = data.background;
      piece.src = data.piece;
      piece.style.top = data.piece_y + 'px';
      piece.style.left = slider.value + 'px';
    }
    slider.addEventListener('input', () => { piece.style.left = slider.value + 'px'; });
    document.getElementById('login').addEventListener('submit', async (event) => {
      event.preventDefault();
      status.textContent = '';
      const form = new FormData(event.target);
      const response = await fetch('/auth/email/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          email: form.get('email'),
          password: form.get('password'),
          captcha_id: puzzle.id,
          captcha_offset: Number(slider.value),
        }),
      });
      if (!response.ok) {
        status.textContent = '登录失败，请重试。';
        slider.value = '0';
        await loadCaptcha();
        return;
      }
      location.href = '/';
    });
    loadCaptcha().catch(() => { status.textContent = '验证码暂不可用。'; });
  </script>
</body></html>`
}

async function readBody(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  return Buffer.concat(chunks)
}

function originAllowed(req, upgrade) {
  if (req.headers['sec-fetch-site'] === 'cross-site') return false
  const origin = req.headers.origin
  if (origin === undefined) return !upgrade
  if (!publicOrigin) return true
  return origin === publicOrigin
}

const DROP_REQUEST = new Set([
  'host', 'cookie', 'authorization', 'origin', 'referer', 'connection', 'keep-alive',
  'proxy-authorization', 'proxy-connection', 'te', 'trailer', 'transfer-encoding', 'upgrade',
  'forwarded', 'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'x-real-ip',
  'x-user-id', 'x-puregamma-user-id', 'x-tenant-id', 'x-puregamma-tenant-id',
])

function proxyHeaders(req, host) {
  const headers = {}
  for (const [name, value] of Object.entries(req.headers)) {
    if (value === undefined || DROP_REQUEST.has(name) || name.startsWith('sec-websocket') || name === 'sec-fetch-site') continue
    headers[name] = value
  }
  headers.host = `127.0.0.1:${host.port}`
  if (host.cookie) headers.cookie = host.cookie
  if (req.headers.origin !== undefined) headers.origin = `http://127.0.0.1:${host.port}`
  return headers
}

function targetPath(url) {
  const parsed = new URL(url ?? '/', 'http://harness.internal')
  parsed.searchParams.delete('token')
  return `${parsed.pathname}${parsed.search}`
}

function proxy(req, res, host) {
  const upstream = httpRequest({
    hostname: '127.0.0.1',
    port: host.port,
    path: targetPath(req.url),
    method: req.method,
    headers: proxyHeaders(req, host),
  }, (up) => {
    const headers = { ...up.headers }
    delete headers['set-cookie']
    res.writeHead(up.statusCode ?? 502, headers)
    up.pipe(res)
  })
  upstream.on('error', () => {
    if (!res.headersSent) json(res, 502, { detail: 'Harness Host unavailable' })
  })
  req.pipe(upstream)
}

async function proxyApi(req, res) {
  const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : await readBody(req)
  const headers = { Accept: 'application/json' }
  if (req.headers['content-type']) headers['content-type'] = req.headers['content-type']
  if (req.headers.cookie) headers.cookie = req.headers.cookie
  if (publicOrigin) headers.origin = publicOrigin
  const upstream = await fetch(`${apiBase}${req.url}`, {
    method: req.method,
    headers,
    body,
    redirect: 'manual',
  })
  const out = { 'cache-control': 'no-store' }
  const setCookie = upstream.headers.getSetCookie?.() ?? []
  if (setCookie.length) out['set-cookie'] = setCookie
  const contentType = upstream.headers.get('content-type')
  if (contentType) out['content-type'] = contentType
  res.writeHead(upstream.status, out)
  res.end(Buffer.from(await upstream.arrayBuffer()))
}

async function admit(req, upgrade) {
  if (!originAllowed(req, upgrade)) {
    const error = new Error('origin rejected')
    error.status = 403
    throw error
  }
  const identity = await identifyRequest(req, { apiBaseUrl: apiBase, cookieName })
  if (!identity) {
    const error = new Error('Authentication required')
    error.status = 401
    throw error
  }
  const host = await hosts.acquire(identity.userId, identity.token)
  return { identity, host }
}

await mkdir(hostsRoot, { recursive: true, mode: 0o700 })
setInterval(() => { void probeApi() }, 5000)
void probeApi()

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://harness.internal')
  try {
    if (url.pathname === '/healthz' || url.pathname === '/health') {
      json(res, 200, { status: 'ok', service: 'puregamma-harness' })
      return
    }
    if (url.pathname === '/readyz' || url.pathname === '/ready') {
      json(res, apiReady ? 200 : 503, { status: apiReady ? 'ok' : 'unavailable', api: apiReady })
      return
    }
    if (url.pathname === '/login' && req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
      res.end(loginPage())
      return
    }
    if (url.pathname === '/auth/captcha/puzzle' || url.pathname === '/auth/email/login') {
      await proxyApi(req, res)
      return
    }
    if (url.pathname === '/auth/logout') {
      let userId
      try {
        const identity = await identifyRequest(req, { apiBaseUrl: apiBase, cookieName })
        userId = identity?.userId
      } catch {
        userId = undefined
      }
      await proxyApi(req, res)
      if (userId) await hosts.releaseUser(userId)
      return
    }
    if (url.pathname.startsWith('/assets/') || /\.(?:js|css|map|png|svg|ico|woff2?)$/.test(url.pathname)) {
      // Unauthenticated asset fetches still need a Host. Send browsers to login
      // rather than serving another tenant's bundle from a shared process.
      try {
        const { host } = await admit(req, false)
        proxy(req, res, host)
      } catch (error) {
        if (req.method === 'GET') {
          res.writeHead(303, { Location: '/login' })
          res.end()
          return
        }
        json(res, authStatus(error), { detail: error instanceof Error ? error.message : 'Authentication required' })
      }
      return
    }
    let admitted
    try {
      admitted = await admit(req, false)
    } catch (error) {
      if (authStatus(error) === 401 && req.method === 'GET') {
        res.writeHead(303, { Location: '/login' })
        res.end()
        return
      }
      json(res, authStatus(error), { detail: error instanceof Error ? error.message : 'Authentication required' })
      return
    }
    proxy(req, res, admitted.host)
  } catch (error) {
    json(res, 500, { detail: error instanceof Error ? error.message : 'internal error' })
  }
})

server.on('upgrade', async (req, socket, head) => {
  try {
    const { host } = await admit(req, true)
    const upstream = httpRequest({
      hostname: '127.0.0.1',
      port: host.port,
      path: targetPath(req.url),
      method: 'GET',
      headers: proxyHeaders(req, host),
    })
    upstream.on('upgrade', (up, upSocket, upHead) => {
      socket.write(`HTTP/1.1 101 Switching Protocols\r\n${Object.entries(up.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n')}\r\n\r\n`)
      if (upHead?.length) socket.write(upHead)
      if (head?.length) upSocket.write(head)
      upSocket.pipe(socket)
      socket.pipe(upSocket)
    })
    upstream.on('error', () => socket.destroy())
    upstream.end()
  } catch (error) {
    const status = authStatus(error)
    socket.write(`HTTP/1.1 ${status} ${status === 403 ? 'Forbidden' : 'Unauthorized'}\r\nConnection: close\r\n\r\n`)
    socket.destroy()
  }
})

server.listen(listenPort, listenHost, () => {
  console.log(`puregamma-harness listening on ${listenHost}:${listenPort}`)
})
