export const GIS_SRC = 'https://accounts.google.com/gsi/client'

export const GOOGLE_SCOPES = [
  'openid',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/drive.file',
].join(' ')

export const DRIVE_RECONNECT_MESSAGE =
  'Drive desconectado. Toque em Reconectar Drive para voltar a sincronizar.'

export function driveReconnectError(message = DRIVE_RECONNECT_MESSAGE): Error {
  const error = new Error(message)
  error.name = 'DriveReconnectNeeded'
  return error
}

export function isDriveReconnectError(error: unknown): boolean {
  return error instanceof Error && error.name === 'DriveReconnectNeeded'
}

export function loadGisScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SRC}"]`)
  if (existing) {
    return new Promise((resolve, reject) => {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('Falha ao carregar Google Identity Services.')), {
        once: true,
      })
    })
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = GIS_SRC
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Falha ao carregar Google Identity Services.'))
    document.head.appendChild(script)
  })
}
