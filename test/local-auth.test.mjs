import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, test } from 'node:test'
import { createServer } from 'vite'

const vite = await createServer({ appType: 'custom', logLevel: 'error' })
after(() => vite.close())
const { readConfig } = await vite.ssrLoadModule('/src/server/config.ts')
const { createNodeApp } = await vite.ssrLoadModule('/src/server/app.ts')
const { openSqliteDatabase } = await vite.ssrLoadModule('/src/server/sqlite.ts')

const env = {
  AUTH_MODE: 'local',
  AUTH_SECRET: 'test-secret-with-more-than-thirty-two-characters',
  APP_BASE_URL: 'http://192.168.0.10:3000',
  INITIAL_ADMIN_EMAIL: 'admin',
}
const password = 'test-password-1'

function setup(t, extra = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'con-dashboard-local-auth-'))
  const database = openSqliteDatabase(join(directory, 'db.sqlite'), fileURLToPath(new URL('../migrations/', import.meta.url)))
  t.after(() => { database.close(); rmSync(directory, { recursive: true, force: true }) })
  const app = createNodeApp({ ...readConfig({ ...env, ...extra }).bindings, DB: database.db }, directory)
  const post = (path, body, origin = env.APP_BASE_URL) =>
    app.request(`${origin}/api/auth/${path}`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  return { app, post }
}

test('LAN mode allows private HTTP origins only', () => {
  for (const APP_BASE_URL of ['http://192.168.0.10:3000', 'http://10.1.2.3:3000', 'http://172.20.0.5:3000', 'http://office-pc:3000']) {
    assert.doesNotThrow(() => readConfig({ ...env, APP_BASE_URL }))
  }
  for (const APP_BASE_URL of ['http://8.8.8.8:3000', 'http://172.32.0.1', 'http://dashboard.example.com']) {
    assert.throws(() => readConfig({ ...env, APP_BASE_URL }), /APP_BASE_URL/)
  }
  assert.throws(() => readConfig({ ...env, AUTH_MODE: 'google' }), /APP_BASE_URL/)
  assert.throws(() => readConfig({ ...env, AUTH_MODE: 'none' }), /AUTH_MODE/)
})

test('admin bootstrap, pending signup, login and lockout', async (t) => {
  const { app, post } = setup(t)
  const me = async (response) => {
    const cookie = response.headers.get('set-cookie').split(';')[0]
    return (await (await app.request('/api/auth/me', { headers: { Cookie: cookie } })).json()).data
  }

  const admin = await post('local/register', { loginId: 'Admin', name: '관리자', password })
  assert.equal(admin.status, 200)
  assert.doesNotMatch(admin.headers.get('set-cookie'), /Secure/)
  assert.equal((await me(admin)).role, 'ADMIN')

  const user = await post('local/register', { loginId: 'worker1', name: '작업자', password })
  assert.equal((await me(user)).status, 'PENDING')
  assert.equal((await post('local/register', { loginId: 'worker1', name: '중복', password })).status, 409)
  assert.equal((await post('local/register', { loginId: 'worker2', name: '짧음', password: '1234' })).status, 400)

  // 접속 주소(localhost)가 APP_BASE_URL과 달라도 같은 출처면 허용
  assert.equal((await post('local/login', { loginId: 'admin', password }, 'http://localhost:3000')).status, 200)
  const evil = await app.request(`${env.APP_BASE_URL}/api/auth/local/login`, { method: 'POST', headers: { Origin: 'http://evil.example.com' } })
  assert.equal(evil.status, 403)

  for (let i = 0; i < 5; i++) assert.equal((await post('local/login', { loginId: 'worker1', password: 'wrong-password' })).status, 401)
  assert.equal((await post('local/login', { loginId: 'worker1', password })).status, 429)
})

test('local login endpoints are disabled in Google mode', async (t) => {
  const { post } = setup(t, { AUTH_MODE: 'google', APP_BASE_URL: 'http://localhost:3000' })
  assert.equal((await post('local/register', { loginId: 'admin', name: 'x', password }, 'http://localhost:3000')).status, 404)
})
