import type { Registro, TimeEntry } from '../types'
import { aggregateRegistros, totalGanhosPlataformas } from './calculations'
import { calculateCombustivelMetrics, getCombustivelValor } from './fuel'

/* 1) IPVA 2027 — isenção por estado (verificado dez/2026; confira a Sefaz do seu estado) */
export type IpvaStatus = 'isento_2027' | 'isento_mei' | 'projeto' | 'sem_isencao'
export interface IpvaEstado { uf: string; nome: string; status: IpvaStatus; regra: string }
const SEM = 'Sem isenção conhecida para motorista de app: IPVA segue o calendário normal do estado.'
export const IPVA_ESTADOS: IpvaEstado[] = [
  { uf: 'PB', nome: 'Paraíba', status: 'isento_2027' as const, regra: 'Lei 14.747/2026: isenção a partir de 01/01/2027, um veículo por beneficiário; requisitos dependem de regulamentação da Sefaz-PB.' },
  { uf: 'PI', nome: 'Piauí', status: 'isento_2027' as const, regra: 'Isenção a partir de 2027 para quem fez ao menos 2.200 viagens iniciadas no PI nos 10 meses anteriores; um veículo por motorista, reconhecimento pelas plataformas credenciadas.' },
  { uf: 'AL', nome: 'Alagoas', status: 'isento_mei' as const, regra: 'Lei 8.785/2022: benefício para motorista MEI que atenda aos requisitos da lei e da regulamentação estadual.' },
  { uf: 'CE', nome: 'Ceará', status: 'projeto' as const, regra: 'PL 95/2026 em tramitação na Assembleia (dez/2026): ainda NÃO é isenção. Pague normalmente até virar lei.' },
  { uf: 'SP', nome: 'São Paulo', status: 'projeto' as const, regra: 'Projeto em tramitação na Alesp. IPVA 2027 segue o calendário normal (veja o lembrete por final de placa em Lembretes).' },
  { uf: 'MG', nome: 'Minas Gerais', status: 'projeto' as const, regra: 'PL 5846/2026 em tramitação, sem votação (dez/2026): IPVA continua devido.' },
  ...['AC','AP','AM','BA','DF','ES','GO','MA','MT','MS','PA','PR','PE','RJ','RN','RS','RO','RR','SC','SE','TO'].map(
    (uf): IpvaEstado => ({ uf, nome: uf, status: 'sem_isencao', regra: SEM }),
  ),
].sort((a, b) => a.uf.localeCompare(b.uf))

export function ipvaDoEstado(uf: string): IpvaEstado {
  return IPVA_ESTADOS.find((e) => e.uf === uf) ?? { uf, nome: uf, status: 'sem_isencao', regra: SEM }
}

/* 2) Imposto 2027 — MEI x nanoempreendedor x autônomo */
export const TETO_MEI: Record<number, number> = { 2026: 81000, 2027: 110000, 2028: 140000 }
export interface ImpostoResumo {
  ano: number; faturamento: number; tetoMei: number; percentualTeto: number
  restanteTeto: number; projecaoAnual: number; alerta: 'ok' | 'atencao' | 'estouro'
  receitaNano: number; tetoNanoMotorista: number; cabeNano: boolean
  reservaIrMensalSugerida: number
}
export function resumoImposto(registros: Registro[], ano: number, hoje = new Date()): ImpostoResumo {
  const doAno = registros.filter((r) => r.data.startsWith(String(ano)))
  const faturamento = doAno.reduce((s, r) => s + totalGanhosPlataformas(r.ganhos), 0)
  const tetoMei = TETO_MEI[ano] ?? 110000
  const mesesDecorridos = ano === hoje.getFullYear() ? hoje.getMonth() + 1 : 12
  const projecaoAnual = mesesDecorridos > 0 ? (faturamento / mesesDecorridos) * 12 : faturamento
  const percentualTeto = tetoMei > 0 ? faturamento / tetoMei : 0
  // Nanoempreendedor motorista: só 25% do bruto conta; teto = 50% do teto MEI (LC 214/2025)
  const receitaNano = faturamento * 0.25
  const tetoNanoMotorista = tetoMei * 0.5
  // Autônomo: mínimo 60% tributável; reserva simples sobre o excedente mensal de R$ 5 mil
  const mediaMensal = mesesDecorridos > 0 ? faturamento / mesesDecorridos : 0
  const tributavelMensal = mediaMensal * 0.6
  const reservaIrMensalSugerida = Math.max(0, tributavelMensal - 5000) * 0.15
  return {
    ano, faturamento, tetoMei, percentualTeto,
    restanteTeto: Math.max(0, tetoMei - faturamento), projecaoAnual,
    alerta: percentualTeto >= 1 || projecaoAnual > tetoMei ? 'estouro' : percentualTeto >= 0.8 ? 'atencao' : 'ok',
    receitaNano, tetoNanoMotorista, cabeNano: receitaNano < tetoNanoMotorista,
    reservaIrMensalSugerida,
  }
}

