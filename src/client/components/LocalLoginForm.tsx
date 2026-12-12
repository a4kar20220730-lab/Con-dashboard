import { useState, type FormEvent } from 'react'
import { useAuth } from '../context/AuthContext'
import { api } from '../lib/api'

const inputClass = 'w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-700 focus:border-blue-500 focus:outline-none'

/** 내부망 모드의 아이디/비밀번호 로그인·가입 폼 */
export function LocalLoginForm() {
  const { refetch } = useAuth()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [loginId, setLoginId] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const res = await api.post(`/api/auth/local/${mode}`, { loginId, name, password })
    if (res.status === 'success') {
      await refetch()
      return
    }
    setError(res.message ?? '요청에 실패했습니다')
    setBusy(false)
  }

  return (
    <form onSubmit={submit} className="space-y-2 text-left">
      <input className={inputClass} placeholder="아이디" aria-label="아이디" autoComplete="username" required value={loginId} onChange={(e) => setLoginId(e.target.value)} />
      {mode === 'register' && (
        <input className={inputClass} placeholder="이름" aria-label="이름" autoComplete="name" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
      )}
      <input className={inputClass} type="password" placeholder={mode === 'register' ? '비밀번호 (8자 이상)' : '비밀번호'} aria-label="비밀번호" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} required minLength={mode === 'register' ? 8 : undefined} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <button type="submit" disabled={busy} className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60">
        {mode === 'login' ? '로그인' : '가입하기'}
      </button>
      <button type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError('') }} className="w-full text-xs text-slate-500 underline">
        {mode === 'login' ? '처음이신가요? 계정 만들기' : '이미 계정이 있습니다'}
      </button>
    </form>
  )
}
