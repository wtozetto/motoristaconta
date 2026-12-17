import { describe, expect, it } from 'vitest'
import {
  PRECO_INICIAL_ETANOL,
  PRECO_INICIAL_GASOLINA,
  calcularEtanolGasolina,
  parsePrecoBR,
} from './etanolGasolina'

describe('calculadora etanol ou gasolina', () => {
  it('com os preços iniciais da ANP-SP indica etanol (66,4%)', () => {
    const resultado = calcularEtanolGasolina(PRECO_INICIAL_GASOLINA, PRECO_INICIAL_ETANOL)
    expect(resultado).not.toBeNull()
    expect(resultado?.relacao).toBeCloseTo(0.664, 3)
    expect(resultado?.compensa).toBe('etanol')
    expect(resultado?.precoLimiteEtanol).toBeCloseTo(4.459, 3)
  })

  it('indica gasolina quando o etanol passa de 70% do preço', () => {
    const resultado = calcularEtanolGasolina(6.0, 4.5)
    expect(resultado?.relacao).toBeCloseTo(0.75, 3)
    expect(resultado?.compensa).toBe('gasolina')
  })

  it('reconhece o empate em exatamente 70%', () => {
    expect(calcularEtanolGasolina(5.0, 3.5)?.compensa).toBe('empate')
  })

  it('calcula custo por km quando o consumo é informado', () => {
    const resultado = calcularEtanolGasolina(6.37, 4.23, 12, 8.5)
    expect(resultado?.custoPorKmGasolina).toBeCloseTo(0.531, 3)
    expect(resultado?.custoPorKmEtanol).toBeCloseTo(0.498, 3)
    expect(calcularEtanolGasolina(6.37, 4.23)?.custoPorKmEtanol).toBeNull()
  })

  it('rejeita preços inválidos e aceita formato brasileiro', () => {
    expect(calcularEtanolGasolina(0, 4.23)).toBeNull()
    expect(calcularEtanolGasolina(6.37, -1)).toBeNull()
    expect(parsePrecoBR('6,37')).toBe(6.37)
    expect(parsePrecoBR('R$ 4,23')).toBe(4.23)
    expect(parsePrecoBR('')).toBeNull()
    expect(parsePrecoBR('abc')).toBeNull()
  })
})
