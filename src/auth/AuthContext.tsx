import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  useEffect,
  type ReactNode,
} from 'react'
import type { GoogleSession } from '../types'
import { supabase } from '../services/supabase'
import { GOOGLE_SCOPES, driveReconnectError, loadGisScript } from './gis'
import {
  clearSession,
  isAuthenticated,
  loadSession,
  saveSession,
  sessionFromGoogleCredential,
  sessionFromGoogleProfile,
  touchSession,
} from './session'

interface TokenState {
  accessToken: string
  expiresAt: number
}

export type DriveTokenPrompt = '' | 'consent' | 'none'

const DRIVE_TOKEN_STORAGE_PREFIX = 'motoristaconta.driveToken.'

function driveTokenStorageKey(googleId: string): string {
  return `${DRIVE_TOKEN_STORAGE_PREFIX}${googleId}`
}

function loadStoredDriveToken(googleId: string | undefined): TokenState | null {
  if (!googleId || googleId === 'dev-bypass') return null
  try {
    const raw = sessionStorage.getItem(driveTokenStorageKey(googleId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<TokenState>
    if (
      typeof parsed.accessToken !== 'string'
      || typeof parsed.expiresAt !== 'number'
      || parsed.expiresAt <= Date.now() + 30_000
    ) {
      sessionStorage.removeItem(driveTokenStorageKey(googleId))
      return null
    }
    return { accessToken: parsed.accessToken, expiresAt: parsed.expiresAt }
  } catch {
    return null
  }
}

function saveStoredDriveToken(googleId: string | undefined, token: TokenState): void {
  if (!googleId || googleId === 'dev-bypass') return
  try {
    sessionStorage.setItem(driveTokenStorageKey(googleId), JSON.stringify(token))
  } catch {
    // O token continua válido em memória nesta página.
  }
}

function clearStoredDriveToken(googleId: string | undefined): void {
  if (!googleId) return
  try {
    sessionStorage.removeItem(driveTokenStorageKey(googleId))
  } catch {
    // Sem armazenamento disponível, não há o que limpar.
  }
}

interface AuthContextValue {
  session: GoogleSession | null
  ready: boolean
  accessToken: string | null
  loginWithCredential: (credential: string) => Promise<void>
  ensureDriveToken: (prompt?: DriveTokenPrompt) => Promise<string>
  loginDevBypass: () => void
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

function initialSession(): GoogleSession | null {
  const loaded = loadSession()
  if (!loaded || !isAuthenticated(loaded)) return null
  if (
    loaded.googleId === 'dev-bypass'
    && (!import.meta.env.DEV || import.meta.env.VITE_DEV_BYPASS_AUTH !== 'true')
  ) {
    return null
  }
  if (loaded.googleId !== 'dev-bypass') {
    try {
      if (!localStorage.getItem('motoristaconta.legacyDataOwner')) {
        localStorage.setItem('motoristaconta.legacyDataOwner', loaded.googleId)
      }
    } catch (error) {
      console.error('Falha ao identificar a base local legada:', error)
    }
  }
  return touchSession(loaded)
}

function clientId(): string {
  return import.meta.env.VITE_GOOGLE_CLIENT_ID ?? ''
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<GoogleSession | null>(initialSession)
  const [token, setToken] = useState<TokenState | null>(null)
  const [ready, setReady] = useState(!supabase)
  const tokenClientRef = useRef<GoogleTokenClient | null>(null)
  const pendingRef = useRef<{
    resolve: (value: GoogleTokenResponse) => void
    reject: (reason: Error) => void
  } | null>(null)

  useEffect(() => {
    const client = supabase
    if (!client) return
    let active = true
    const applySupabaseSession = async (user: {
      id: string
      email?: string
      user_metadata?: Record<string, unknown>
      identities?: Array<{ provider?: string; identity_data?: Record<string, unknown> }>
    } | null) => {
      if (!user) {
        if (active) setSession(null)
        return
      }
      let role: GoogleSession['role'] = 'driver'
      let accessBlocked = false
      const { data, error } = await client
        .from('profiles')
        .select('role, access_blocked')
        .eq('id', user.id)
        .maybeSingle()
      if (error) {
        console.error('Falha ao carregar o perfil do usuário:', error)
      } else if (data) {
        role = data.role === 'admin' ? 'admin' : 'driver'
        accessBlocked = data.access_blocked === true
      }
      if (!active) return
      const email = user.email ?? ''
      setSession({
        googleId: String(user.identities?.find((identity) => identity.provider === 'google')?.identity_data?.sub ?? user.id),
        supabaseUserId: user.id,
        name: String(user.user_metadata?.full_name ?? user.user_metadata?.name ?? email),
        email,
        role,
        accessBlocked,
        lastAccessAt: new Date().toISOString(),
      })
    }

    const { data: { subscription } } = client.auth.onAuthStateChange((_event, authSession) => {
      void applySupabaseSession(authSession?.user ?? null).finally(() => setReady(true))
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    setToken(loadStoredDriveToken(session?.googleId))
  }, [session?.googleId])

  const applyToken = useCallback(
    (response: GoogleTokenResponse): string => {
      if (response.error || !response.access_token) {
        console.error('Falha ao obter token do Google Drive:', response.error)
        if (
          response.error === 'interaction_required'
          || response.error === 'login_required'
          || response.error === 'consent_required'
          || response.error === 'access_denied'
        ) {
          throw driveReconnectError()
        }
        throw new Error('Não foi possível conectar ao Google Drive. Tente novamente.')
      }
      const expiresIn = Number(response.expires_in ?? 3600) * 1000
      const nextToken = {
        accessToken: response.access_token,
        expiresAt: Date.now() + expiresIn,
      }
      setToken(nextToken)
      saveStoredDriveToken(session?.googleId, nextToken)
      return response.access_token
    },
    [session?.googleId],
  )

  const ensureTokenClient = useCallback(async () => {
    const id = clientId()
    if (!id) throw new Error('VITE_GOOGLE_CLIENT_ID não configurado.')
    await loadGisScript()
    if (!window.google?.accounts.oauth2) {
      throw new Error('Google Identity Services indisponível.')
    }
    if (!tokenClientRef.current) {
      tokenClientRef.current = window.google.accounts.oauth2.initTokenClient({
        client_id: id,
        scope: GOOGLE_SCOPES,
        callback: (response) => {
          pendingRef.current?.resolve(response)
          pendingRef.current = null
        },
        error_callback: (error) => {
          console.error('Falha no popup do Google Drive:', error.type)
          pendingRef.current?.reject(
            error.type === 'popup_closed'
              ? driveReconnectError(
                  'Janela do Google fechada antes de concluir a conexão com o Drive.',
                )
              : driveReconnectError(),
          )
          pendingRef.current = null
        },
      })
    }
    return tokenClientRef.current
  }, [])

  const requestToken = useCallback(
    async (prompt: DriveTokenPrompt) => {
      const client = await ensureTokenClient()
      const response = await new Promise<GoogleTokenResponse>((resolve, reject) => {
        pendingRef.current = { resolve, reject }
        client.requestAccessToken({
          prompt,
          hint: session?.email || undefined,
        })
      })
      return applyToken(response)
    },
    [applyToken, ensureTokenClient, session?.email],
  )

  const ensureDriveToken = useCallback(
    async (prompt: DriveTokenPrompt = 'none') => {
      if (token && token.expiresAt > Date.now() + 30_000) {
        return token.accessToken
      }
      const stored = loadStoredDriveToken(session?.googleId)
      if (stored) {
        setToken(stored)
        return stored.accessToken
      }
      return requestToken(prompt)
    },
    [requestToken, session?.googleId, token],
  )

  const loginWithCredential = useCallback(async (credential: string) => {
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'google',
        token: credential,
      })
      if (error) throw error
      const user = data.user
      if (!user) throw new Error('O Supabase não retornou o usuário autenticado.')
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role, access_blocked')
        .eq('id', user.id)
        .maybeSingle()
      if (profileError) throw profileError
      const next = {
        ...sessionFromGoogleProfile({
          sub: String(user.identities?.find((identity) => identity.provider === 'google')?.identity_data?.sub ?? user.id),
          name: String(user.user_metadata.full_name ?? user.user_metadata.name ?? ''),
          email: user.email,
        }),
        supabaseUserId: user.id,
        role: profile?.role === 'admin' ? 'admin' as const : 'driver' as const,
        accessBlocked: profile?.access_blocked === true,
      }
      saveSession(next)
      setSession(next)
      return
    }
    const next = sessionFromGoogleCredential(credential)
    saveSession(next)
    setSession(next)
  }, [])

  const loginDevBypass = useCallback(() => {
    if (!import.meta.env.DEV || import.meta.env.VITE_DEV_BYPASS_AUTH !== 'true') return
    const next: GoogleSession = {
      googleId: 'dev-bypass',
      name: 'Motorista (teste)',
      email: 'dev@localhost',
      lastAccessAt: new Date().toISOString(),
    }
    saveSession(next)
    setSession(next)
  }, [])

  const logout = useCallback(() => {
    if (token?.accessToken && window.google?.accounts.oauth2) {
      window.google.accounts.oauth2.revoke(token.accessToken)
    }
    if (supabase) void supabase.auth.signOut().then(({ error }) => {
      if (error) console.error('Falha ao encerrar sessão Supabase:', error)
    })
    clearStoredDriveToken(session?.googleId)
    clearSession()
    setToken(null)
    setSession(null)
  }, [session?.googleId, token])

  const value = useMemo(
    () => ({
      session,
      ready,
      accessToken: token?.accessToken ?? null,
      loginWithCredential,
      ensureDriveToken,
      loginDevBypass,
      logout,
    }),
    [
      session,
      ready,
      token,
      loginWithCredential,
      ensureDriveToken,
      loginDevBypass,
      logout,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth precisa estar dentro de AuthProvider')
  }
  return ctx
}
