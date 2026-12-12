-- 내부망(AUTH_MODE=local) 아이디/비밀번호 로그인용 자격증명
CREATE TABLE IF NOT EXISTS local_credentials (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  password_hash TEXT NOT NULL
);
