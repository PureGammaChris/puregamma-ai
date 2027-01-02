import { readFileSync } from 'node:fs'

export class IdentityError extends Error {
  readonly status: 401 | 403
  constructor(status: 401 | 403, message: string) {
    super(message)
    this.name = 'IdentityError'
    this.status = status
  }
}

/**
 * User-scoped compatibility calls read the session token of the single
 * PureGamma user this Host serves. The broker writes that token only after
 * FastAPI `/me` accepts it. A process-wide shared end-user bearer is never
 * consulted.
 */
export function legacyBearerToken(): string {
  const file = process.env.PUREGAMMA_USER_SESSION_TOKEN_FILE?.trim()
  if (!file) {
    throw new IdentityError(401, 'PureGamma Harness Host is missing a verified user session token file')
  }
  let raw: string
  try {
    raw = readFileSync(file, 'utf8')
  } catch {
    throw new IdentityError(401, 'PureGamma Harness Host cannot read the verified user session token')
  }
  const token = raw.trim()
  if (!token) {
    throw new IdentityError(401, 'PureGamma Harness Host user session token is empty')
  }
  return token
}

export function legacyAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return { Accept: 'application/json', Authorization: `Bearer ${legacyBearerToken()}`, ...extra }
}
