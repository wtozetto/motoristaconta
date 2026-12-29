import { useState } from 'react'
import { formatBRL, formatPercent } from '../lib/format'
import {
  FONTE_PRECOS_INICIAIS,
  PRECO_INICIAL_ETANOL,
  PRECO_INICIAL_GASOLINA,
  calcularEtanolGasolina,
  parsePrecoBR,
} from '../lib/etanolGasolina'

function precoParaCampo(valor: number): string {
  return valor.toFixed(2).replace('.', ',')
}

/**
 * Calculadora etanol ou gasolina pela regra dos 70%. Os preços iniciais
 * são médias da ANP em SP (semana de 20 a 26/12/2026) e ficam editáveis;
 * nada é salvo nem enviado, é só uma conta na tela.
 */
export function EtanolGasolinaCalculator() {
  const [gasolina, setGasolina] = useState(precoParaCampo(PRECO_INICIAL_GASOLINA))
  const [etanol, setEtanol] = useState(precoParaCampo(PRECO_INICIAL_ETANOL))
  const [consumoGasolina, setConsumoGasolina] = useState('')
  const [consumoEtanol, setConsumoEtanol] = useState('')

  const precoGasolina = parsePrecoBR(gasolina)
  const precoEtanol = parsePrecoBR(etanol)
  const resultado =
    precoGasolina && precoEtanol
      ? calcularEtanolGasolina(
          precoGasolina,
          precoEtanol,
          parsePrecoBR(consumoGasolina),
          parsePrecoBR(consumoEtanol),
        )
      : null

  const inputClass =
    'mt-1 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-slate-950'

  return (
    <section className="card space-y-3 p-4" aria-labelledby="etanol-gasolina-titulo">
      <div>
        <h2 id="etanol-gasolina-titulo" className="font-semibold">
          Etanol ou gasolina?
        </h2>
        <p className="text-sm text-slate-500">
          Pela regra dos 70%: se o etanol custar até 70% do preço da gasolina, ele tende a
          compensar. {FONTE_PRECOS_INICIAIS}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          Gasolina (R$/L)
          <input
            value={gasolina}
            onChange={(event) => setGasolina(event.target.value)}
            inputMode="decimal"
            className={inputClass}
          />
        </label>
        <label className="block text-sm">
          Etanol (R$/L)
          <input
            value={etanol}
            onChange={(event) => setEtanol(event.target.value)}
            inputMode="decimal"
            className={inputClass}
          />
        </label>
        <label className="block text-sm">
          Consumo na gasolina (km/L, opcional)
          <input
            value={consumoGasolina}
            onChange={(event) => setConsumoGasolina(event.target.value)}
            inputMode="decimal"
            placeholder="Ex.: 12"
            className={inputClass}
          />
        </label>
        <label className="block text-sm">
          Consumo no etanol (km/L, opcional)
          <input
            value={consumoEtanol}
            onChange={(event) => setConsumoEtanol(event.target.value)}
            inputMode="decimal"
            placeholder="Ex.: 8,5"
            className={inputClass}
          />
        </label>
      </div>
      {resultado ? (
        <div className="space-y-1 text-sm" aria-live="polite">
          <p>
            O etanol está a <strong>{formatPercent(resultado.relacao)}</strong> do preço da
            gasolina.{' '}
            {resultado.compensa === 'etanol' ? (
              <>
                Na conta dos 70%, <strong>compensa abastecer com etanol</strong>.
              </>
            ) : resultado.compensa === 'gasolina' ? (
              <>
                Na conta dos 70%, <strong>compensa abastecer com gasolina</strong>.
              </>
            ) : (
              <>
                Está no limite dos 70%: <strong>empate</strong> na conta.
              </>
            )}
          </p>
          <p>
            O etanol compensa até <strong>{formatBRL(resultado.precoLimiteEtanol)}/L</strong>{' '}
            com a gasolina nesse preço.
          </p>
          {resultado.custoPorKmGasolina !== null && resultado.custoPorKmEtanol !== null ? (
            <p>
              Custo por km com seu consumo: gasolina{' '}
              <strong>{formatBRL(resultado.custoPorKmGasolina)}/km</strong> · etanol{' '}
              <strong>{formatBRL(resultado.custoPorKmEtanol)}/km</strong>.
            </p>
          ) : null}
          <p className="text-xs text-slate-500">
            A regra dos 70% é uma referência: o consumo real varia por veículo, trajeto e
            condução, então não é garantia de economia para todo carro flex.
          </p>
        </div>
      ) : (
        <p className="text-sm text-rose-600" role="alert">
          Informe preços válidos de gasolina e etanol para ver o resultado.
        </p>
      )}
    </section>
  )
}
