// Dev server talks to the backend on :8080; the bundled build is served by the backend, so it is same-origin.
export const apiBase = import.meta.env.VITE_API_BASE_URL ?? (import.meta.env.DEV ? 'http://localhost:8080' : '')
export class ApiError extends Error {
  fieldErrors: Record<string, string>
  constructor(message: string, fieldErrors: Record<string, string> = {}) {
    super(message)
    this.fieldErrors = fieldErrors
  }
}

let csrfToken = ''

export function resetCsrf() {
  csrfToken = ''
}

async function ensureCsrf() {
  if (!csrfToken) {
    const response = await fetch(`${apiBase}/api/v1/auth/csrf`, { credentials: 'include' })
    if (!response.ok) throw new Error('Unable to initialize CSRF protection')
    const data = await response.json()
    csrfToken = data.token
  }
  return csrfToken
}

export async function api(path: string, options: RequestInit = {}) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (options.method && options.method !== 'GET') headers['X-XSRF-TOKEN'] = await ensureCsrf()
  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    credentials: 'include',
    headers: { ...headers, ...(options.headers as Record<string, string> ?? {}) },
  })
  if (!response.ok) {
    let detail = ''
    let fieldErrors: Record<string, string> = {}
    try { const body = await response.json(); detail = body.message ?? ''; fieldErrors = body.fieldErrors ?? {} } catch { /* no body */ }
    throw new ApiError(detail || `Request failed (${response.status})`, fieldErrors)
  }
  const text = await response.text()
  return text ? JSON.parse(text) : null
}

export function publicFormUrl(formId: string) {
  return `${window.location.origin}/f/${formId}`
}
