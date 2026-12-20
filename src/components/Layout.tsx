import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useDrive } from '../drive/DriveContext'
import { DriveBadge } from './DriveBadge'
import { useSyncTimer } from '../hooks/useSyncTimer'
import { Toast } from './Toast'
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts'
import { NotificationsBell } from './NotificationsBell'
import { SubscriptionNotice } from './SubscriptionNotice'

type IconName =
  | 'dashboard'
  | 'lancamentos'
  | 'manutencao'
  | 'categorias'
  | 'lembretes'
  | 'plano'
  | 'configuracoes'
  | 'ajuda'
  | 'admin'
  | 'mais'
  | 'sair'
  | 'fechar'

const ICON_PATHS: Record<IconName, string[]> = {
  dashboard: ['M4 4h7v7H4z', 'M13 4h7v4h-7z', 'M13 10h7v10h-7z', 'M4 13h7v7H4z'],
  lancamentos: [
    'M6 3h12v18l-2-1.4L14 21l-2-1.4L10 21l-2-1.4L6 21z',
    'M9 8h6',
    'M9 12h6',
  ],
  manutencao: [
    'M14.5 6.5a4.2 4.2 0 0 1 5.6-4L17.4 5.2l.7 2.6 2.6.7a4.2 4.2 0 0 1-5.5 4.1L7 21H3v-4l8.4-8.2a4.2 4.2 0 0 1 3.1-2.3Z',
  ],
  categorias: [
    'M3.5 12.5v-9h9L21 12l-8.5 8.5z',
    'M8 8h.01',
  ],
  lembretes: [
    'M6 16v-5a6 6 0 1 1 12 0v5l1.5 3h-15z',
    'M10 21a2.2 2.2 0 0 0 4 0',
  ],
  plano: [
    'M3 8.5A2.5 2.5 0 0 1 5.5 6h13A2.5 2.5 0 0 1 21 8.5v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 15.5z',
    'M3 10h18',
  ],
  configuracoes: ['M5 7h14', 'M5 12h14', 'M5 17h14', 'M9 7a2 2 0 1 0 0 .01', 'M15 12a2 2 0 1 0 0 .01', 'M11 17a2 2 0 1 0 0 .01'],
  ajuda: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M9.5 9.3A2.6 2.6 0 1 1 12 12.4V14', 'M12 17.5h.01'],
  admin: ['M12 3l7 2.5V11c0 4.6-3 8-7 10-4-2-7-5.4-7-10V5.5z', 'm9 11.5 2 2 4-4.5'],
  mais: ['M5 12h.01', 'M12 12h.01', 'M19 12h.01'],
  sair: ['M14 4h5v16h-5', 'M10 8l-4 4 4 4', 'M6 12h11'],
  fechar: ['m6 6 12 12', 'M18 6 6 18'],
}