/* 3) Meta do dia / ponto de equilíbrio */
export interface MetaDia {
  custoFixoDia: number; percentualVariavel: number; pontoEquilibrio: number
  ganhoHoje: number; faltaHoje: number; reservas: { nome: string; valor: number }[]
}
export function metaDoDia(
  registros: Registro[], hojeISO: string, gastosFixosMensais: number,
  diasTrabalhadosMes: number, reservaPercent: number,
): MetaDia {
  const ultimos = registros.filter((r) => r.data < hojeISO).slice(-30)
  const agg = aggregateRegistros(ultimos)
  const percentualVariavel = agg.totalGanhos > 0 ? Math.min(0.9, agg.totalGastos / agg.totalGanhos) : 0.35
  const custoFixoDia = diasTrabalhadosMes > 0 ? gastosFixosMensais / diasTrabalhadosMes : 0
  const pontoEquilibrio = custoFixoDia / Math.max(0.1, 1 - percentualVariavel)
  const ganhoHoje = aggregateRegistros(registros.filter((r) => r.data === hojeISO)).totalGanhos
  const reserva = (ganhoHoje * reservaPercent) / 100
  return {
    custoFixoDia, percentualVariavel, pontoEquilibrio, ganhoHoje,
    faltaHoje: Math.max(0, pontoEquilibrio - ganhoHoje),
    reservas: [
      { nome: 'Combustível/manutenção', valor: reserva * 0.6 },
      { nome: 'Imposto (DAS/IR)', valor: reserva * 0.25 },
      { nome: 'Folga/emergência', valor: reserva * 0.15 },
    ],
  }
}

/* 4) Simulador alugar x próprio / elétrico x combustão */
export interface Cenario {
  nome: string; custoFixoSemanal: number; kmSemana: number; horasSemana: number
  consumoPorKm: number; precoEnergia: number; manutencaoPorKm: number; ganhoBrutoSemanal: number
}
export interface CenarioResultado { nome: string; custoSemanal: number; lucroSemanal: number; lucroPorHora: number | null; lucroPorKm: number | null }
export function simularCenario(c: Cenario): CenarioResultado {
  const custoSemanal = c.custoFixoSemanal + c.kmSemana * (c.consumoPorKm * c.precoEnergia + c.manutencaoPorKm)
  const lucroSemanal = c.ganhoBrutoSemanal - custoSemanal
  return {
    nome: c.nome, custoSemanal, lucroSemanal,
    lucroPorHora: c.horasSemana > 0 ? lucroSemanal / c.horasSemana : null,
    lucroPorKm: c.kmSemana > 0 ? lucroSemanal / c.kmSemana : null,
  }
}

