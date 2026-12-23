import { useState } from 'react'
import { formatBRL, formatDateISO } from '../lib/format'
import {
  IPVA_2027_FINAIS,
  IPVA_2027_FONTE,
  estimativaIpva2027,
  type TipoVeiculoIpva2027,
  ipva2027Observacao,
  ipva2027Titulo,
  ipva2027VencimentoISO,
} from '../lib/ipva2027'
import { MoneyInput } from './MoneyInput'
import type { ContaFixa, ContaFixaInput } from '../types'

interface Ipva2027ReminderProps {
  contasFixas: ContaFixa[]
  onAdd: (input: ContaFixaInput) => Promise<void>
}

/**
 * Lembrete do IPVA SP 2027 por final de placa, com estimativa de valor a
 * partir do valor venal informado (alíquota de 4% de carros de passeio).
 * A estimativa é só exibida na tela: não é salva nem processa pagamento.
 */
export function Ipva2027Reminder({ contasFixas, onAdd }: Ipva2027ReminderProps) {
  const [finalPlaca, setFinalPlaca] = useState('')
  const [valorVenal, setValorVenal] = useState(0)
  const [tipoVeiculo, setTipoVeiculo] = useState<TipoVeiculoIpva2027>('comum')
  const estimativa = estimativaIpva2027(valorVenal, tipoVeiculo)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const vencimento = finalPlaca ? ipva2027VencimentoISO(finalPlaca) : null
  const jaCadastrado = finalPlaca
    ? contasFixas.some(
        (conta) =>
          conta.tipo === 'ipva' &&
          conta.titulo === ipva2027Titulo(finalPlaca) &&
          conta.dataVencimento === vencimento,
      )
    : false

  async function handleAdd() {
    if (!finalPlaca || !vencimento || jaCadastrado) return
    setSaving(true)
    setError(null)
    setFeedback(null)
    try {
      await onAdd({
        titulo: ipva2027Titulo(finalPlaca),
        tipo: 'ipva',
        valor: 0,
        dataVencimento: vencimento,
        observacao: ipva2027Observacao(finalPlaca),
        status: 'pendente',
      })
      setFeedback(
        `Lembrete criado: IPVA 2027 da placa final ${finalPlaca} vence em ${formatDateISO(vencimento)}.`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar o lembrete do IPVA.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="card space-y-3 p-4" aria-labelledby="ipva-2027-titulo">
      <div>
        <h2 id="ipva-2027-titulo" className="font-semibold">IPVA SP 2027 por final de placa</h2>
        <p className="text-sm text-slate-500">
          Informe só o final da placa para ver seu vencimento de janeiro e criar o lembrete.
        </p>
      </div>
      <label className="block text-sm sm:max-w-xs">
        Final da placa
        <select
          value={finalPlaca}
          onChange={(event) => {
            setFinalPlaca(event.target.value)
            setFeedback(null)
            setError(null)
          }}
          className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="">Selecione…</option>
          {IPVA_2027_FINAIS.map((final) => (
            <option key={final} value={final}>
              Final {final}
            </option>
          ))}
        </select>
      </label>
      {vencimento ? (
        <div className="space-y-1 text-sm">
          <p>
            Placa final <strong>{finalPlaca}</strong>: vencimento em{' '}
            <strong>{formatDateISO(vencimento)}</strong>.
          </p>
          <p>Pagamento integral em janeiro: <strong>3% de desconto</strong>.</p>
          <p>Pagamento integral em fevereiro: sem desconto, no mesmo dia do final da placa.</p>
          <p>
            Parcelamento sem desconto em <strong>até 5 vezes</strong> (janeiro a maio), conforme o
            valor do imposto.
          </p>
        </div>
      ) : null}
      <div className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
        <label className="block text-sm sm:max-w-xs">
          Tipo do veículo
          <select value={tipoVeiculo} onChange={(e)=>setTipoVeiculo(e.target.value as TipoVeiculoIpva2027)} className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-slate-950">
            <option value="comum">Carro comum — 4%</option>
            <option value="hibrido">Híbrido flex ou a etanol — 1%</option>
          </select>
        </label>
        <div className="sm:max-w-xs">
          <MoneyInput
            id="ipva-2027-valor-venal"
            label="Valor venal do veículo (R$)"
            value={valorVenal}
            onChange={setValorVenal}
            hint="Comum: 4%. Híbrido flex/etanol: 1% (SP 2027)."
          />
        </div>
        {estimativa ? (
          <div className="space-y-1 text-sm">
            <p>
              IPVA estimado: <strong>{formatBRL(estimativa.ipva)}</strong> ({tipoVeiculo === 'hibrido' ? '1%' : '4%'} de{' '}
              {formatBRL(estimativa.valorVenal)})
            </p>
            <p>
              Cota única em janeiro{vencimento ? ` (até ${formatDateISO(vencimento)})` : ''} com
              3% de desconto: <strong>{formatBRL(estimativa.janeiroComDesconto)}</strong>
            </p>
            <p>
              Cota única em fevereiro, sem desconto:{' '}
              <strong>{formatBRL(estimativa.fevereiroIntegral)}</strong>
            </p>
            <p>
              Parcelado sem desconto: <strong>{estimativa.parcelas}x de{' '}
              {formatBRL(estimativa.parcela)}</strong> (janeiro a maio)
            </p>
          </div>
        ) : (
          <p className="text-sm text-slate-500">
            Informe o valor venal para ver a cota única de janeiro com 3% de desconto, o integral
            de fevereiro e o valor de cada parcela.
          </p>
        )}
        <p className="text-xs text-slate-500">
          É uma estimativa: 4% carro comum ou 1% híbrido flex/etanol (SP 2027). O valor oficial é o da
          guia do IPVA.
        </p>
      </div>
      {jaCadastrado ? (
        <p className="text-sm text-emerald-700 dark:text-emerald-300">
          Esse lembrete já está cadastrado nos seus vencimentos.
        </p>
      ) : null}
      {feedback ? <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{feedback}</p> : null}
      {error ? <p role="alert" className="text-sm text-rose-600">{error}</p> : null}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!finalPlaca || jaCadastrado || saving}
          onClick={() => void handleAdd()}
          className="btn-primary h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
        >
          {saving ? 'Criando…' : 'Criar lembrete do IPVA 2027'}
        </button>
        <a
          href={IPVA_2027_FONTE}
          target="_blank"
          rel="noreferrer"
          className="text-xs text-slate-500 underline"
        >
          Calendário oficial: Decreto SP nº 70.960/2026
        </a>
      </div>
    </section>
  )
}
