/**
 * Rodízio municipal de automóveis de São Paulo suspenso no fim de ano
 * (Portaria SMT/SEMTRA nº 35): suspensão desde 21/12/2026 e volta em
 * 11/01/2027. O rodízio de caminhões foi mantido.
 *
 * O aviso só aparece dentro dessa janela (datas em America/Sao_Paulo) e
 * some sozinho a partir de 11/01/2027, quando o rodízio volta a valer.
 */
export const RODIZIO_SUSPENSO_DESDE = '2026-12-21'
export const RODIZIO_VOLTA_EM = '2027-01-11'

/** Data (AAAA-MM-DD) em São Paulo para o instante informado. */
export function dataEmSaoPaulo(agora: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(agora)
}

/** True enquanto o rodízio de automóveis estiver suspenso. */
export function rodizioSuspensoAtivo(agora: Date = new Date()): boolean {
  const hoje = dataEmSaoPaulo(agora)
  return hoje >= RODIZIO_SUSPENSO_DESDE && hoje < RODIZIO_VOLTA_EM
}