/* 5) Consumo real + etanol x gasolina personalizado */
export interface ConsumoReal {
  kmPorLitroEtanol: number | null; kmPorLitroGasolina: number | null
  limiteEtanol: number; abastecimentos: { data: string; tipo: string; valor: number; litros?: number; odometro: number }[]
}
export function consumoReal(registros: Registro[]): ConsumoReal {
  const totalKm = registros.reduce((s, r) => s + Math.max(0, r.kmFinal - r.kmInicial), 0)
  const m = calculateCombustivelMetrics(registros, totalKm)
  const kmE = m.porTipo.etanol.kmPorLitro
  const kmG = m.porTipo.gasolina.kmPorLitro
  return {
    kmPorLitroEtanol: kmE, kmPorLitroGasolina: kmG,
    limiteEtanol: kmE && kmG && kmG > 0 ? kmE / kmG : 0.7,
    abastecimentos: registros
      .filter((r) => getCombustivelValor(r.combustivel) > 0)
      .slice(-10).reverse()
      .map((r) => {
        const c = typeof r.combustivel === 'object' ? r.combustivel : null
        return { data: r.data, tipo: c?.tipo ?? 'nao_informado', valor: getCombustivelValor(r.combustivel), litros: c?.litros, odometro: r.kmFinal }
      }),
  }
}
export function melhorCombustivel(precoEtanol: number, precoGasolina: number, limite: number): 'etanol' | 'gasolina' {
  return precoGasolina > 0 && precoEtanol / precoGasolina <= limite ? 'etanol' : 'gasolina'
}

/* 6) Mapa de melhores dias (tempo online não tem hora de início: agrupamos por dia da semana x app) */
export interface CelulaMapa { diaSemana: number; platform: string; minutos: number; lucroEstimado: number; lucroPorHora: number | null }
export function mapaMelhoresDias(registros: Registro[], entries: TimeEntry[]): CelulaMapa[] {
  const porData = new Map(registros.map((r) => [r.data, r]))
  const celulas = new Map<string, CelulaMapa>()
  for (const e of entries) {
    const reg = porData.get(e.date)
    if (!reg || e.minutes_online <= 0) continue
    const total = totalGanhosPlataformas(reg.ganhos)
    const key = e.platform.trim().toLowerCase()
    const ganho = key === 'uber' ? reg.ganhos.uber : key === '99' || key === 'noventaenove' ? reg.ganhos.noventaenove : key === 'indrive' ? reg.ganhos.indrive : 0
    if (total <= 0 || ganho <= 0) continue
    const gastos = getCombustivelValor(reg.combustivel) + (reg.outrosGastos ?? 0)
    const lucroDia = ganho - gastos * (ganho / total)
    // rateia o lucro do dia entre as entradas do mesmo dia/app pelos minutos
    const minutosDiaApp = entries.filter((x) => x.date === e.date && x.platform === e.platform)
      .reduce((s, x) => s + x.minutes_online, 0)
    const diaSemana = new Date(`${e.date}T12:00:00`).getDay()
    const id = `${diaSemana}|${e.platform}`
    const atual = celulas.get(id) ?? { diaSemana, platform: e.platform, minutos: 0, lucroEstimado: 0, lucroPorHora: null }
    atual.minutos += e.minutes_online
    atual.lucroEstimado += minutosDiaApp > 0 ? lucroDia * (e.minutes_online / minutosDiaApp) : 0
    celulas.set(id, atual)
  }
  for (const c of celulas.values()) c.lucroPorHora = c.minutos > 0 ? c.lucroEstimado / (c.minutos / 60) : null
  return [...celulas.values()].sort((a, b) => (b.lucroPorHora ?? -Infinity) - (a.lucroPorHora ?? -Infinity))
}

/* 7) Comparador de passes — Passe Uber x Pacote Taxa Zero 99
   Conta: com o pacote, a taxa da plataforma no período é zerada.
   Economia no período = ganhos brutos (antes da taxa) x taxa atual.
   Equilíbrio: quantas corridas/horas até a economia de taxa pagar o pacote.
   Nenhum preço é presumido: todos os valores são digitados pelo motorista. */
