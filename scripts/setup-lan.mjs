// 내부망 실행용 .env 를 처음 한 번 만든다. 이미 있으면 건드리지 않고 접속 주소만 안내한다.
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { createInterface } from 'node:readline/promises'

const envPath = new URL('../.env', import.meta.url)
const addresses = Object.values(networkInterfaces())
  .flat()
  .filter((net) => net && net.family === 'IPv4' && !net.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(net.address))
  .map((net) => net.address)

if (!existsSync(envPath)) {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  const adminId = ((await rl.question('관리자 아이디 [admin]: ')).trim() || 'admin').toLowerCase()
  rl.close()
  if (!/^[a-z0-9._@-]{3,64}$/.test(adminId)) {
    console.error('아이디는 영문·숫자·. _ - @ 로 3~64자여야 합니다.')
    process.exit(1)
  }
  writeFileSync(envPath, [
    'AUTH_MODE=local',
    `AUTH_SECRET=${randomBytes(32).toString('hex')}`,
    `INITIAL_ADMIN_EMAIL=${adminId}`,
    `APP_BASE_URL=http://${addresses[0] ?? 'localhost'}:3000`,
    'HOST=0.0.0.0',
    'PORT=3000',
    'DATABASE_PATH=./data/dashboard.sqlite',
    '',
  ].join('\n'))
  console.log(`\n.env 를 만들었습니다. 실행 후 아이디 "${adminId}" 로 가장 먼저 가입하면 관리자가 됩니다.`)
}

const env = readFileSync(envPath, 'utf8')
if (!/^AUTH_MODE=local\s*$/m.test(env)) console.log('\n주의: 기존 .env 에 AUTH_MODE=local 이 없어 Google 로그인 방식으로 실행됩니다.')
const port = /^PORT=(\d+)/m.exec(env)?.[1] ?? '3000'
console.log('\n접속 주소')
console.log(`  이 PC: http://localhost:${port}`)
for (const address of addresses) console.log(`  내부망: http://${address}:${port}`)
console.log('')
