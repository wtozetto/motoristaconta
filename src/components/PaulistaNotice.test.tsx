import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { PaulistaNotice } from './PaulistaNotice'
import { RodizioNotice } from './RodizioNotice'
import { paulistaInterditadaAtiva } from '../lib/paulista'

afterEach(cleanup)

// Meio-dia UTC = manhã em São Paulo (UTC-3), sem ambiguidade de virada.
const em = (data: string) => new Date(`${data}T15:00:00Z`)

describe('paulistaInterditadaAtiva', () => {
  it('inativo antes da interdição total', () => {
    expect(paulistaInterditadaAtiva(em('2026-12-17'))).toBe(false)
  })

  it('ativo do primeiro ao último dia da interdição', () => {
    expect(paulistaInterditadaAtiva(em('2026-12-18'))).toBe(true)
    expect(paulistaInterditadaAtiva(em('2026-12-23'))).toBe(true)
    expect(paulistaInterditadaAtiva(em('2027-01-06'))).toBe(true)
  })

  it('some sozinho após 06/01/2027', () => {
    expect(paulistaInterditadaAtiva(em('2027-01-07'))).toBe(false)
    expect(paulistaInterditadaAtiva(em('2027-01-15'))).toBe(false)
    expect(paulistaInterditadaAtiva(em('2027-02-01'))).toBe(false)
  })
})

describe('PaulistaNotice', () => {
  it('mostra trecho, período e fechamento do túnel', () => {
    render(<PaulistaNotice agora={em('2026-12-23')} />)
    expect(screen.getByText(/av\. paulista interditada/i)).toBeTruthy()
    expect(screen.getByText(/bela cintra/i)).toBeTruthy()
    expect(screen.getByText(/haddock lobo/i)).toBeTruthy()
    expect(screen.getByText(/06\/01\/2027/)).toBeTruthy()
    expect(screen.getByText(/22h às 5h/)).toBeTruthy()
  })

  it('não renderiza nada após o fim do período', () => {
    const { container } = render(<PaulistaNotice agora={em('2027-01-07')} />)
    expect(container.firstChild).toBeNull()
  })

  it('é separado do banner de rodízio, que continua como está', () => {
    render(
      <>
        <RodizioNotice agora={em('2026-12-23')} />
        <PaulistaNotice agora={em('2026-12-23')} />
      </>,
    )
    expect(screen.getByText(/rodízio suspenso em são paulo/i)).toBeTruthy()
    expect(screen.getByText(/av\. paulista interditada/i)).toBeTruthy()
  })
})
