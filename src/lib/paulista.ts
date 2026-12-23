import { dataEmSaoPaulo } from './rodizio'

/**
 * Interdição da Av. Paulista para montagem/desmontagem do palco do
 * Réveillon (CET/SPTrans, 16/12/2026): trecho entre a Rua Bela Cintra
 * e a Rua Haddock Lobo interditado nos dois sentidos, em período
 * integral, de 18/12/2026 a 06/01/2027; Túnel José Roberto
 * Fanganiello Melhem fechado das 22h às 5h no mesmo período.
 *
 * O aviso só aparece dentro dessa janela (datas em America/Sao_Paulo)
 * e some sozinho a partir de 07/01/2027.
 */
export const PAULISTA_INTERDITADA_DESDE = '2026-12-18'
export const PAULISTA_INTERDITADA_ATE = '2027-01-06'

/** True enquanto a interdição da Paulista estiver vigente. */
export function paulistaInterditadaAtiva(agora: Date = new Date()): boolean {
  const hoje = dataEmSaoPaulo(agora)
  return hoje >= PAULISTA_INTERDITADA_DESDE && hoje <= PAULISTA_INTERDITADA_ATE
}
