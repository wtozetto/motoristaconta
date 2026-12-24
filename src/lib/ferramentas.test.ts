import { describe, expect, it } from 'vitest'
import type { Registro, TimeEntry } from '../types'
import { consumoReal, ipvaDoEstado, mapaMelhoresDias, melhorCombustivel, metaDoDia, resumoImposto, simularCenario, compararPasse } from './ferramentas'

const reg = (p: Partial<Registro>): Registro => ({
  id: '1', data: '2027-01-05', kmInicial: 0, kmFinal: 100,
  ganhos: { uber: 300, noventaenove: 100, indrive: 0 },
  combustivel: { tipo: 'etanol', valor: 80, litros: 20 }, outrosGastos: 20,
  observacoes: '', atualizadoEm: '', ...p,
})

describe('ferramentas', () => {
  it('IPVA: PB/PI isentos 2027, CE/SP projeto, RJ sem isenção', () => {
    expect(ipvaDoEstado('PB').status).toBe('isento_2027')
    expect(ipvaDoEstado('PI').regra).toContain('2.200')
    expect(ipvaDoEstado('CE').status).toBe('projeto')
    expect(ipvaDoEstado('RJ').status).toBe('sem_isencao')
  })
  it('imposto: teto MEI 2027 e nano com 25%', () => {
    const r = resumoImposto([reg({})], 2027, new Date('2027-01-20T12:00:00'))
    expect(r.tetoMei).toBe(110000)
    expect(r.faturamento).toBe(400)
    expect(r.receitaNano).toBe(100)
    expect(r.cabeNano).toBe(true)
  })
  it('meta do dia: ponto de equilíbrio cobre fixo + variável', () => {
    const m = metaDoDia([reg({ data: '2026-12-19' }), reg({ data: '2026-12-20' })], '2026-12-20', 2600, 26, 20)
    expect(m.custoFixoDia).toBe(100)
    expect(m.pontoEquilibrio).toBeGreaterThan(100)
    expect(m.reservas.reduce((s, x) => s + x.valor, 0)).toBeCloseTo(80)
  })
  it('simulador: lucro semanal/hora/km', () => {
    const s = simularCenario({ nome: 'Alugado elétrico', custoFixoSemanal: 1300, kmSemana: 1000, horasSemana: 50, consumoPorKm: 0.15, precoEnergia: 1, manutencaoPorKm: 0.05, ganhoBrutoSemanal: 3000 })
    expect(s.custoSemanal).toBe(1500)
    expect(s.lucroSemanal).toBe(1500)
    expect(s.lucroPorHora).toBe(30)
  })
  it('consumo real e limite personalizado', () => {
    const c = consumoReal([reg({}), reg({ id: '2', data: '2027-01-06', kmInicial: 100, kmFinal: 220, combustivel: { tipo: 'gasolina', valor: 120, litros: 20 } })])
    expect(c.kmPorLitroEtanol).toBeCloseTo(5)
    expect(c.kmPorLitroGasolina).toBeCloseTo(6)
    expect(c.limiteEtanol).toBeCloseTo(5 / 6)
    expect(melhorCombustivel(4.23, 6.37, c.limiteEtanol)).toBe('etanol')
  })
  it('mapa: lucro/hora por dia da semana e app', () => {
    const entries: TimeEntry[] = [{ id: 't', user_id: 'u', platform: 'Uber', minutes_online: 600, date: '2027-01-05', notes: null, created_at: '' }]
    const mapa = mapaMelhoresDias([reg({})], entries)
    expect(mapa).toHaveLength(1)
    expect(mapa[0].lucroPorHora).toBeCloseTo((300 - 100 * 0.75) / 10)
  })
  it('comparador de passes: equilíbrio em corridas e horas (conferência manual)', () => {
    // Pacote R$ 100, taxa atual 25%, ganho médio R$ 20/corrida e R$ 40/hora:
    // economia/corrida = 20 x 25% = R$ 5 -> equilíbrio em 100/5 = 20 corridas
    // economia/hora = 40 x 25% = R$ 10 -> equilíbrio em 100/10 = 10 horas
    // Bruto necessário no período = 100 / 25% = R$ 400
    const r = compararPasse({ nome: 'Passe Uber', preco: 100, duracaoDias: 7, ganhosPeriodo: 600, taxaAtualPercent: 25, ganhoMedioCorrida: 20, ganhoPorHora: 40 })
    expect(r.economiaPorCorrida).toBe(5)
    expect(r.corridasEquilibrio).toBe(20)
    expect(r.economiaPorHora).toBe(10)
    expect(r.horasEquilibrio).toBe(10)
    expect(r.ganhoBrutoNecessario).toBe(400)
    // Ganhos brutos de R$ 600 no período: economia 600 x 25% = R$ 150; saldo 150 - 100 = +R$ 50
    expect(r.economiaPeriodo).toBe(150)
    expect(r.saldoPeriodo).toBe(50)
    expect(r.compensa).toBe(true)
    expect(r.saldoPorDia).toBeCloseTo(50 / 7)
  })
  it('comparador de passes: não compensa quando a economia não paga o pacote', () => {
    // Pacote R$ 100, taxa 20%, bruto do período R$ 300: economia R$ 60, saldo -R$ 40
    const r = compararPasse({ nome: 'Pacote Taxa Zero 99', preco: 100, duracaoDias: 7, ganhosPeriodo: 300, taxaAtualPercent: 20, ganhoMedioCorrida: 15, ganhoPorHora: 30 })
    expect(r.economiaPeriodo).toBe(60)
    expect(r.saldoPeriodo).toBe(-40)
    expect(r.compensa).toBe(false)
    // economia/corrida = 15 x 20% = R$ 3 -> ceil(100/3) = 34 corridas; economia/hora = R$ 6 -> 16,67h
    expect(r.corridasEquilibrio).toBe(34)
    expect(r.horasEquilibrio).toBeCloseTo(100 / 6)
  })
  it('comparador de passes: valores zerados não inventam resultado', () => {
    const r = compararPasse({ nome: 'Passe Uber', preco: 0, duracaoDias: 7, ganhosPeriodo: 0, taxaAtualPercent: 0, ganhoMedioCorrida: 0, ganhoPorHora: 0 })
    expect(r.compensa).toBeNull()
    expect(r.corridasEquilibrio).toBeNull()
    expect(r.horasEquilibrio).toBeNull()
    expect(r.ganhoBrutoNecessario).toBeNull()
  })
})

