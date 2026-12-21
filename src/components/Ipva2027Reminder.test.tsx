import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Ipva2027Reminder } from './Ipva2027Reminder'

afterEach(cleanup)

describe('Ipva2027Reminder', () => {
  it('mostra vencimento e estimativa a partir do valor venal', async () => {
    const user = userEvent.setup()
    render(<Ipva2027Reminder contasFixas={[]} onAdd={vi.fn(async () => {})} />)

    await user.selectOptions(screen.getByLabelText(/final da placa/i), '1')
    expect(screen.getByText(/11\/01\/2027/)).toBeTruthy()

    // MoneyInput lê os dígitos como centavos: 5000000 = R$ 50.000,00
    await user.type(screen.getByLabelText(/valor venal/i), '5000000')

    expect(screen.getAllByText(/R\$\s?2\.000,00/)).toHaveLength(2) // IPVA estimado e fevereiro integral
    expect(screen.getByText(/R\$\s?1\.940,00/)).toBeTruthy()
    expect(screen.getByText(/5x de R\$\s?400,00/)).toBeTruthy()
    expect(screen.getAllByText(/alíquota de 4% para carros de passeio/i).length).toBeGreaterThan(0)
    expect(screen.getByText(/valor oficial é o da guia/i)).toBeTruthy()
  })
})
