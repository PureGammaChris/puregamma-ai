import { IdentityError } from './context.ts'

export interface VerifyOptions {
  apiBaseUrl: string
  cookieName: string
}

export interface VerifiedSession {
  userId: string
  email: string
  role: string
  sessionVersion: number
  token: string
}

function cookieValue(header: string | undefined, name: string): string | undefined | null {
  if (!header) return undefined
  let found: string | undefined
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

export function extractSessionToken(headers: Record<string, string | string[] | undefined>, cookieName: string): string | undefined {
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

export function rejectSpoofedIdentityHeaders(headers: Record<string, string | string[] | undefined>): void {
  for (const name of ['x-user-id', 'x-puregamma-user-id', 'x-tenant-id', 'x-puregamma-tenant-id']) {
    const value = headers[name]
    if (value !== undefined && String(Array.isArray(value) ? value[0] : value).trim() !== '') {
      throw new IdentityError(403, 'browser-supplied identity headers are not accepted')
    }
  }
}

export async function verifySessionToken(token: string, options: VerifyOptions): Promise<VerifiedSession> {
  let response: Response
  try {
    response = await fetch(new URL('/me', options.apiBaseUrl), {
      method: 'GET',
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    })
  } catch {
    throw new IdentityError(401, 'identity verification is unavailable')
  }
  if (response.status === 401) throw new IdentityError(401, 'session is missing, expired or revoked')
  if (response.status === 403) throw new IdentityError(403, 'session is not authorized')
  if (!response.ok) throw new IdentityError(401, `identity verification failed with HTTP ${response.status}`)
  const payload = await response.json() as { user?: Record<string, unknown> }
  const user = payload.user
  if (user === undefined || typeof user.id !== 'string' || user.id.trim() === '') {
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
