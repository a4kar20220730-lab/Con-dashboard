export function isSameOriginMutation(requestUrl: string, origin: string | null, referer: string | null): boolean {
  try {
    const source = origin || (referer ? new URL(referer).origin : null)
    return Boolean(source && new URL(source).origin === new URL(requestUrl).origin)
  } catch {
    return false
  }
}

/** 이 PC 또는 사설망(내부망) 안에서만 닿는 호스트인지 판별한다. */
export function isLocalNetworkHost(hostname: string): boolean {
  if (hostname === 'localhost' || hostname === '[::1]') return true
  const ip = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(hostname)
  if (ip) {
    const [a, b] = [Number(ip[1]), Number(ip[2])]
    return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31)
  }
  // 점이 없는 PC 이름 또는 mDNS(.local) 이름
  return /^[a-z0-9_-]+$/i.test(hostname) || hostname.endsWith('.local')
}

/**
 * 쿠키/출처 검사의 기준 URL.
 * 내부망 모드는 IP·PC 이름·localhost 어느 주소로 접속해도 되도록 실제 요청 주소를 기준으로 하되,
 * HTTPS 프록시를 둔 경우를 위해 Origin이 APP_BASE_URL과 같으면 그 값을 사용한다.
 */
export function publicBaseUrl(env: { AUTH_MODE?: string; APP_BASE_URL?: string }, requestUrl: string, origin?: string): string {
  if (env.AUTH_MODE === 'local') return env.APP_BASE_URL && origin === env.APP_BASE_URL ? env.APP_BASE_URL : requestUrl
  return env.APP_BASE_URL || requestUrl
}

export function useSecureCookies(baseUrl: string): boolean {
  try {
    const url = new URL(baseUrl)
    return url.protocol !== 'http:' || !isLocalNetworkHost(url.hostname)
  } catch {
    return true
  }
}
