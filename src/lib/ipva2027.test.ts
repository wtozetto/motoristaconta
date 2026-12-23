import { describe, expect, it } from 'vitest'
import { estimativaIpva2027, ipva2027VencimentoISO } from './ipva2027'

describe('estimativaIpva2027', () => {
  it('valor venal de R$ 50.000: IPVA R$ 2.000, janeiro R$ 1.940, 5x de R$ 400', () => {
    const e = estimativaIpva2027(50000)
    expect(e?.aliquota).toBe(0.04)
    expect(e?.ipva).toBe(2000)
    expect(e?.janeiroComDesconto).toBe(1940)
    expect(e?.fevereiroIntegral).toBe(2000)
    expect(e?.parcela).toBe(400)
    expect(e?.parcelas).toBe(5)
  })

  it('arredonda para centavos', () => {
    const e = estimativaIpva2027(33333)
    expect(e?.ipva).toBe(1333.32)
    expect(e?.janeiroComDesconto).toBe(1293.32)
    expect(e?.parcela).toBe(266.66)
  })

  it('valor venal inválido retorna null', () => {
    expect(estimativaIpva2027(0)).toBeNull()
    expect(estimativaIpva2027(-100)).toBeNull()
    expect(estimativaIpva2027(Number.NaN)).toBeNull()
  })

  it('híbrido flex/etanol: mesmo venal a 1% vs 4% comum', () => {
    const comum = estimativaIpva2027(50000, 'comum')
    const hibrido = estimativaIpva2027(50000, 'hibrido')
    expect(comum?.ipva).toBe(2000)
    expect(hibrido?.aliquota).toBe(0.01)
    expect(hibrido?.ipva).toBe(500)
    expect(hibrido?.janeiroComDesconto).toBe(485)
    expect(hibrido?.fevereiroIntegral).toBe(500)
    expect(hibrido?.parcela).toBe(100)
    expect(hibrido?.parcelas).toBe(5)
  })

  it('vencimento por final de placa continua igual', () => {
    expect(ipva2027VencimentoISO('1')).toBe('2027-01-11')
    expect(ipva2027VencimentoISO('0')).toBe('2027-01-22')
  })
})
