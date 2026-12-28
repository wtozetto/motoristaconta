import { useEffect, useMemo, useState } from 'react'
import { formatBRL } from '../lib/format'
import type { CustoKmInput } from '../lib/ferramentas'
import {
  avaliarCorrida, configDoCustoKm, VALE_CORRIDA_PADRAO,
  type ValeCorridaConfig, type ValeCorridaInput,
} from '../lib/valeCorrida'

const STORAGE_KEY = 'mc-vale-corrida'
const bigInput =
  'mt-1 h-14 w-full rounded-xl border px-3 text-lg font-semibold dark:border-slate-700 dark:bg-slate-950'
const smallInput =
  'mt-1 h-11 w-full rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-950'

function Campo({
  label, value, onChange, step = '0.01', grande = false,
}: {
  label: string; value: number; onChange: (n: number) => void; step?: string; grande?: boolean
}) {
  return (
    <label className="text-sm font-medium">{label}
      <input
        type="number" min="0" step={step} inputMode="decimal" value={value || ''}
        placeholder="0" className={grande ? bigInput : smallInput}
        onChange={(e) => onChange(Math.max(0, Number(e.target.value.replace(',', '.')) || 0))}
      />
    </label>
  )
}

const VEREDITO_UI = {
  verde: { titulo: '✅ Vale a pena', classes: 'bg-emerald-600 text-white' },
  amarelo: { titulo: '⚠️ No limite', classes: 'bg-amber-400 text-amber-950' },
  vermelho: { titulo: '🛑 Passa', classes: 'bg-rose-600 text-white' },
  incompleto: { titulo: 'Preencha valor, km e tempo', classes: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200' },
} as const

export function ValeCorrida({ custoKm }: { custoKm: CustoKmInput }) {
  const [corrida, setCorrida] = useState<ValeCorridaInput>({
    valor: 0, kmDeslocamento: 0, kmCorrida: 0, minutos: 0, pedagio: 0,
  })
  const [config, setConfig] = useState<ValeCorridaConfig>(() => {
    try {
      const salvo = localStorage.getItem(STORAGE_KEY)
      if (salvo) return { ...VALE_CORRIDA_PADRAO, ...JSON.parse(salvo) }
    } catch { /* usa a semente abaixo */ }
    return configDoCustoKm(custoKm)
  })
  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(config)) }, [config])

  const r = useMemo(() => avaliarCorrida(corrida, config), [corrida, config])
  const ui = VEREDITO_UI[r.veredito]
  const setC = (patch: Partial<ValeCorridaInput>) => setCorrida({ ...corrida, ...patch })
  const setCfg = (patch: Partial<ValeCorridaConfig>) => setConfig({ ...config, ...patch })

  return (
    <div>
      <p className="mt-1 text-sm text-slate-500">
        Antes de aceitar: digite o que a corrida paga, os km (ida até o passageiro + corrida) e o tempo total.
        O veredito já abate combustível, reserva de manutenção e custo fixo rateado — decisão de um olhar.
      </p>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Campo grande label="Valor da corrida (R$)" value={corrida.valor} onChange={(n) => setC({ valor: n })} />
        <Campo grande label="Tempo total (min)" value={corrida.minutos} step="1" onChange={(n) => setC({ minutos: n })} />
        <Campo grande label="Km até o passageiro" value={corrida.kmDeslocamento} step="0.1" onChange={(n) => setC({ kmDeslocamento: n })} />
        <Campo grande label="Km da corrida" value={corrida.kmCorrida} step="0.1" onChange={(n) => setC({ kmCorrida: n })} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Campo label="Pedágio/outros (R$, opcional)" value={corrida.pedagio} onChange={(n) => setC({ pedagio: n })} />
        <p className="self-end pb-2 text-sm text-slate-500">Km total: <strong>{r.kmTotal.toLocaleString('pt-BR')} km</strong></p>
      </div>

      <div aria-live="polite" className={`mt-4 rounded-2xl p-4 text-center ${ui.classes}`}>
        <p className="text-3xl font-extrabold">{ui.titulo}</p>
        {r.veredito !== 'incompleto' && (
          <>
            <p className="mt-1 text-lg font-bold">Lucro estimado: {formatBRL(r.lucro)}</p>
            <p className="text-sm font-semibold">
              {r.lucroPorKm !== null && <>{formatBRL(r.lucroPorKm)}/km líquido</>}
              {r.lucroPorHora !== null && <> · {formatBRL(r.lucroPorHora)}/hora líquido</>}
            </p>
            {r.veredito !== 'verde' && (
              <p className="mt-1 text-sm">Para valer a pena, precisaria pagar pelo menos <strong>{formatBRL(r.valorMinimoVerde)}</strong>.</p>
            )}
          </>
        )}
      </div>

      {r.veredito !== 'incompleto' && (
        <ul className="mt-3 space-y-1 text-sm">
          <li className="flex justify-between border-b border-dashed pb-1 dark:border-slate-800">
            <span>Combustível/desgaste ({formatBRL(config.variavelPorKm)}/km)</span><strong>− {formatBRL(r.custoVariavel)}</strong>
          </li>
          <li className="flex justify-between border-b border-dashed pb-1 dark:border-slate-800">
            <span>Reserva manutenção/pneus/óleo ({formatBRL(config.reservaPorKm)}/km)</span><strong>− {formatBRL(r.custoReserva)}</strong>
          </li>
          <li className="flex justify-between border-b border-dashed pb-1 dark:border-slate-800">
            <span>Custo fixo rateado ({formatBRL(config.fixoMensal)}/mês ÷ {config.kmMes.toLocaleString('pt-BR')} km)</span><strong>− {formatBRL(r.custoFixo)}</strong>
          </li>
          {corrida.pedagio > 0 && (
            <li className="flex justify-between border-b border-dashed pb-1 dark:border-slate-800">
              <span>Pedágio/outros</span><strong>− {formatBRL(corrida.pedagio)}</strong>
            </li>
          )}
          <li className="flex justify-between pt-1">
            <span>Custo total abatido</span><strong>{formatBRL(r.custoTotal)}</strong>
          </li>
        </ul>
      )}

      <details className="mt-4">
        <summary className="cursor-pointer text-sm font-semibold">Ajustar custos e metas do veredito</summary>
        <p className="mt-2 text-xs text-slate-500">
          Os custos vieram do seu custo completo por km (seção 8), decomposto sem contar duas vezes:
          combustível vira custo variável, manutenção + pneus viram a reserva e seguro + depreciação viram o fixo mensal.
          Some IPVA, licenciamento, financiamento/aluguel e DAS no fixo mensal se quiser incluí-los.
          Verde = lucro que bate suas metas de R$/hora e R$/km líquidos; amarelo = lucro positivo até 40% abaixo da meta;
          vermelho = prejuízo ou muito abaixo. Fica salvo neste aparelho. Estimativa para decidir rápido — não é promessa de ganho.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Campo label="Combustível/desgaste (R$/km)" value={config.variavelPorKm} onChange={(n) => setCfg({ variavelPorKm: n })} />
          <Campo label="Reserva manutenção/pneus (R$/km)" value={config.reservaPorKm} onChange={(n) => setCfg({ reservaPorKm: n })} />
          <Campo label="Custo fixo do mês (R$)" value={config.fixoMensal} onChange={(n) => setCfg({ fixoMensal: n })} />
          <Campo label="Km rodados no mês" value={config.kmMes} step="1" onChange={(n) => setCfg({ kmMes: n })} />
          <Campo label="Meta mínima (R$/hora líquido)" value={config.metaHoraLiquida} onChange={(n) => setCfg({ metaHoraLiquida: n })} />
          <Campo label="Meta mínima (R$/km líquido)" value={config.metaKmLiquido} onChange={(n) => setCfg({ metaKmLiquido: n })} />
        </div>
        <p className="mt-2 text-sm text-slate-500">
          Custo total configurado: <strong>{formatBRL(config.variavelPorKm + config.reservaPorKm + r.fixoPorKm)}/km</strong>
          {' '}(variável + reserva + fixo rateado de {formatBRL(r.fixoPorKm)}/km).
        </p>
      </details>
    </div>
  )
}
