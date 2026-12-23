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
import { RodizioNotice } from './RodizioNotice'
import { PaulistaNotice } from './PaulistaNotice'
import { Onboarding } from './Onboarding'

type IconName =
  | 'dashboard'
  | 'lancamentos'
  | 'manutencao'
  | 'categorias'
  | 'ferramentas'
  | 'relogio'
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
  ferramentas: [
    'M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z',
    'M9 7h6',
    'M9 12h.01',
    'M12 12h.01',
    'M15 12h.01',
    'M9 16h.01',
    'M12 16h.01',
    'M15 16h.01',
  ],
  relogio: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M12 7v5l3.5 2'],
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
      { to: '/dashboard', label: 'Início', icon: 'dashboard' },
      { to: '/lancamentos', label: 'Lançamentos', icon: 'lancamentos' },
      { to: '/ferramentas', label: 'Ferramentas', icon: 'ferramentas' },
    ],
  },
  {
    titulo: 'Carro',
    itens: [
      { to: '/manutencao', label: 'Manutenção', icon: 'manutencao' },
      { to: '/lembretes', label: 'Lembretes/IPVA', shortLabel: 'Lembretes', icon: 'lembretes' },
    ],
  },
  {
    titulo: 'Conta',
    itens: [
      { to: '/assinatura', label: 'Meu Plano', shortLabel: 'Plano', icon: 'plano' },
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

/** Barra inferior do celular: Início · Lançamentos · + · Ferramentas · Mais.
 *  O botão central "+" abre a folha rápida; o restante fica na folha "Mais". */
const ITENS_BARRA_ESQUERDA = TODOS_ITENS.filter((item) =>
  ['/dashboard', '/lancamentos'].includes(item.to),
)
const ITEM_FERRAMENTAS = TODOS_ITENS.find((item) => item.to === '/ferramentas')!
const ITENS_BARRA_INFERIOR = [...ITENS_BARRA_ESQUERDA, ITEM_FERRAMENTAS]

/** Links da folha rápida do botão central "+". */
const ACOES_RAPIDAS: { to: string; label: string; descricao: string; icon: IconName }[] = [
  {
    to: '/lancamentos',
    label: 'Novo lançamento',
    descricao: 'Ganhos, combustível e gastos do dia',
    icon: 'lancamentos',
  },
  {
    to: '/dashboard#tempo-online',
    label: 'Registrar horas',
    descricao: 'Tempo online por aplicativo',
    icon: 'relogio',
  },
  {
    to: '/ferramentas',
    label: 'Ferramentas',
    descricao: 'IPVA, meta do dia, custo por km e mais',
    icon: 'ferramentas',
  },
]

function navClassName({ isActive }: { isActive: boolean }) {
  return `app-nav-link flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium [&>svg]:h-5 [&>svg]:w-5 [&>svg]:flex-none ${
    isActive ? 'app-nav-active' : 'app-nav-idle'
  }`
}

function navClassNameCompacta({ isActive }: { isActive: boolean }) {
  return `app-nav-link flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-medium leading-tight [&>svg]:h-6 [&>svg]:w-6 ${
    isActive ? 'app-nav-active' : 'app-nav-idle'
  }`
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
  const [rapidoAberto, setRapidoAberto] = useState(false)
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
  const maisAtivo =
    location.pathname === '/categorias' ||
    [...itensMais, ...(ehAdmin ? [ITEM_ADMIN] : [])].some(
      (item) => location.pathname === item.to,
    )
  const secaoAtual =
    location.pathname === '/categorias'
      ? 'Categorias'
      : ([...TODOS_ITENS, ITEM_ADMIN].find((item) => location.pathname === item.to)?.label ??
        'MotoristaConta')

  const [ultimaRota, setUltimaRota] = useState(location.pathname)
  if (ultimaRota !== location.pathname) {
    setUltimaRota(location.pathname)
    setMaisAberto(false)
    setRapidoAberto(false)
  }

  useEffect(() => {
    if (!location.hash) return
    const timer = setTimeout(() => document.querySelector(location.hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150)
    return () => clearTimeout(timer)
  }, [location.pathname, location.hash])

  useEffect(() => {
    if (!maisAberto && !rapidoAberto) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMaisAberto(false)
        setRapidoAberto(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [maisAberto, rapidoAberto])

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
            <NavLink
              key={item.to}
              to={item.to}
              className={navClassNameCompacta}
              aria-label={item.label}
            >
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

        <main className="app-content px-4 py-6 pb-28 sm:px-6 md:pb-24 lg:px-8">
          <RodizioNotice />
          <PaulistaNotice />
          <SubscriptionNotice />
          <Outlet />
        </main>
      </div>

      {/* Celular: barra inferior Início · Lançamentos · + · Ferramentas · Mais */}
      <nav
        className="app-mobile-nav fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] pt-1.5 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 md:hidden"
        aria-label="Principal"
      >
        <div className="mx-auto flex max-w-lg items-end gap-1">
          {ITENS_BARRA_ESQUERDA.map((item) => (
            <NavLink key={item.to} to={item.to} className={(state) => `${navClassNameCompacta(state)} min-h-12 flex-1`}>
              <NavIcon name={item.icon} />
              <span>{item.shortLabel ?? item.label}</span>
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => setRapidoAberto(true)}
            aria-haspopup="dialog"
            aria-expanded={rapidoAberto}
            aria-label="Ações rápidas: novo lançamento, horas ou ferramentas"
            className="flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold leading-tight text-emerald-700 dark:text-emerald-300"
          >
            <span
              aria-hidden="true"
              className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-3xl font-light leading-none text-white shadow-lg shadow-emerald-600/30 ring-4 ring-white dark:ring-slate-900"
            >
              +
            </span>
            <span>Lançar</span>
          </button>
          <NavLink
            to={ITEM_FERRAMENTAS.to}
            className={(state) => `${navClassNameCompacta(state)} min-h-12 flex-1`}
          >
            <NavIcon name={ITEM_FERRAMENTAS.icon} />
            <span>{ITEM_FERRAMENTAS.shortLabel ?? ITEM_FERRAMENTAS.label}</span>
          </NavLink>
          <button
            type="button"
            onClick={() => setMaisAberto(true)}
            aria-haspopup="dialog"
            aria-expanded={maisAberto}
            className={`min-h-12 flex-1 ${navClassNameCompacta({ isActive: maisAtivo })}`}
          >
            <NavIcon name="mais" />
            <span>Mais</span>
          </button>
        </div>
      </nav>

      {/* Tablet/desktop: ação rápida global (no celular é o "+" central) */}
      <NavLink
        to="/lancamentos"
        aria-label="Novo lançamento"
        className="fixed bottom-6 right-6 z-30 hidden min-h-12 items-center gap-1.5 rounded-full bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-600/30 hover:bg-emerald-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 md:inline-flex"
      >
        <span aria-hidden="true" className="text-xl font-light leading-none">
          +
        </span>
        Lançar
      </NavLink>

      {rapidoAberto ? (
        <div
          className="sheet-backdrop fixed inset-0 z-40 flex items-end justify-center bg-black/40 md:hidden"
          role="presentation"
          onClick={() => setRapidoAberto(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="acoes-rapidas-titulo"
            className="sheet-panel max-h-[88dvh] w-full overflow-y-auto rounded-t-3xl bg-white p-4 dark:bg-slate-900"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 id="acoes-rapidas-titulo" className="text-base font-bold">
                O que você quer fazer?
              </h2>
              <button
                type="button"
                onClick={() => setRapidoAberto(false)}
                aria-label="Fechar ações rápidas"
                className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 [&>svg]:h-5 [&>svg]:w-5"
              >
                <NavIcon name="fechar" />
              </button>
            </div>
            <nav className="space-y-1" aria-label="Ações rápidas">
              {ACOES_RAPIDAS.map((acao) => (
                <NavLink
                  key={acao.label}
                  to={acao.to}
                  onClick={() => setRapidoAberto(false)}
                  className="sheet-link flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 [&>svg]:h-6 [&>svg]:w-6 [&>svg]:flex-none"
                >
                  <NavIcon name={acao.icon} />
                  <span>
                    <span className="block text-sm font-semibold">{acao.label}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {acao.descricao}
                    </span>
                  </span>
                </NavLink>
              ))}
            </nav>
          </div>
        </div>
      ) : null}

      {maisAberto ? (
        <div
          className="sheet-backdrop fixed inset-0 z-40 flex items-end justify-center bg-black/40 md:hidden"
          role="presentation"
          onClick={() => setMaisAberto(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="menu-mais-titulo"
            className="sheet-panel max-h-[88dvh] w-full overflow-y-auto rounded-t-3xl bg-white p-4 dark:bg-slate-900"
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
                    `sheet-link flex min-h-12 items-center gap-3 rounded-2xl px-3 py-2 text-sm font-medium [&>svg]:h-6 [&>svg]:w-6 [&>svg]:flex-none ${
                      isActive
                        ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                        : ''
                    }`
                  }
                >
                  <NavIcon name={item.icon} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
              <button
                type="button"
                onClick={logout}
                className="sheet-link flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-sm font-medium text-rose-700 dark:text-rose-300 [&>svg]:h-6 [&>svg]:w-6 [&>svg]:flex-none"
              >
                <NavIcon name="sair" />
                <span>Sair</span>
              </button>
            </nav>
          </div>
        </div>
      ) : null}

      <Onboarding />

      <Toast message={message} status={status} />
    </div>
  )
}
