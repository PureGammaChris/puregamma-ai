import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'

export { IdentityError, legacyAuthHeaders, legacyBearerToken } from './context.ts'
export { extractSessionToken, rejectSpoofedIdentityHeaders, verifySessionToken } from './verify.ts'

export const name = 'puregamma-session-identity'

export interface Config {
  apiBaseUrl?: string
  cookieName?: string
}

export const Config: z<Config> = z.object({
  apiBaseUrl: z.string().default('http://127.0.0.1:8000'),
  cookieName: z.string().default('pg_session'),
})

/**
 * Host-side marker plugin. Tenant isolation is enforced by the session broker:
 * each PureGamma user gets a dedicated DSH Host whose providers read only that
 * user's verified session token file. This plugin does not install a shared
 * process identity and never reads PUREGAMMA_LEGACY_API_TOKEN.
 */
export function apply(_ctx: Context, _config: Config = {}): void {}

export default { apply, Config }
