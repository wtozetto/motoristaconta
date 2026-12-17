/**
 * Calendário oficial do IPVA SP 2027 (veículos usados).
 * Fonte: Decreto nº 70.960, de 6 de novembro de 2026 (SEFAZ-SP),
 * https://legislacao.fazenda.sp.gov.br/Paginas/Decreto-70960-de-2026.aspx
 * Pagamento integral em janeiro com 3% de desconto até o dia do final da
 * placa; integral em fevereiro sem desconto no mesmo dia; ou parcelado sem
 * desconto em até 5 parcelas mensais (janeiro a maio), conforme o valor
 * do débito em UFESPs.
 */
export const IPVA_2027_FONTE =
  'https://legislacao.fazenda.sp.gov.br/Paginas/Decreto-70960-de-2026.aspx'

/** Dia de vencimento em janeiro de 2027 por final de placa. */
export const IPVA_2027_DIA_POR_FINAL: Readonly<Record<string, number>> = {
  '1': 11,
  '2': 12,
  '3': 13,
  '4': 14,
  '5': 15,
  '6': 18,
  '7': 19,
  '8': 20,
  '9': 21,
  '0': 22,
}

export const IPVA_2027_FINAIS = Object.keys(IPVA_2027_DIA_POR_FINAL)

export function ipva2027VencimentoISO(finalPlaca: string): string {
  const dia = IPVA_2027_DIA_POR_FINAL[finalPlaca]
  if (!dia) throw new Error('Informe o final da placa (0 a 9).')
  return `2027-01-${String(dia).padStart(2, '0')}`
}

export function ipva2027Titulo(finalPlaca: string): string {
  return `IPVA 2027 (placa final ${finalPlaca})`
}

export function ipva2027Observacao(finalPlaca: string): string {
  const dia = IPVA_2027_DIA_POR_FINAL[finalPlaca]
  return (
    `Final ${finalPlaca}: pague integral até ${dia}/01/2027 com 3% de desconto, ` +
    `integral em fevereiro sem desconto, ou parcele sem desconto em até 5x ` +
    `(janeiro a maio, conforme o valor). Fonte: Decreto SP nº 70.960/2026.`
  )
}
