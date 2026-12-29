/**
 * Calculadora etanol ou gasolina (regra dos 70%).
 *
 * Preços iniciais: médias da ANP em São Paulo na semana de 20 a 26/12/2026.
 * São apenas valores de partida, editáveis pelo usuário na tela; a regra
 * dos 70% é uma referência geral e o resultado real depende do consumo
 * de cada veículo flex, sem promessa de economia individual.
 */
export const PRECO_INICIAL_GASOLINA = 6.36
export const PRECO_INICIAL_ETANOL = 4.27
export const FONTE_PRECOS_INICIAIS =
  'Preços iniciais: médias da ANP em SP, semana de 20 a 26/12/2026. Edite para os preços do seu posto.'
export const LIMIAR_ETANOL = 0.7

export type CombustivelCompensa = 'etanol' | 'gasolina' | 'empate'

export interface ResultadoEtanolGasolina {
  /** Preço do etanol dividido pelo preço da gasolina (ex.: 0,664). */
  relacao: number
  compensa: CombustivelCompensa
  /** Preço máximo do etanol para compensar na regra dos 70%. */
  precoLimiteEtanol: number
  custoPorKmGasolina: number | null
  custoPorKmEtanol: number | null
}

/** Aceita "6,37", "6.37" e "R$ 6,37"; retorna null se não for número válido. */
export function parsePrecoBR(raw: string): number | null {
  const limpo = raw.replace(/[^\d.,]/g, '').replace(',', '.')
  if (!limpo) return null
  const valor = Number(limpo)
  return Number.isFinite(valor) && valor > 0 ? valor : null
}

export function calcularEtanolGasolina(
  precoGasolina: number,
  precoEtanol: number,
  consumoGasolinaKmL?: number | null,
  consumoEtanolKmL?: number | null,
): ResultadoEtanolGasolina | null {
  if (!Number.isFinite(precoGasolina) || precoGasolina <= 0) return null
  if (!Number.isFinite(precoEtanol) || precoEtanol <= 0) return null

  const relacao = precoEtanol / precoGasolina
  const compensa: CombustivelCompensa =
    Math.abs(relacao - LIMIAR_ETANOL) < 0.0005
      ? 'empate'
      : relacao < LIMIAR_ETANOL
        ? 'etanol'
        : 'gasolina'

  return {
    relacao,
    compensa,
    precoLimiteEtanol: precoGasolina * LIMIAR_ETANOL,
    custoPorKmGasolina:
      consumoGasolinaKmL && consumoGasolinaKmL > 0
        ? precoGasolina / consumoGasolinaKmL
        : null,
    custoPorKmEtanol:
      consumoEtanolKmL && consumoEtanolKmL > 0
        ? precoEtanol / consumoEtanolKmL
        : null,
  }
}
