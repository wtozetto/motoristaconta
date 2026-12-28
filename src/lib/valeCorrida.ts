import { custoCompletoPorKm, type CustoKmInput } from './ferramentas'

/* Vale a corrida? — veredito de um olhar antes de aceitar.
   O custo por km é decomposto em três baldes, sem contar nada duas vezes:
   - variável: combustível/desgaste por km;
   - reserva: manutenção, pneus e troca de óleo por km;
   - fixo rateado: (seguro/IPVA/licenciamento/financiamento/aluguel/DAS do mês) ÷ km do mês.
   A configuração inicial vem do custo completo por km já salvo (seção 8 de
   Ferramentas): combustível vira variável, manutenção+pneus viram reserva e
   seguro+depreciação viram o fixo mensal. Tudo editável pelo motorista.
   Estimativa para decidir rápido — não é promessa de ganho. */
export interface ValeCorridaConfig {
  variavelPorKm: number // R$/km (combustível/desgaste)
  reservaPorKm: number // R$/km (manutenção/pneus/óleo)
  fixoMensal: number // R$/mês (seguro, depreciação, IPVA, financiamento/aluguel, DAS...)
  kmMes: number // km rodados no mês, para ratear o fixo
  metaHoraLiquida: number // R$/hora líquida mínima para o verde
  metaKmLiquido: number // R$/km líquido mínimo para o verde
}

export const VALE_CORRIDA_PADRAO: ValeCorridaConfig = {
  variavelPorKm: 0.53,
  reservaPorKm: 0.11,
  fixoMensal: 750,
  kmMes: 5000,
  metaHoraLiquida: 25,
  metaKmLiquido: 1,
}

/** Semeia a configuração a partir do custo completo por km já configurado. */
export function configDoCustoKm(custoKm: CustoKmInput): ValeCorridaConfig {
  const r = custoCompletoPorKm(custoKm)
  const depreciacaoMensal =
    (Math.max(0, custoKm.valorCarro) * Math.min(100, Math.max(0, custoKm.depreciacaoAnualPercent))) / 100 / 12
  return {
    variavelPorKm: round2(r.combustivelPorKm),
    reservaPorKm: round2(r.manutencaoPorKm + r.pneusPorKm),
    fixoMensal: Math.round(Math.max(0, custoKm.seguroMensal) + depreciacaoMensal),
    kmMes: custoKm.kmMes > 0 ? custoKm.kmMes : VALE_CORRIDA_PADRAO.kmMes,
    metaHoraLiquida: VALE_CORRIDA_PADRAO.metaHoraLiquida,
    metaKmLiquido: VALE_CORRIDA_PADRAO.metaKmLiquido,
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export interface ValeCorridaInput {
  valor: number // R$ que a corrida paga
  kmDeslocamento: number // km até o passageiro
  kmCorrida: number // km com o passageiro
  minutos: number // tempo total estimado (deslocamento + corrida)
  pedagio: number // pedágio/outros custos da corrida (R$)
}

export type Veredito = 'verde' | 'amarelo' | 'vermelho' | 'incompleto'

export interface ValeCorridaResultado {
  veredito: Veredito
  kmTotal: number
  custoVariavel: number
  custoReserva: number
  custoFixo: number
  custoTotal: number // variável + reserva + fixo + pedágio
  lucro: number
  lucroPorKm: number | null
  lucroPorHora: number | null
  fixoPorKm: number
  custoPorKmTotal: number
  valorMinimoVerde: number // valor que a corrida precisaria pagar para ser verde
}

/* Amarelo = lucro positivo, mas abaixo da meta (até 40% abaixo em R$/h e R$/km).
   Vermelho = prejuízo ou muito abaixo da meta. Verde = bate as duas metas. */
export const FAIXA_AMARELO = 0.6

export function avaliarCorrida(input: ValeCorridaInput, config: ValeCorridaConfig): ValeCorridaResultado {
  const kmTotal = Math.max(0, input.kmDeslocamento) + Math.max(0, input.kmCorrida)
  const fixoPorKm = config.kmMes > 0 ? Math.max(0, config.fixoMensal) / config.kmMes : 0
  const custoVariavel = kmTotal * Math.max(0, config.variavelPorKm)
  const custoReserva = kmTotal * Math.max(0, config.reservaPorKm)
  const custoFixo = kmTotal * fixoPorKm
  const custoTotal = custoVariavel + custoReserva + custoFixo + Math.max(0, input.pedagio)
  const lucro = Math.max(0, input.valor) - custoTotal
  const lucroPorKm = kmTotal > 0 ? lucro / kmTotal : null
  const lucroPorHora = input.minutos > 0 ? lucro / (input.minutos / 60) : null
  const valorMinimoVerde =
    custoTotal +
    Math.max(
      Math.max(0, config.metaKmLiquido) * kmTotal,
      input.minutos > 0 ? Math.max(0, config.metaHoraLiquida) * (input.minutos / 60) : 0,
    )

  let veredito: Veredito = 'incompleto'
  if (input.valor > 0 && kmTotal > 0 && input.minutos > 0 && lucroPorKm !== null && lucroPorHora !== null) {
    if (lucro > 0 && lucroPorHora >= config.metaHoraLiquida - 1e-9 && lucroPorKm >= config.metaKmLiquido - 1e-9) {
      veredito = 'verde'
    } else if (
      lucro > 0 &&
      lucroPorHora >= config.metaHoraLiquida * FAIXA_AMARELO &&
      lucroPorKm >= config.metaKmLiquido * FAIXA_AMARELO
    ) {
      veredito = 'amarelo'
    } else {
      veredito = 'vermelho'
    }
  }

  return {
    veredito,
    kmTotal,
    custoVariavel,
    custoReserva,
    custoFixo,
    custoTotal,
    lucro,
    lucroPorKm,
    lucroPorHora,
    fixoPorKm,
    custoPorKmTotal: kmTotal > 0 ? (custoTotal - Math.max(0, input.pedagio)) / kmTotal : 0,
    valorMinimoVerde,
  }
}
