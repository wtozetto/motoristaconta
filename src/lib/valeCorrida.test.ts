import { describe, expect, it } from 'vitest'
import { avaliarCorrida, configDoCustoKm, VALE_CORRIDA_PADRAO } from './valeCorrida'

const config = { ...VALE_CORRIDA_PADRAO }
// padrão: variável 0,53 + reserva 0,11 + fixo 750/5000=0,15 → 0,79/km; metas R$ 25/h e R$ 1/km

describe('avaliarCorrida', () => {
  it('verde: bate meta de R$/hora e R$/km já abatendo reserva e fixo', () => {
    const r = avaliarCorrida({ valor: 30, kmDeslocamento: 2, kmCorrida: 8, minutos: 30, pedagio: 0 }, config)
    expect(r.kmTotal).toBe(10)
    expect(r.custoVariavel).toBeCloseTo(5.3)
    expect(r.custoReserva).toBeCloseTo(1.1)
    expect(r.custoFixo).toBeCloseTo(1.5)
    expect(r.custoTotal).toBeCloseTo(7.9)
    expect(r.lucro).toBeCloseTo(22.1)
    expect(r.lucroPorKm).toBeCloseTo(2.21)
    expect(r.lucroPorHora).toBeCloseTo(44.2)
    expect(r.veredito).toBe('verde')
  })

  it('amarelo: lucro positivo, mas abaixo da meta', () => {
    const r = avaliarCorrida({ valor: 20, kmDeslocamento: 2, kmCorrida: 8, minutos: 30, pedagio: 0 }, config)
    expect(r.lucro).toBeCloseTo(12.1)
    expect(r.lucroPorHora).toBeCloseTo(24.2)
    expect(r.veredito).toBe('amarelo')
  })

  it('vermelho: muito abaixo da meta ou prejuízo', () => {
    const fraca = avaliarCorrida({ valor: 12, kmDeslocamento: 3, kmCorrida: 7, minutos: 30, pedagio: 0 }, config)
    expect(fraca.veredito).toBe('vermelho')
    const prejuizo = avaliarCorrida({ valor: 6, kmDeslocamento: 2, kmCorrida: 8, minutos: 25, pedagio: 0 }, config)
    expect(prejuizo.lucro).toBeLessThan(0)
    expect(prejuizo.veredito).toBe('vermelho')
  })

  it('pedágio entra no custo abatido', () => {
    const sem = avaliarCorrida({ valor: 30, kmDeslocamento: 0, kmCorrida: 10, minutos: 30, pedagio: 0 }, config)
    const com = avaliarCorrida({ valor: 30, kmDeslocamento: 0, kmCorrida: 10, minutos: 30, pedagio: 12 }, config)
    expect(com.custoTotal - sem.custoTotal).toBeCloseTo(12)
    expect(com.lucro).toBeCloseTo(sem.lucro - 12)
  })

  it('reserva e fixo mudam o veredito (não ficam fora do número)', () => {
    const corrida = { valor: 20, kmDeslocamento: 2, kmCorrida: 8, minutos: 30, pedagio: 0 }
    const semReservaFixo = avaliarCorrida(corrida, { ...config, reservaPorKm: 0, fixoMensal: 0 })
    const completa = avaliarCorrida(corrida, config)
    expect(semReservaFixo.veredito).toBe('verde')
    expect(completa.veredito).toBe('amarelo')
  })

  it('valor mínimo para verde cobre custo + maior meta', () => {
    const r = avaliarCorrida({ valor: 20, kmDeslocamento: 2, kmCorrida: 8, minutos: 30, pedagio: 0 }, config)
    // custo 7,90 + max(1×10, 25×0,5=12,50) = 20,40
    expect(r.valorMinimoVerde).toBeCloseTo(20.4)
    const noMinimo = avaliarCorrida({ valor: r.valorMinimoVerde, kmDeslocamento: 2, kmCorrida: 8, minutos: 30, pedagio: 0 }, config)
    expect(noMinimo.veredito).toBe('verde')
  })

  it('incompleto sem valor, km ou tempo', () => {
    expect(avaliarCorrida({ valor: 0, kmDeslocamento: 0, kmCorrida: 0, minutos: 0, pedagio: 0 }, config).veredito).toBe('incompleto')
    expect(avaliarCorrida({ valor: 20, kmDeslocamento: 0, kmCorrida: 10, minutos: 0, pedagio: 0 }, config).veredito).toBe('incompleto')
  })
})

describe('configDoCustoKm', () => {
  it('decompõe o custo completo sem contar duas vezes', () => {
    const c = configDoCustoKm({
      precoLitro: 6.37, kmPorLitro: 12, manutencaoMensal: 300, pneusJogo: 2000, pneusVidaKm: 40000,
      seguroMensal: 250, valorCarro: 60000, depreciacaoAnualPercent: 10, kmMes: 5000,
    })
    expect(c.variavelPorKm).toBeCloseTo(0.53) // combustível
    expect(c.reservaPorKm).toBeCloseTo(0.11) // manutenção 0,06 + pneus 0,05
    expect(c.fixoMensal).toBe(750) // seguro 250 + depreciação 500/mês
    expect(c.kmMes).toBe(5000)
    // soma dos baldes ≈ custo completo por km (0,86 com arredondamento)
    const r = avaliarCorrida({ valor: 30, kmDeslocamento: 0, kmCorrida: 10, minutos: 30, pedagio: 0 }, c)
    expect(r.custoPorKmTotal).toBeCloseTo(0.79, 2)
  })
})
