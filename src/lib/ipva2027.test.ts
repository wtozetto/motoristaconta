import { describe, expect, it } from 'vitest'
import {
  IPVA_2027_DIA_POR_FINAL,
  ipva2027Observacao,
  ipva2027Titulo,
  ipva2027VencimentoISO,
} from './ipva2027'

describe('IPVA SP 2027 (Decreto nº 70.960/2026)', () => {
  it('maps every plate ending to its official January 2027 due date', () => {
    expect(IPVA_2027_DIA_POR_FINAL).toEqual({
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
    })
    expect(ipva2027VencimentoISO('1')).toBe('2027-01-11')
    expect(ipva2027VencimentoISO('0')).toBe('2027-01-22')
  })

  it('rejects an invalid plate ending', () => {
    expect(() => ipva2027VencimentoISO('')).toThrow('final da placa')
    expect(() => ipva2027VencimentoISO('A')).toThrow('final da placa')
  })

  it('builds the reminder title and observation with discount and installments', () => {
    expect(ipva2027Titulo('7')).toBe('IPVA 2027 (placa final 7)')
    const observacao = ipva2027Observacao('7')
    expect(observacao).toContain('19/01/2027')
    expect(observacao).toContain('3% de desconto')
    expect(observacao).toContain('até 5x')
  })
})