export function NavIcon({ name }: { name: IconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICON_PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

interface NavItem {
  to: string
  label: string
  shortLabel?: string
  icon: IconName
}

const GRUPOS: { titulo: string; itens: NavItem[] }[] = [
  {
    titulo: 'Principal',
    itens: [
      { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
      { to: '/lancamentos', label: 'Lançamentos', icon: 'lancamentos' },
    ],
  },
  {
    titulo: 'Gestão',
    itens: [
      { to: '/manutencao', label: 'Manutenção', icon: 'manutencao' },
      { to: '/categorias', label: 'Categorias', icon: 'categorias' },
      { to: '/lembretes', label: 'Lembretes', icon: 'lembretes' },
      { to: '/ferramentas', label: 'Ferramentas', icon: 'categorias' },
    ],
  },
  {
    titulo: 'Conta',
    itens: [
      { to: '/assinatura', label: 'Meu Plano', icon: 'plano' },
      { to: '/configuracoes', label: 'Configurações', shortLabel: 'Ajustes', icon: 'configuracoes' },
      { to: '/atalhos', label: 'Ajuda e atalhos', shortLabel: 'Ajuda', icon: 'ajuda' },
    ],
  },
]

const ITEM_ADMIN: NavItem = {
  to: '/admin',
  label: 'Painel administrativo',
  shortLabel: 'Admin',
  icon: 'admin',
}

const TODOS_ITENS = GRUPOS.flatMap((grupo) => grupo.itens)

/** Itens da barra inferior do celular; o restante fica na folha "Mais". */
const ITENS_BARRA_INFERIOR = TODOS_ITENS.filter((item) =>
  ['/dashboard', '/lancamentos', '/manutencao', '/lembretes'].includes(item.to),
)

function navClassName({ isActive }: { isActive: boolean }) {
  return `app-nav-link ${isActive ? 'app-nav-active' : 'app-nav-idle'}`
}

function iniciais(nome?: string | null) {
  if (!nome) return 'M'
  return nome
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((parte) => parte[0]?.toUpperCase())
    .join('')
}

export function Layout() {
  const { session, logout } = useAuth()
  const { isInitialSyncing, message, status, syncNow } = useDrive()
  const navigate = useNavigate()
  const location = useLocation()
  const [maisAberto, setMaisAberto] = useState(false)
  useKeyboardShortcuts(navigate, syncNow)
  useSyncTimer()

  const ehAdmin = session?.role === 'admin'
  const itensConta = ehAdmin
    ? GRUPOS.map((grupo) =>
        grupo.titulo === 'Conta' ? { ...grupo, itens: [...grupo.itens, ITEM_ADMIN] } : grupo,
      )
    : GRUPOS
  const itensMais = TODOS_ITENS.filter(
    (item) => !ITENS_BARRA_INFERIOR.some((barra) => barra.to === item.to),
  )
  const maisAtivo = [...itensMais, ...(ehAdmin ? [ITEM_ADMIN] : [])].some(
    (item) => location.pathname === item.to,
  )
  const secaoAtual =
    [...TODOS_ITENS, ITEM_ADMIN].find((item) => location.pathname === item.to)?.label ??
    'MotoristaConta'

  const [ultimaRota, setUltimaRota] = useState(location.pathname)
  if (ultimaRota !== location.pathname) {
    setUltimaRota(location.pathname)
    setMaisAberto(false)
  }

  useEffect(() => {
    if (!maisAberto) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMaisAberto(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [maisAberto])

  if (isInitialSyncing) {
    return (
      <div className="app-shell flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
        <img src="/icon-192.png" alt="" className="h-14 w-14 object-contain" />
        <div
          className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent"
          role="status"
          aria-label="Sincronizando"
        />
        <h2 className="text-lg font-bold">
          Sincronizando com o Google Drive…
        </h2>
        <p className="max-w-sm text-sm text-slate-500 dark:text-slate-400">
          Comparando a versão mais recente entre seu aparelho e a nuvem antes de carregar seus dados.
        </p>
      </div>
    )
  }

  return (
    <div className="app-shell min-h-dvh">
      {/* Desktop: sidebar completa */}
      <aside className="app-sidebar fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r p-5 lg:flex">
        <div className="flex items-center gap-3 pb-5">
          <img src="/icon-192.png" alt="" className="h-11 w-11 rounded-xl object-contain" />
          <div className="min-w-0">
            <p className="truncate text-lg font-bold tracking-tight">MotoristaConta</p>
            <p className="sidebar-subtle text-xs">Seu controle na estrada</p>
          </div>
        </div>

        <nav className="min-h-0 flex-1 space-y-6 overflow-y-auto pr-1" aria-label="Principal">
          {itensConta.map((grupo) => (
            <div key={grupo.titulo} className="space-y-1.5">
              <p className="nav-grupo-titulo">{grupo.titulo}</p>
              {grupo.itens.map((item) => (
                <NavLink key={item.to} to={item.to} className={navClassName}>
                  <NavIcon name={item.icon} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-separator mt-5 space-y-3 border-t pt-4">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-white/12 text-sm font-bold text-amber-200"
            >
              {iniciais(session?.name)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{session?.name}</p>
              <p className="sidebar-subtle truncate text-xs">{session?.email}</p>
            </div>
          </div>
          <DriveBadge />
          <button type="button" onClick={logout} className="btn-secondary w-full px-4 text-sm">
            <span className="h-5 w-5 [&>svg]:h-5 [&>svg]:w-5">
              <NavIcon name="sair" />
            </span>
            Sair
          </button>
        </div>
      </aside>

      {/* Tablet: rail compacta com ícone e rótulo curto */}
      <aside className="app-sidebar app-rail fixed inset-y-0 left-0 z-30 hidden w-24 flex-col border-r px-2 py-4 md:flex lg:hidden">
        <img src="/icon-192.png" alt="MotoristaConta" className="mx-auto h-11 w-11 object-contain" />
        <nav className="mt-5 min-h-0 flex-1 space-y-1 overflow-y-auto" aria-label="Principal">
          {[...TODOS_ITENS, ...(ehAdmin ? [ITEM_ADMIN] : [])].map((item) => (
            <NavLink key={item.to} to={item.to} className={navClassName} aria-label={item.label}>
              <NavIcon name={item.icon} />
              <span>{item.shortLabel ?? item.label}</span>
            </NavLink>
          ))}
        </nav>
        <button
          type="button"
          onClick={logout}
          className="btn-secondary mt-3 w-full flex-col gap-0.5 px-1 text-xs"
          aria-label="Sair"
        >
          <span className="h-5 w-5 [&>svg]:h-5 [&>svg]:w-5">
            <NavIcon name="sair" />
          </span>
          Sair
        </button>
      </aside>

      <div className="md:pl-24 lg:pl-72">
        <header className="app-topbar sticky top-0 z-20 border-b">
          <div className="mx-auto flex min-h-16 w-full max-w-[90rem] items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5">
              <img src="/icon-192.png" alt="" className="h-9 w-9 flex-none object-contain md:hidden" />
              <div className="min-w-0">
                <p className="truncate font-bold leading-tight md:hidden">MotoristaConta</p>
                <p className="hidden truncate text-sm font-bold leading-tight md:block">
                  {secaoAtual}
                </p>
                <p className="truncate text-xs leading-tight text-slate-500 dark:text-slate-400">
                  {session?.name?.split(' ')[0]}
                </p>
              </div>
            </div>
            <div className="flex flex-none items-center gap-2 sm:gap-3">
              <div className="hidden sm:block">
                <DriveBadge />
              </div>
              <NotificationsBell />
            </div>
          </div>
          <div className="px-4 pb-2 sm:hidden">
            <DriveBadge />
          </div>
        </header>

        <main className="app-content">
          <SubscriptionNotice />
          <Outlet />
        </main>
      </div>

      {/* Celular: barra inferior + folha "Mais" */}
      <nav
        className="app-mobile-nav fixed inset-x-0 bottom-0 z-30 border-t px-2 pt-1.5 md:hidden"
        aria-label="Principal"
      >
        <div className="mx-auto flex max-w-lg gap-1">
          {ITENS_BARRA_INFERIOR.map((item) => (
            <NavLink key={item.to} to={item.to} className={navClassName}>
              <NavIcon name={item.icon} />
              <span>{item.shortLabel ?? item.label}</span>
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => setMaisAberto(true)}
            aria-haspopup="dialog"
            aria-expanded={maisAberto}
            className={`app-nav-link ${maisAtivo ? 'app-nav-active' : 'app-nav-idle'}`}
          >
            <NavIcon name="mais" />
            <span>Mais</span>
          </button>
        </div>
      </nav>

      {maisAberto ? (
        <div
          className="sheet-backdrop fixed inset-0 z-40 flex items-end justify-center md:hidden"
          role="presentation"
          onClick={() => setMaisAberto(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="menu-mais-titulo"
            className="sheet-panel max-h-[88dvh] w-full overflow-y-auto rounded-t-3xl p-4"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-emerald-700 text-sm font-bold text-white dark:bg-emerald-600"
                >
                  {iniciais(session?.name)}
                </span>
                <div className="min-w-0">
                  <h2 id="menu-mais-titulo" className="truncate text-base font-bold">
                    {session?.name ?? 'Minha conta'}
                  </h2>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {session?.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMaisAberto(false)}
                aria-label="Fechar menu"
                className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 [&>svg]:h-5 [&>svg]:w-5"
              >
                <NavIcon name="fechar" />
              </button>
            </div>

            <div className="px-1 pb-2">
              <DriveBadge />
            </div>

            <nav className="space-y-1" aria-label="Mais opções">
              {[...itensMais, ...(ehAdmin ? [ITEM_ADMIN] : [])].map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMaisAberto(false)}
                  className={({ isActive }) =>
                    `sheet-link ${isActive ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200' : ''}`
                  }
                >
                  <NavIcon name={item.icon} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
              <button
                type="button"
                onClick={logout}
                className="sheet-link w-full text-left text-rose-700 dark:text-rose-300"
              >
                <NavIcon name="sair" />
                <span>Sair</span>
              </button>
            </nav>
          </div>
        </div>
      ) : null}

      <Toast message={message} status={status} />
    </div>
  )
}
