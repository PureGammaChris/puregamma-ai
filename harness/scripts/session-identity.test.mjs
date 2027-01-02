import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createServer } from 'node:http'
import { IdentityError, legacyBearerToken } from '../plugins/session-identity/src/context.ts'
import { extractSessionToken, rejectSpoofedIdentityHeaders, verifySessionToken } from '../plugins/session-identity/src/verify.ts'
import { identifyRequest } from '../docker/identity.mjs'
import { HostManager, hostKey } from '../docker/hosts.mjs'

test('legacy providers fail closed without a verified user session token file', () => {
  const previousFile = process.env.PUREGAMMA_USER_SESSION_TOKEN_FILE
  const previousShared = process.env.PUREGAMMA_LEGACY_API_TOKEN
  delete process.env.PUREGAMMA_USER_SESSION_TOKEN_FILE
  process.env.PUREGAMMA_LEGACY_API_TOKEN = 'shared-token-must-not-be-used'
  try {
    assert.throws(() => legacyBearerToken(), IdentityError)
  } finally {
    if (previousFile === undefined) delete process.env.PUREGAMMA_USER_SESSION_TOKEN_FILE
    else process.env.PUREGAMMA_USER_SESSION_TOKEN_FILE = previousFile
    if (previousShared === undefined) delete process.env.PUREGAMMA_LEGACY_API_TOKEN
    else process.env.PUREGAMMA_LEGACY_API_TOKEN = previousShared
  }
})

test('legacy providers read only the current Host token file', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'pg-session-'))
  const file = path.join(dir, 'session.token')
  await writeFile(file, 'user-a-token\n', { mode: 0o600 })
  const previousFile = process.env.PUREGAMMA_USER_SESSION_TOKEN_FILE
  const previousShared = process.env.PUREGAMMA_LEGACY_API_TOKEN
  process.env.PUREGAMMA_USER_SESSION_TOKEN_FILE = file
  process.env.PUREGAMMA_LEGACY_API_TOKEN = 'shared-token-must-not-be-used'
  try {
    assert.equal(legacyBearerToken(), 'user-a-token')
    await writeFile(file, 'user-a-rotated\n', { mode: 0o600 })
    assert.equal(legacyBearerToken(), 'user-a-rotated')
    await writeFile(file, '\n', { mode: 0o600 })
    assert.throws(() => legacyBearerToken(), /empty/)
  } finally {
    if (previousFile === undefined) delete process.env.PUREGAMMA_USER_SESSION_TOKEN_FILE
    else process.env.PUREGAMMA_USER_SESSION_TOKEN_FILE = previousFile
    if (previousShared === undefined) delete process.env.PUREGAMMA_LEGACY_API_TOKEN
    else process.env.PUREGAMMA_LEGACY_API_TOKEN = previousShared
  }
})

test('browser-supplied identity headers are rejected', () => {
  assert.throws(() => rejectSpoofedIdentityHeaders({ 'x-user-id': 'user-b' }), /not accepted/)
  assert.throws(() => rejectSpoofedIdentityHeaders({ 'x-tenant-id': 'tenant-b' }), /not accepted/)
  rejectSpoofedIdentityHeaders({ cookie: 'pg_session=abc' })
})

test('session token extraction prefers bearer then cookie and never a user id header', () => {
  assert.equal(extractSessionToken({ authorization: 'Bearer cookie-or-jwt', cookie: 'pg_session=from-cookie' }, 'pg_session'), 'cookie-or-jwt')
  assert.equal(extractSessionToken({ cookie: 'theme=light; pg_session=from-cookie' }, 'pg_session'), 'from-cookie')
  assert.equal(extractSessionToken({ 'x-user-id': 'user-a' }, 'pg_session'), undefined)
  assert.throws(() => extractSessionToken({ cookie: 'pg_session=one; pg_session=two' }, 'pg_session'), /ambiguous/)
})

test('verifySessionToken asks FastAPI /me and fails closed on 401/403', async () => {
  const server = createServer((req, res) => {
    const auth = req.headers.authorization ?? ''
    if (auth === 'Bearer good') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ user: { id: 'user-a', email: 'a@example.test', role: 'user', session_version: 3 } }))
      return
    }
    if (auth === 'Bearer forbidden') {
      res.writeHead(403, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ detail: 'nope' }))
      return
    }
    res.writeHead(401, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ detail: 'Authentication required' }))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  const options = { apiBaseUrl: `http://127.0.0.1:${port}`, cookieName: 'pg_session' }
  try {
    const verified = await verifySessionToken('good', options)
    assert.equal(verified.userId, 'user-a')
    assert.equal(verified.token, 'good')
    await assert.rejects(() => verifySessionToken('expired', options), err => err instanceof IdentityError && err.status === 401)
    await assert.rejects(() => verifySessionToken('forbidden', options), err => err instanceof IdentityError && err.status === 403)
  } finally {
    await new Promise(resolve => server.close(resolve))
  }
})

test('identifyRequest never trusts a browser user id', async () => {
  await assert.rejects(
    () => identifyRequest({ headers: { 'x-user-id': 'user-b', cookie: 'pg_session=good' } }, { apiBaseUrl: 'http://127.0.0.1:9', cookieName: 'pg_session' }),
    err => err.status === 403,
  )
})

test('concurrent users acquire isolated Hosts and token files', async () => {
  const launched = []
  const manager = new HostManager({
    hostsRoot: await mkdtemp(path.join(tmpdir(), 'pg-hosts-')),
    dshBin: 'dsh',
    profile: 'puregamma',
    trustedHost: 'localhost',
    apiBaseUrl: 'http://127.0.0.1:8000',
    launch: async ({ tokenFile, home }) => {
      launched.push({ tokenFile, home })
      return { port: 4000 + launched.length, cookie: `dsh=${launched.length}`, child: { kill() {}, on() {} } }
    },
  })
  const [a, b] = await Promise.all([
    manager.acquire('user-a', 'token-a'),
    manager.acquire('user-b', 'token-b'),
  ])
  assert.notEqual(a.key, b.key)
  assert.equal(a.key, hostKey('user-a'))
  assert.notEqual(a.tokenFile, b.tokenFile)
  assert.notEqual(a.port, b.port)
  const again = await manager.acquire('user-a', 'token-a-2')
  assert.equal(again.port, a.port)
  assert.equal(launched.length, 2)
  const { readFile } = await import('node:fs/promises')
  assert.equal((await readFile(again.tokenFile, 'utf8')).trim(), 'token-a-2')
  assert.equal((await readFile(b.tokenFile, 'utf8')).trim(), 'token-b')
  await manager.releaseUser('user-a')
  await assert.rejects(() => readFile(again.tokenFile, 'utf8'))
  const relaunched = await manager.acquire('user-a', 'token-a-3')
  assert.equal(launched.length, 3)
  assert.equal((await readFile(relaunched.tokenFile, 'utf8')).trim(), 'token-a-3')
  assert.equal((await readFile(b.tokenFile, 'utf8')).trim(), 'token-b')
})
