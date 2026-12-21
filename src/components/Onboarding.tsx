import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../data/DataContext'
import { useTheme } from '../theme/ThemeContext'

const UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG',
  'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const

const inputClass =
  'mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 dark:border-slate-700 dark:bg-slate-950'
const primaryClass =
  'h-11 flex-1 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-500'
const ghostClass =
  'h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold dark:border-slate-700'

/** Placa antiga (ABC1234) ou Mercosul (ABC1D23), já normalizada sem hífen. */
function placaValida(placa: string): boolean {
  return /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(placa)
}

/**
 * Primeiro acesso em 3 passos: placa+UF (destrava IPVA), meta diária e
 * primeiro lançamento. Só aparece para quem ainda não concluiu, não tem
 * placa/meta salvas e não tem lançamentos — quem já usa o app não é
 * interrompido. Pular/Esc marca como concluído e não volta a mostrar.
 */
export function Onboarding() {
  const { settings, updateSettings } = useTheme()
  const { registros, loading } = useData()
  const navigate = useNavigate()
  const [passo, setPasso] = useState(1)
  const [placa, setPlaca] = useState('')
  const [uf, setUf] = useState('')
  const [meta, setMeta] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  // A decisão de mostrar é tomada uma única vez (após carregar os dados):
  // salvar a placa/meta durante o fluxo não pode fechar o modal no meio.
  const [aberto, setAberto] = useState<boolean | null>(null)

  useEffect(() => {
    if (loading || aberto !== null) return
    setAberto(
      !settings.onboardingConcluido &&
        !settings.placaVeiculo &&
        !settings.metaDiaria &&
        registros.length === 0,
    )
  }, [loading, aberto, settings, registros.length])

  const concluir = useCallback(() => {
    updateSettings({ onboardingConcluido: true })
    setAberto(false)
  }, [updateSettings])

  useEffect(() => {
    if (!aberto) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') concluir()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [aberto, concluir])

  if (!aberto) return null

  function avancarDaPlaca() {
    const normalizada = placa.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
    if (normalizada && !placaValida(normalizada)) {
      setErro('Confira a placa: use o formato ABC1D23 ou ABC1234.')
      return
    }
    if (normalizada && !uf) {
      setErro('Selecione o estado (UF) do veículo.')
      return
    }
    setErro(null)
    if (normalizada) {
      updateSettings({ placaVeiculo: normalizada, ufVeiculo: uf })
    }
    setPasso(2)
  }

  function avancarDaMeta() {
    const valor = Number(meta.replace(',', '.'))
    setErro(null)
    if (Number.isFinite(valor) && valor > 0) {
      updateSettings({ metaDiaria: valor })
    }
    setPasso(3)
  }

  function primeiroLancamento() {
    concluir()
    navigate('/lancamentos')
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center"
      role="presentation"
      onClick={concluir}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-titulo"
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-900"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Passo {passo} de 3
          </p>
          <div className="flex gap-1.5" aria-hidden="true">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={`h-2 w-6 rounded-full ${
                  n <= passo ? 'bg-emerald-600' : 'bg-slate-200 dark:bg-slate-700'
                }`}
              />
            ))}
          </div>
        </div>

        {passo === 1 ? (
          <div className="mt-4 space-y-4">
            <div>
              <h2 id="onboarding-titulo" className="text-xl font-bold">
                Qual é a placa do seu carro?
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Com a placa e o estado, o app mostra o vencimento do IPVA pelo final da placa e
                avisa antes de vencer.
              </p>
            </div>
            <div className="grid grid-cols-[1fr_7rem] gap-3">
              <label className="text-sm">
                Placa
                <input
                  autoFocus
                  value={placa}
                  onChange={(event) => setPlaca(event.target.value.toUpperCase())}
                  placeholder="ABC1D23"
                  maxLength={8}
                  autoComplete="off"
                  className={`${inputClass} uppercase`}
                />
              </label>
              <label className="text-sm">
                Estado (UF)
                <select
                  value={uf}
                  onChange={(event) => setUf(event.target.value)}
                  className={inputClass}
                >
                  <option value="">UF</option>
                  {UFS.map((sigla) => (
                    <option key={sigla} value={sigla}>
                      {sigla}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {erro ? (
              <p role="alert" className="text-sm text-rose-600">
                {erro}
              </p>
            ) : null}
            <div className="flex gap-2">
              <button type="button" onClick={concluir} className={ghostClass}>
                Pular
              </button>
              <button type="button" onClick={avancarDaPlaca} className={primaryClass}>
                Continuar
              </button>
            </div>
          </div>
        ) : null}

        {passo === 2 ? (
          <div className="mt-4 space-y-4">
            <div>
              <h2 id="onboarding-titulo" className="text-xl font-bold">
                Quanto você quer fazer por dia?
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                A meta diária aparece no Início com uma barra de progresso, para você saber se já
                bateu o dia.
              </p>
            </div>
            <label className="block text-sm">
              Meta diária (R$)
              <input
                autoFocus
                type="number"
                inputMode="decimal"
                min={0}
                step="10"
                value={meta}
                onChange={(event) => setMeta(event.target.value)}
                placeholder="Ex.: 300"
                className={inputClass}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              {[200, 300, 400, 500].map((valor) => (
                <button
                  key={valor}
                  type="button"
                  onClick={() => setMeta(String(valor))}
                  className={`h-10 rounded-full px-4 text-sm font-semibold ${
                    meta === String(valor)
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                >
                  R$ {valor}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setPasso(1)} className={ghostClass}>
                Voltar
              </button>
              <button type="button" onClick={concluir} className={ghostClass}>
                Pular
              </button>
              <button type="button" onClick={avancarDaMeta} className={primaryClass}>
                Continuar
              </button>
            </div>
          </div>
        ) : null}

        {passo === 3 ? (
          <div className="mt-4 space-y-4">
            <div>
              <h2 id="onboarding-titulo" className="text-xl font-bold">
                Pronto! Bora lançar o primeiro dia?
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Registre os ganhos de hoje (Uber, 99, Indrive), o combustível e a quilometragem.
                O Início já mostra seu lucro do dia e quanto falta para a meta.
              </p>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setPasso(2)} className={ghostClass}>
                Voltar
              </button>
              <button type="button" onClick={concluir} className={ghostClass}>
                Concluir
              </button>
              <button
                type="button"
                autoFocus
                onClick={primeiroLancamento}
                className={primaryClass}
              >
                Primeiro lançamento
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
