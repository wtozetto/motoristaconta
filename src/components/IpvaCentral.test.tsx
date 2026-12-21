import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS, type ContaFixaInput } from '../types'
import { IpvaCentral } from './IpvaCentral'

const updateSettings = vi.fn()

vi.mock('../theme/ThemeContext', () => ({
  useTheme: () => ({
    settings: { ...DEFAULT_SETTINGS, ufVeiculo: 'SP' },
    resolvedTheme: 'light',
    setTheme: vi.fn(),
    updateSettings,
  }),
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

beforeEach(() => {
  updateSettings.mockClear()
})

describe('IpvaCentral', () => {
  it('salva placa/UF, mostra vencimento SP, isenção e link oficial', async () => {
    const user = userEvent.setup()
    render(<IpvaCentral contasFixas={[]} onAdd={vi.fn(async () => {})} />)

    expect(document.getElementById('central-ipva')).toBeTruthy()
    await user.type(screen.getByLabelText(/placa do veículo/i), 'abc1d21')
    expect(screen.getByText(/11\/01\/2027/)).toBeTruthy()
    expect(screen.getByText(/3% de desconto/)).toBeTruthy()
    expect(screen.getByText(/Isenção em SP/)).toBeTruthy()

    const link = screen.getByRole('link', { name: /consultar valor exato no site oficial/i })
    expect(link.getAttribute('href')).toBe('https://pixveiculos.fazenda.sp.gov.br/')
    expect(screen.getByText(/não existe consulta automática gratuita/i)).toBeTruthy()

    await user.click(screen.getByRole('button', { name: /salvar placa e estado/i }))
    expect(updateSettings).toHaveBeenCalledWith(
      expect.objectContaining({ placaVeiculo: 'ABC1D21', ufVeiculo: 'SP' }),
    )
  })

  it('salva o valor consultado e cria o lembrete em 1 toque com ele', async () => {
    const user = userEvent.setup()
    const onAdd = vi.fn(async (_input: ContaFixaInput) => {})
    render(<IpvaCentral contasFixas={[]} onAdd={onAdd} />)

    await user.type(screen.getByLabelText(/placa do veículo/i), 'ABC1230')
    // MoneyInput lê os dígitos como centavos: 200000 = R$ 2.000,00
    await user.type(screen.getByLabelText(/valor que apareceu lá/i), '200000')
    await user.click(screen.getByRole('button', { name: /salvar valor consultado/i }))
    expect(updateSettings).toHaveBeenCalledWith({ ipvaValorConsultado: 2000 })

    await user.click(screen.getByRole('button', { name: /criar lembrete do ipva 2027/i }))
    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        titulo: 'IPVA 2027 (placa final 0)',
        tipo: 'ipva',
        valor: 2000,
        dataVencimento: '2027-01-22',
        status: 'pendente',
      }),
    )
    // placa/RENAVAM nunca vão para o lembrete
    const observacao = onAdd.mock.calls[0][0].observacao ?? ''
    expect(observacao).not.toContain('ABC1230')
  })

  it('estima pela FIPE (fetch mockado, sem rede) com caveat', async () => {
    const user = userEvent.setup()
    const respostas: Record<string, unknown> = {
      'https://parallelum.com.br/fipe/api/v1/carros/marcas': [{ codigo: '59', nome: 'VW' }],
      'https://parallelum.com.br/fipe/api/v1/carros/marcas/59/modelos': {
        modelos: [{ codigo: '5940', nome: 'Gol' }],
        anos: [],
      },
      'https://parallelum.com.br/fipe/api/v1/carros/marcas/59/modelos/5940/anos': [
        { codigo: '2020-1', nome: '2020 Gasolina' },
      ],
      'https://parallelum.com.br/fipe/api/v1/carros/marcas/59/modelos/5940/anos/2020-1': {
        Valor: 'R$ 50.000,00',
        Marca: 'VW',
        Modelo: 'Gol',
        AnoModelo: 2020,
        Combustivel: 'Gasolina',
        MesReferencia: 'dezembro de 2026',
      },
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => ({
        ok: url in respostas,
        status: url in respostas ? 200 : 404,
        json: async () => respostas[url],
      })),
    )

    render(<IpvaCentral contasFixas={[]} onAdd={vi.fn(async () => {})} />)
    await user.click(screen.getByRole('button', { name: /estimar pela fipe/i }))
    await screen.findByRole('option', { name: 'VW' })
    await user.selectOptions(screen.getByLabelText(/marca \(fipe\)/i), '59')
    await screen.findByRole('option', { name: 'Gol' })
    await user.selectOptions(screen.getByLabelText(/modelo \(fipe\)/i), '5940')
    await screen.findByRole('option', { name: '2020 Gasolina' })
    await user.selectOptions(screen.getByLabelText(/ano \(fipe\)/i), '2020-1')

    expect(await screen.findByText(/FIPE:/)).toBeTruthy()
    expect(screen.getByText(/IPVA estimado em SP/)).toBeTruthy()
    expect(screen.getAllByText(/R\$\s?2\.000,00/).length).toBeGreaterThan(0)
    expect(screen.getByText(/R\$\s?1\.940,00/)).toBeTruthy()
    expect(screen.getByText(/é uma estimativa.*confirme no site oficial/i)).toBeTruthy()
  })

  it('erro na FIPE mostra fallback manual sem quebrar a tela', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })))
    render(<IpvaCentral contasFixas={[]} onAdd={vi.fn(async () => {})} />)

    await user.click(screen.getByRole('button', { name: /estimar pela fipe/i }))
    expect(await screen.findByText(/não foi possível carregar a fipe/i)).toBeTruthy()

    await user.type(screen.getByLabelText(/valor venal/i), '5000000')
    expect(screen.getByText(/IPVA estimado em SP/)).toBeTruthy()
  })
})
