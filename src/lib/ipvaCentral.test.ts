import { describe, expect, it } from 'vitest'
import {
  aliquotaIpvaPasseio,
  estimativaIpvaCentral,
  finalDaPlaca,
  fipeUrlAnos,
  fipeUrlMarcas,
  fipeUrlModelos,
  fipeUrlValor,
  formatarPlaca,
  linkOficialIpva,
  normalizarPlaca,
  normalizarRenavam,
  parseFipeModelos,
  parseFipeOpcoes,
  parseFipeValor,
  parseValorFipe,
  placaValida,
  renavamValido,
} from './ipvaCentral'

describe('placa', () => {
  it('normaliza e valida placa antiga e Mercosul', () => {
    expect(normalizarPlaca(' abc-1234 ')).toBe('ABC1234')
    expect(placaValida('ABC1234')).toBe(true)
    expect(placaValida('abc-1234')).toBe(true)
    expect(placaValida('ABC1D23')).toBe(true)
    expect(placaValida('abc1d23')).toBe(true)
  })

  it('rejeita formatos inválidos', () => {
    expect(placaValida('')).toBe(false)
    expect(placaValida('AB1234')).toBe(false)
    expect(placaValida('ABC123')).toBe(false)
    expect(placaValida('ABC12D3')).toBe(false)
    expect(placaValida('1234ABC')).toBe(false)
  })

  it('formata e extrai o final', () => {
    expect(formatarPlaca('abc1234')).toBe('ABC-1234')
    expect(formatarPlaca('abc1d23')).toBe('ABC1D23')
    expect(finalDaPlaca('ABC-1230')).toBe('0')
    expect(finalDaPlaca('ABC1D23')).toBe('3')
    expect(finalDaPlaca('placa-errada')).toBeNull()
  })
})

describe('renavam', () => {
  it('normaliza dígitos e valida 9 a 11', () => {
    expect(normalizarRenavam('123.456.789-01')).toBe('12345678901')
    expect(renavamValido('123456789')).toBe(true)
    expect(renavamValido('12345678901')).toBe(true)
    expect(renavamValido('12345')).toBe(false)
    expect(renavamValido('')).toBe(false)
  })
})

describe('alíquotas e links oficiais', () => {
  it('SP passeio é 4% e UF desconhecida é null', () => {
    expect(aliquotaIpvaPasseio('SP')).toBe(0.04)
    expect(aliquotaIpvaPasseio('sp')).toBe(0.04)
    expect(aliquotaIpvaPasseio('RJ')).toBe(0.04)
    expect(aliquotaIpvaPasseio('XX')).toBeNull()
  })

  it('SP aponta para o Pix Veículos da Sefaz-SP', () => {
    expect(linkOficialIpva('SP')?.url).toBe('https://pixveiculos.fazenda.sp.gov.br/')
  })

  it('outras UFs apontam para o Detran oficial da UF', () => {
    expect(linkOficialIpva('RJ')?.url).toBe('https://www.detran.rj.gov.br/')
    expect(linkOficialIpva('mg')?.url).toBe('https://www.detran.mg.gov.br/')
    expect(linkOficialIpva('XX')).toBeNull()
  })
})

describe('estimativaIpvaCentral', () => {
  it('SP reusa a estimativa 2027 (janeiro −3%, fevereiro, 5 parcelas)', () => {
    const e = estimativaIpvaCentral(50000, 'SP')
    expect(e).toMatchObject({
      uf: 'SP',
      aliquota: 0.04,
      ipva: 2000,
      janeiroComDesconto: 1940,
      fevereiroIntegral: 2000,
      parcela: 400,
      parcelas: 5,
    })
  })

  it('outra UF é valor × alíquota, sem desconto/parcelas presumidos', () => {
    const e = estimativaIpvaCentral(50000, 'SC') // 2%
    expect(e?.ipva).toBe(1000)
    expect(e?.janeiroComDesconto).toBeNull()
    expect(e?.parcela).toBeNull()
  })

  it('valor inválido ou UF desconhecida retorna null', () => {
    expect(estimativaIpvaCentral(0, 'SP')).toBeNull()
    expect(estimativaIpvaCentral(-1, 'SP')).toBeNull()
    expect(estimativaIpvaCentral(Number.NaN, 'SP')).toBeNull()
    expect(estimativaIpvaCentral(50000, 'XX')).toBeNull()
  })
})

describe('FIPE parallelum', () => {
  it('monta as URLs de marcas/modelos/anos/valor', () => {
    expect(fipeUrlMarcas()).toBe('https://parallelum.com.br/fipe/api/v1/carros/marcas')
    expect(fipeUrlModelos('59')).toBe(
      'https://parallelum.com.br/fipe/api/v1/carros/marcas/59/modelos',
    )
    expect(fipeUrlAnos('59', '5940')).toBe(
      'https://parallelum.com.br/fipe/api/v1/carros/marcas/59/modelos/5940/anos',
    )
    expect(fipeUrlValor('59', '5940', '2014-3')).toBe(
      'https://parallelum.com.br/fipe/api/v1/carros/marcas/59/modelos/5940/anos/2014-3',
    )
  })

  it('parseia o valor formatado da FIPE', () => {
    expect(parseValorFipe('R$ 50.000,00')).toBe(50000)
    expect(parseValorFipe('R$ 1.234,56')).toBe(1234.56)
    expect(parseValorFipe('50000')).toBe(50000)
    expect(parseValorFipe('')).toBeNull()
    expect(parseValorFipe('sem valor')).toBeNull()
    expect(parseValorFipe('R$ 0,00')).toBeNull()
  })

  it('normaliza opções, modelos e valor da API', () => {
    expect(parseFipeOpcoes([{ codigo: 59, nome: 'VW' }, { codigo: 'x' }, null])).toEqual([
      { codigo: '59', nome: 'VW' },
    ])
    expect(parseFipeOpcoes('não é lista')).toEqual([])
    expect(
      parseFipeModelos({ modelos: [{ codigo: '1', nome: 'Gol' }], anos: [] }),
    ).toEqual([{ codigo: '1', nome: 'Gol' }])
    expect(
      parseFipeValor({
        Valor: 'R$ 50.000,00',
        Marca: 'VW',
        Modelo: 'Gol',
        AnoModelo: 2020,
        Combustivel: 'Flex',
        MesReferencia: 'dezembro de 2026',
      }),
    ).toMatchObject({ valor: 50000, marca: 'VW', anoModelo: 2020 })
    expect(parseFipeValor({ Valor: '—' })).toBeNull()
    expect(parseFipeValor(null)).toBeNull()
  })
})
