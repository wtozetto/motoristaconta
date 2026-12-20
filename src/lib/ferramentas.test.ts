import { describe, expect, it } from 'vitest'
import type { Registro, TimeEntry } from '../types'
import { consumoReal, ipvaDoEstado, mapaMelhoresDias, melhorCombustivel, metaDoDia, resumoImposto, simularCenario } from './ferramentas'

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
})