export interface PasseInput {
  nome: string
  preco: number // R$ do pacote, digitado pelo motorista
  duracaoDias: number // validade do pacote em dias
  ganhosPeriodo: number // ganhos brutos no período, antes da taxa (R$)
  taxaAtualPercent: number // taxa da plataforma sem o pacote (%)
  ganhoMedioCorrida: number // ganho bruto médio por corrida (R$)
  ganhoPorHora: number // ganho bruto médio por hora online (R$)
}
export interface PasseResultado {
  nome: string
  economiaPeriodo: number // taxa que deixaria de pagar no período
  saldoPeriodo: number // economia - preço do pacote
  saldoPorDia: number | null
  compensa: boolean | null // null = faltam valores para concluir
  ganhoBrutoNecessario: number | null // bruto no período para empatar
  economiaPorCorrida: number
  corridasEquilibrio: number | null
  economiaPorHora: number
  horasEquilibrio: number | null
}
export function compararPasse(p: PasseInput): PasseResultado {
  const taxa = Math.min(100, Math.max(0, p.taxaAtualPercent)) / 100
  const economiaPeriodo = p.ganhosPeriodo * taxa
  const saldoPeriodo = economiaPeriodo - p.preco
  const economiaPorCorrida = p.ganhoMedioCorrida * taxa
  const economiaPorHora = p.ganhoPorHora * taxa
  return {
    nome: p.nome,
    economiaPeriodo,
    saldoPeriodo,
    saldoPorDia: p.duracaoDias > 0 ? saldoPeriodo / p.duracaoDias : null,
    compensa: p.preco > 0 && p.ganhosPeriodo > 0 && taxa > 0 ? saldoPeriodo >= 0 : null,
    ganhoBrutoNecessario: taxa > 0 && p.preco > 0 ? p.preco / taxa : null,
    economiaPorCorrida,
    corridasEquilibrio: economiaPorCorrida > 0 && p.preco > 0 ? Math.ceil(p.preco / economiaPorCorrida) : null,
    economiaPorHora,
    horasEquilibrio: economiaPorHora > 0 && p.preco > 0 ? p.preco / economiaPorHora : null,
  }
}

/* 8) Custo completo por km — combustível + manutenção + pneus + seguro + depreciação.
   Todos os valores são editáveis pelo motorista; nada é presumido como preço oficial. */
export interface CustoKmInput {
  precoLitro: number // R$/L do combustível (ou R$/kWh)
  kmPorLitro: number // consumo do carro (km/L ou km/kWh)
  manutencaoMensal: number // R$/mês (óleo, freio, revisão, reparos)
  pneusJogo: number // R$ do jogo de pneus
  pneusVidaKm: number // km que o jogo dura
  seguroMensal: number // R$/mês (seguro/proteção veicular)
  valorCarro: number // R$ atual do carro
  depreciacaoAnualPercent: number // % do valor perdido por ano
  kmMes: number // km rodados no mês (rateia os custos mensais)
}
export interface CustoKmResultado {
  combustivelPorKm: number; manutencaoPorKm: number; pneusPorKm: number
  seguroPorKm: number; depreciacaoPorKm: number
  totalPorKm: number; totalMes: number
}
export function custoCompletoPorKm(i: CustoKmInput): CustoKmResultado {
  const kmMes = Math.max(0, i.kmMes)
  const combustivelPorKm = i.kmPorLitro > 0 ? Math.max(0, i.precoLitro) / i.kmPorLitro : 0
  const manutencaoPorKm = kmMes > 0 ? Math.max(0, i.manutencaoMensal) / kmMes : 0
  const pneusPorKm = i.pneusVidaKm > 0 ? Math.max(0, i.pneusJogo) / i.pneusVidaKm : 0
  const seguroPorKm = kmMes > 0 ? Math.max(0, i.seguroMensal) / kmMes : 0
  const depreciacaoMensal = (Math.max(0, i.valorCarro) * Math.min(100, Math.max(0, i.depreciacaoAnualPercent))) / 100 / 12
  const depreciacaoPorKm = kmMes > 0 ? depreciacaoMensal / kmMes : 0
  const totalPorKm = combustivelPorKm + manutencaoPorKm + pneusPorKm + seguroPorKm + depreciacaoPorKm
  return { combustivelPorKm, manutencaoPorKm, pneusPorKm, seguroPorKm, depreciacaoPorKm, totalPorKm, totalMes: totalPorKm * kmMes }
}
