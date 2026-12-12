import type { Context } from 'hono'
import { setCookie } from 'hono/cookie'
import type { AppEnv } from '../env'
import { createSession, signSessionValue, sessionCookieName, getAuthSecretFromEnv } from './session'
import { publicBaseUrl, useSecureCookies } from '../security/origin'

/** 세션을 만들고 서명된 세션 쿠키를 심는다. */
export async function startSession(c: Context<AppEnv>, userId: string): Promise<void> {
  const sessionId = await createSession(c.env.DB, userId)
  const signed = await signSessionValue(sessionId, getAuthSecretFromEnv(c.env))
  setCookie(c, sessionCookieName(), signed, {
    httpOnly: true,
    secure: useSecureCookies(publicBaseUrl(c.env, c.req.url, c.req.header('Origin'))),
    sameSite: 'Lax',
    maxAge: 30 * 24 * 60 * 60,
    path: '/',
  })
}
