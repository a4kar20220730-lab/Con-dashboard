/**
 * 내부망 전용 아이디/비밀번호 가입·로그인 (AUTH_MODE=local).
 * Google OAuth는 사설 IP 주소를 리디렉션 URI로 허용하지 않으므로 LAN 배포에서는 이 방식을 사용한다.
 * 아이디는 users.email 컬럼에 저장하며, 승인 절차는 Google 로그인과 동일하다.
 */
import { Hono, type Context } from 'hono'
import type { AppEnv } from '../env'
import { UserRepository } from '../repositories/UserRepository'
import { hashPassword, verifyPassword } from '../auth/password'
import { startSession } from '../auth/startSession'
import { fail } from '../../shared/types/common'

const app = new Hono<AppEnv>()

const LOGIN_ID = /^[a-z0-9._@-]{3,64}$/
const MAX_FAILURES = 5
const LOCK_MS = 5 * 60 * 1000
const MAX_PENDING_USERS = 100
const failures = new Map<string, { count: number; until: number }>()

async function readBody(c: Context<AppEnv>) {
  const body: any = await c.req.json().catch(() => null)
  const text = (value: unknown) => (typeof value === 'string' ? value : '')
  return {
    loginId: text(body?.loginId).trim().toLowerCase(),
    name: text(body?.name).trim(),
    password: text(body?.password),
  }
}

app.use('*', async (c, next) => {
  if (c.env.AUTH_MODE !== 'local') return c.json(fail('Not Found'), 404)
  return next()
})

app.post('/register', async (c) => {
  const { loginId, name, password } = await readBody(c)
  if (!LOGIN_ID.test(loginId)) return c.json(fail('아이디는 영문 소문자·숫자·. _ - @ 로 3~64자여야 합니다'), 400)
  if (!name || name.length > 40) return c.json(fail('이름을 1~40자로 입력해주세요'), 400)
  if (password.length < 8 || password.length > 128) return c.json(fail('비밀번호는 8~128자여야 합니다'), 400)

  const users = new UserRepository(c.env.DB)
  const isBootstrapId = c.env.DISABLE_ADMIN_BOOTSTRAP !== 'true' && c.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase() === loginId
  const grantAdmin = isBootstrapId && (await users.countAdmins()) === 0
  if (!grantAdmin && (await users.listByStatus('PENDING')).length >= MAX_PENDING_USERS) {
    return c.json(fail('승인 대기 계정이 너무 많습니다. 관리자에게 문의하세요'), 429)
  }
  if (await users.findByEmail(loginId)) return c.json(fail('이미 사용 중인 아이디입니다'), 409)

  const passwordHash = await hashPassword(password)
  let userId: string
  try {
    const user = await users.create({
      email: loginId,
      name,
      googleId: `local:${loginId}`,
      role: grantAdmin ? 'ADMIN' : 'USER',
      status: grantAdmin ? 'APPROVED' : 'PENDING',
    })
    userId = user.id
  } catch {
    return c.json(fail('이미 사용 중인 아이디입니다'), 409)
  }
  await c.env.DB.prepare('INSERT INTO local_credentials (user_id, password_hash) VALUES (?, ?)').bind(userId, passwordHash).run()
  await startSession(c, userId)
  return c.json({ status: 'success' })
})

app.post('/login', async (c) => {
  const { loginId, password } = await readBody(c)
  if (!LOGIN_ID.test(loginId) || !password || password.length > 128) {
    return c.json(fail('아이디 또는 비밀번호가 올바르지 않습니다'), 401)
  }
  const now = Date.now()
  const record = failures.get(loginId)
  if (record && record.until <= now) failures.delete(loginId)
  if ((failures.get(loginId)?.count ?? 0) >= MAX_FAILURES) {
    return c.json(fail('로그인 실패가 반복되었습니다. 5분 뒤 다시 시도해주세요'), 429)
  }
  // 해시 계산 전에 시도 횟수를 올려 동시 요청으로 제한을 넘지 못하게 한다.
  failures.set(loginId, { count: (failures.get(loginId)?.count ?? 0) + 1, until: now + LOCK_MS })

  const row = await c.env.DB
    .prepare('SELECT u.id AS id, c.password_hash AS password_hash FROM users u JOIN local_credentials c ON c.user_id = u.id WHERE u.email = ?')
    .bind(loginId)
    .first<{ id: string; password_hash: string }>()
  const ok = row ? await verifyPassword(password, row.password_hash) : (await hashPassword(password), false)
  if (!row || !ok) return c.json(fail('아이디 또는 비밀번호가 올바르지 않습니다'), 401)

  failures.delete(loginId)
  await new UserRepository(c.env.DB).updateLastLogin(row.id)
  await startSession(c, row.id)
  return c.json({ status: 'success' })
})

export default app
