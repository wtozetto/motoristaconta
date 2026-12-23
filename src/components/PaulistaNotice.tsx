import { paulistaInterditadaAtiva } from '../lib/paulista'

/**
 * Aviso datado da interdição da Av. Paulista (Réveillon), separado do
 * banner de rodízio suspenso. Aparece no topo das telas do app somente
 * durante a interdição (18/12/2026 a 06/01/2027) e some
 * automaticamente a partir de 07/01/2027.
 */
export function PaulistaNotice({ agora = new Date() }: { agora?: Date }) {
  if (!paulistaInterditadaAtiva(agora)) return null
  return (
    <div
      role="status"
      className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
    >
      <p className="font-semibold">🚧 Av. Paulista interditada</p>
      <p className="mt-1">
        A Av. Paulista está interditada entre a <strong>Rua Bela Cintra</strong> e a{' '}
        <strong>Rua Haddock Lobo</strong>, nos dois sentidos e em período integral, até{' '}
        <strong>06/01/2027</strong> (montagem do palco do Réveillon). O{' '}
        <strong>Túnel José Roberto Fanganiello Melhem</strong> fecha das{' '}
        <strong>22h às 5h</strong>. Fonte: CET.
      </p>
    </div>
  )
}
