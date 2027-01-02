export class IdentityError extends Error {
  constructor(status, message) {
    super(message)
    this.name = 'IdentityError'
    this.status = status
  }
}

function cookieValue(header, name) {
  if (!header) return undefined
  let found
  for (const part of header.split(';')) {
    const trimmed = part.trim()
    const eq = trimmed.indexOf('=')
    if (eq <= 0) continue
    if (trimmed.slice(0, eq) !== name) continue
    if (found !== undefined) return null
    found = decodeURIComponent(trimmed.slice(eq + 1))
  }
  return found
}

export function extractSessionToken(headers, cookieName) {
  const authorization = headers.authorization ?? headers.Authorization
  const auth = Array.isArray(authorization) ? authorization[0] : authorization
  if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) {
    const token = auth.slice(7).trim()
    if (token) return token
  }
  const cookie = headers.cookie ?? headers.Cookie
  const cookieHeader = Array.isArray(cookie) ? cookie.join('; ') : cookie
  const value = cookieValue(typeof cookieHeader === 'string' ? cookieHeader : undefined, cookieName)
  if (value === null) throw new IdentityError(401, 'ambiguous session cookie')
  return value
}

export function rejectSpoofedIdentityHeaders(headers) {
  for (const name of ['x-user-id', 'x-puregamma-user-id', 'x-tenant-id', 'x-puregamma-tenant-id']) {
    const value = headers[name]
    if (value !== undefined && String(Array.isArray(value) ? value[0] : value).trim() !== '') {
      throw new IdentityError(403, 'browser-supplied identity headers are not accepted')
    }
  }
}

export async function verifySessionToken(token, { apiBaseUrl }) {
  let response
  try {
    response = await fetch(new URL('/me', apiBaseUrl), {
      method: 'GET',
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    })
  } catch {
    throw new IdentityError(401, 'identity verification is unavailable')
  }
  if (response.status === 401) throw new IdentityError(401, 'session is missing, expired or revoked')
  if (response.status === 403) throw new IdentityError(403, 'session is not authorized')
  if (!response.ok) throw new IdentityError(401, `identity verification failed with HTTP ${response.status}`)
  const payload = await response.json()
  const user = payload?.user
  if (!user || typeof user.id !== 'string' || user.id.trim() === '') {
    throw new IdentityError(401, 'identity verification returned no user')
  }
  return {
    userId: user.id,
    email: typeof user.email === 'string' ? user.email : '',
    role: typeof user.role === 'string' ? user.role : 'user',
    sessionVersion: typeof user.session_version === 'number' ? user.session_version : 0,
    token,
  }
}

export async function identifyRequest(req, options) {
  rejectSpoofedIdentityHeaders(req.headers)
  const token = extractSessionToken(req.headers, options.cookieName)
  if (!token) return undefined
  return verifySessionToken(token, options)
}

export function authStatus(error) {
  if (error instanceof IdentityError) return error.status
  if (error && typeof error === 'object' && (error.status === 401 || error.status === 403)) return error.status
  return 401
}
