import { rodizioSuspensoAtivo } from '../lib/rodizio'

/**
 * Aviso datado do rodízio suspenso em São Paulo. Aparece no topo das
 * telas do app somente durante a suspensão (21/12/2026 a 10/01/2027)
 * e some automaticamente quando o rodízio volta, em 11/01/2027.
 */
export function RodizioNotice({ agora = new Date() }: { agora?: Date }) {
  if (!rodizioSuspensoAtivo(agora)) return null
  return (
    <div
      role="status"
      className="mb-4 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100"
    >
      <p className="font-semibold">🚗 Rodízio suspenso em São Paulo</p>
      <p className="mt-1">
        O rodízio municipal de <strong>automóveis</strong> está suspenso desde{' '}
        <strong>21/12/2026</strong> e volta a valer em <strong>11/01/2027</strong>{' '}
        (Portaria SMT/SEMTRA nº 35). O rodízio de <strong>caminhões</strong> foi
        mantido.
      </p>
    </div>
  )
}