import { custoCompletoPorKm } from './ferramentas'
describe('custoCompletoPorKm', () => {
  it('soma os cinco componentes', () => {
    const r = custoCompletoPorKm({ precoLitro: 6, kmPorLitro: 12, manutencaoMensal: 300, pneusJogo: 2000, pneusVidaKm: 40000, seguroMensal: 250, valorCarro: 60000, depreciacaoAnualPercent: 10, kmMes: 5000 })
    expect(r.combustivelPorKm).toBeCloseTo(0.5)
    expect(r.manutencaoPorKm).toBeCloseTo(0.06)
    expect(r.pneusPorKm).toBeCloseTo(0.05)
    expect(r.seguroPorKm).toBeCloseTo(0.05)
    expect(r.depreciacaoPorKm).toBeCloseTo(0.1)
    expect(r.totalPorKm).toBeCloseTo(0.76)
    expect(r.totalMes).toBeCloseTo(3800)
  })
  it('não divide por zero', () => {
    const r = custoCompletoPorKm({ precoLitro: 6, kmPorLitro: 0, manutencaoMensal: 300, pneusJogo: 2000, pneusVidaKm: 0, seguroMensal: 250, valorCarro: 60000, depreciacaoAnualPercent: 10, kmMes: 0 })
    expect(r.totalPorKm).toBe(0)
  })
})
