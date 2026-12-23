import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { RodizioNotice } from './RodizioNotice'
import { rodizioSuspensoAtivo } from '../lib/rodizio'

afterEach(cleanup)

// Meio-dia UTC = manhã em São Paulo (UTC-3), sem ambiguidade de virada.
const em = (data: string) => new Date(`${data}T15:00:00Z`)

describe('rodizioSuspensoAtivo', () => {
  it('inativo antes da suspensão', () => {
    expect(rodizioSuspensoAtivo(em('2026-12-20'))).toBe(false)
  })

  it('ativo do primeiro ao último dia da suspensão', () => {
    expect(rodizioSuspensoAtivo(em('2026-12-21'))).toBe(true)
    expect(rodizioSuspensoAtivo(em('2026-12-23'))).toBe(true)
    expect(rodizioSuspensoAtivo(em('2027-01-10'))).toBe(true)
  })

  it('some quando o rodízio volta e depois', () => {
    expect(rodizioSuspensoAtivo(em('2027-01-11'))).toBe(false)
    expect(rodizioSuspensoAtivo(em('2027-01-12'))).toBe(false)
    expect(rodizioSuspensoAtivo(em('2027-02-01'))).toBe(false)
  })
})

describe('RodizioNotice', () => {
  it('mostra datas oficiais e distingue automóveis de caminhões', () => {
    render(<RodizioNotice agora={em('2026-12-23')} />)
    expect(screen.getByText(/rodízio suspenso em são paulo/i)).toBeTruthy()
    expect(screen.getByText(/21\/12\/2026/)).toBeTruthy()
    expect(screen.getByText(/11\/01\/2027/)).toBeTruthy()
    expect(screen.getByText(/automóveis/i)).toBeTruthy()
    expect(screen.getByText(/caminhões/i)).toBeTruthy()
    expect(screen.getByText(/portaria smt\/semtra nº 35/i)).toBeTruthy()
  })

  it('não renderiza nada após a volta do rodízio', () => {
    const { container } = render(<RodizioNotice agora={em('2027-01-15')} />)
    expect(container.firstChild).toBeNull()
  })
})
