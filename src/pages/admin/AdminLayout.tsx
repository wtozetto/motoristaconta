import { NavLink, Outlet } from 'react-router-dom'
import { NavIcon } from '../../components/Layout'

const LINKS = [
  { to: '/admin', label: 'Visão geral', icon: 'dashboard' },
  { to: '/admin/usuarios', label: 'Usuários', icon: 'admin' },
  { to: '/admin/assinaturas', label: 'Assinaturas', icon: 'plano' },
  { to: '/admin/pagamentos', label: 'Pagamentos', icon: 'lancamentos' },
  { to: '/admin/lembretes', label: 'Cobrança e lembretes', icon: 'lembretes' },
  { to: '/admin/configuracoes', label: 'Configurações', icon: 'configuracoes' },
] as const

export function AdminLayout() {
  return (
    <div className="admin-shell min-h-dvh">
      {/*
        Uma única navegação que muda de forma: barra superior com rolagem
        horizontal no celular/tablet e sidebar fixa no desktop.
      */}
      <aside className="admin-sidebar app-topbar sticky top-0 z-30 border-b lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-72 lg:flex-col lg:border-b-0 lg:border-r lg:p-5">
        <div className="mx-auto flex min-h-16 w-full max-w-[90rem] items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:mx-0 lg:min-h-0 lg:max-w-none lg:justify-start lg:px-0 lg:pb-5 lg:pt-0">
          <div className="flex min-w-0 items-center gap-2.5 lg:gap-3">
            <img
              src="/icon-192.png"
              alt=""
              className="h-9 w-9 flex-none rounded-xl object-contain lg:h-11 lg:w-11"
            />
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold tracking-tight lg:text-lg">
                MotoristaConta · Admin
              </h1>
              <p className="sidebar-subtle hidden text-xs lg:block">Painel administrativo</p>
            </div>
          </div>
          <NavLink to="/dashboard" className="btn-secondary admin-voltar flex-none px-3 text-sm lg:hidden">
            Voltar ao aplicativo
          </NavLink>
        </div>

        <nav
          className="flex gap-2 overflow-x-auto px-4 pb-3 sm:px-6 lg:min-h-0 lg:flex-1 lg:flex-col lg:space-y-1.5 lg:overflow-x-visible lg:overflow-y-auto lg:px-0 lg:pb-0 lg:pr-1"
          aria-label="Administração"
        >
          <p className="nav-grupo-titulo hidden lg:block">Administração</p>
          {LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === '/admin'}
              className={({ isActive }) =>
                `admin-nav-link ${isActive ? 'admin-nav-active' : 'admin-nav-idle'}`
              }
            >
              <NavIcon name={link.icon} />
              <span>{link.label}</span>
            </NavLink>
          ))}
        </nav>

        <NavLink
          to="/dashboard"
          className="btn-secondary admin-voltar mt-5 hidden w-full px-4 text-sm lg:inline-flex"
        >
          Voltar ao aplicativo
        </NavLink>
      </aside>

      <div className="lg:pl-72">
        <main className="app-content !pb-10">
          <div className="page-shell page-shell--larga">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
