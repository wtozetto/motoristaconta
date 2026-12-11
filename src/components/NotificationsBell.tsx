import { useState } from 'react'
import { useNotifications } from '../hooks/useNotifications'

export function NotificationsBell() {
  const [open, setOpen] = useState(false)
  const { notifications, unreadCount, error, markRead } = useNotifications()
  return (
    <div className="relative">
      <button
        type="button"
        aria-label={`Notificações${unreadCount ? `, ${unreadCount} não lidas` : ''}`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="true"
        className="relative flex h-11 w-11 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 3h-15z" /><path d="M10 21a2.2 2.2 0 0 0 4 0" /></svg>{unreadCount > 0 ? <span className="absolute -right-1 -top-1 rounded-full bg-rose-600 px-1.5 text-[10px] text-white">{unreadCount}</span> : null}
      </button>
      {open ? (
        <section aria-label="Lista de notificações" className="notification-panel surface-card border p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">Notificações</h2>
            <button type="button" onClick={() => void markRead()} className="rounded-lg px-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">Marcar todas como lidas</button>
          </div>
          {error ? <p role="alert" className="mt-2 text-xs text-rose-600">{error}</p> : null}
          {notifications.map((item) => (
            <button
              type="button"
              key={item.id}
              onClick={() => { if (!item.read) void markRead(item.id) }}
              className={`mt-2 block w-full rounded-xl p-3 text-left text-sm ${item.read ? 'bg-slate-50 dark:bg-slate-800' : 'bg-emerald-50 dark:bg-emerald-950/40'}`}
            >
              <span className="font-semibold">{item.title}</span>
              <span className="mt-1 block text-xs text-slate-600 dark:text-slate-300">{item.message}</span>
            </button>
          ))}
          {!notifications.length && !error ? <p className="py-5 text-center text-sm text-slate-500">Nenhuma notificação.</p> : null}
        </section>
      ) : null}
    </div>
  )
}
