import { useState } from 'react'
import { formatBRL, formatDateISO, formatPercent } from '../lib/format'
import { IPVA_ESTADOS, ipvaDoEstado } from '../lib/ferramentas'
import {
  IPVA_2027_FONTE,
  type TipoVeiculoIpva2027,
  ipva2027Observacao,
  ipva2027Titulo,
  ipva2027VencimentoISO,
} from '../lib/ipva2027'
import {
  IPVA_SP_SIVEI,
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
  placaValida,
  renavamValido,
  type FipeOpcao,
  type FipeValorVeiculo,
} from '../lib/ipvaCentral'
import { useTheme } from '../theme/ThemeContext'
import { MoneyInput } from './MoneyInput'
import type { ContaFixa, ContaFixaInput } from '../types'

interface IpvaCentralProps {
  contasFixas: ContaFixa[]
  onAdd: (input: ContaFixaInput) => Promise<void>
}

const inputClass =
  'mt-1 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-slate-950'

async function buscarJson(url: string): Promise<unknown> {
  const resposta = await fetch(url)
  if (!resposta.ok) throw new Error(`FIPE respondeu ${resposta.status}`)
  return resposta.json() as Promise<unknown>
}

/**
 * Central do IPVA (itens A+B da auditoria): placa/UF/RENAVAM salvos nas
 * settings, vencimento SP 2027 por final, isenção da UF, link para o valor
 * exato no site oficial (não há consulta automática gratuita pela placa),
 * valor consultado salvo + lembrete em 1 toque e estimativa FIPE × alíquota.
 * Placa/RENAVAM nunca são logados nem enviados a terceiros.
 */
export function IpvaCentral({ contasFixas, onAdd }: IpvaCentralProps) {
  const { settings, updateSettings } = useTheme()

  const [placa, setPlaca] = useState(() => settings.placaVeiculo ?? '')
  const [uf, setUf] = useState(() => settings.ufVeiculo ?? 'SP')
  const [renavam, setRenavam] = useState(() => settings.renavamVeiculo ?? '')
  const [valorConsultado, setValorConsultado] = useState(() => settings.ipvaValorConsultado ?? 0)
  const [dataLembrete, setDataLembrete] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [savingLembrete, setSavingLembrete] = useState(false)

  // FIPE (carregada sob demanda, para não gastar a cota gratuita da API)
  const [marcas, setMarcas] = useState<FipeOpcao[]>([])
  const [modelos, setModelos] = useState<FipeOpcao[]>([])
  const [anos, setAnos] = useState<FipeOpcao[]>([])
  const [marcaCodigo, setMarcaCodigo] = useState('')
  const [modeloCodigo, setModeloCodigo] = useState('')
  const [anoCodigo, setAnoCodigo] = useState('')
  const [fipeVeiculo, setFipeVeiculo] = useState<FipeValorVeiculo | null>(null)
  const [fipeLoading, setFipeLoading] = useState<string | null>(null)
  const [fipeError, setFipeError] = useState<string | null>(null)
  const [valorVenalManual, setValorVenalManual] = useState(0)
  const [tipoVeiculo, setTipoVeiculo] = useState<TipoVeiculoIpva2027>('comum')

  const placaOk = placaValida(placa)
  const finalPlaca = finalDaPlaca(placa)
  const isencao = ipvaDoEstado(uf)
  const linkOficial = linkOficialIpva(uf)
  const vencimentoSP = uf === 'SP' && finalPlaca ? ipva2027VencimentoISO(finalPlaca) : null

  const valorBaseEstimativa = fipeVeiculo?.valor ?? valorVenalManual
  const estimativa = estimativaIpvaCentral(valorBaseEstimativa, uf, tipoVeiculo)

  const tituloLembrete =
    uf === 'SP' && finalPlaca ? ipva2027Titulo(finalPlaca) : `IPVA 2027 (${uf})`
  const vencimentoLembrete = vencimentoSP ?? dataLembrete
  const valorLembrete = valorConsultado > 0 ? valorConsultado : (estimativa?.ipva ?? 0)
  const jaCadastrado = vencimentoLembrete
    ? contasFixas.some(
        (conta) =>
          conta.tipo === 'ipva' &&
          conta.titulo === tituloLembrete &&
          conta.dataVencimento === vencimentoLembrete,
      )
    : false

  function limparAvisos() {
    setFeedback(null)
    setError(null)
  }

  function salvarVeiculo() {
    limparAvisos()
    if (placa && !placaOk) {
      setError('Placa inválida: use o formato ABC1234 ou Mercosul ABC1D23.')
      return
    }
    if (renavam && !renavamValido(renavam)) {
      setError('RENAVAM inválido: são de 9 a 11 dígitos (ou deixe em branco).')
      return
    }
    updateSettings({
      placaVeiculo: placa ? normalizarPlaca(placa) : undefined,
      ufVeiculo: uf,
      renavamVeiculo: renavam ? normalizarRenavam(renavam) : undefined,
    })
    setFeedback('Veículo salvo: placa, estado e RENAVAM ficam nas suas configurações.')
  }

  function salvarValorConsultado() {
    limparAvisos()
    updateSettings({ ipvaValorConsultado: valorConsultado > 0 ? valorConsultado : undefined })
    setFeedback(
      valorConsultado > 0
        ? `Valor oficial salvo: ${formatBRL(valorConsultado)}.`
        : 'Valor consultado apagado.',
    )
  }

  async function criarLembrete() {
    if (!vencimentoLembrete || jaCadastrado) return
    setSavingLembrete(true)
    limparAvisos()
    try {
      const observacao =
        uf === 'SP' && finalPlaca
          ? ipva2027Observacao(finalPlaca)
          : `IPVA 2027 (${uf}): confira vencimento, desconto e parcelas no site oficial do estado.`
      await onAdd({
        titulo: tituloLembrete,
        tipo: 'ipva',
        valor: valorLembrete,
        dataVencimento: vencimentoLembrete,
        observacao:
          valorConsultado > 0
            ? `${observacao} Valor consultado no site oficial.`
            : estimativa
              ? `${observacao} Valor estimado — confirme no site oficial.`
              : observacao,
        status: 'pendente',
      })
      setFeedback(
        `Lembrete criado: ${tituloLembrete} vence em ${formatDateISO(vencimentoLembrete)}` +
          (valorLembrete > 0 ? `, ${formatBRL(valorLembrete)}.` : '.'),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar o lembrete do IPVA.')
    } finally {
      setSavingLembrete(false)
    }
  }

  async function carregarMarcas() {
    setFipeLoading('marcas')
    setFipeError(null)
    try {
      setMarcas(parseFipeOpcoes(await buscarJson(fipeUrlMarcas())))
    } catch {
      setFipeError('Não foi possível carregar a FIPE agora. Use o valor venal manual abaixo.')
    } finally {
      setFipeLoading(null)
    }
  }

  async function selecionarMarca(codigo: string) {
    setMarcaCodigo(codigo)
    setModeloCodigo('')
    setAnoCodigo('')
    setModelos([])
    setAnos([])
    setFipeVeiculo(null)
    if (!codigo) return
    setFipeLoading('modelos')
    setFipeError(null)
    try {
      setModelos(parseFipeModelos(await buscarJson(fipeUrlModelos(codigo))))
    } catch {
      setFipeError('Não foi possível carregar os modelos da FIPE. Use o valor venal manual abaixo.')
    } finally {
      setFipeLoading(null)
    }
  }

  async function selecionarModelo(codigo: string) {
    setModeloCodigo(codigo)
    setAnoCodigo('')
    setAnos([])
    setFipeVeiculo(null)
    if (!codigo || !marcaCodigo) return
    setFipeLoading('anos')
    setFipeError(null)
    try {
      setAnos(parseFipeOpcoes(await buscarJson(fipeUrlAnos(marcaCodigo, codigo))))
    } catch {
      setFipeError('Não foi possível carregar os anos da FIPE. Use o valor venal manual abaixo.')
    } finally {
      setFipeLoading(null)
    }
  }

  async function selecionarAno(codigo: string) {
    setAnoCodigo(codigo)
    setFipeVeiculo(null)
    if (!codigo || !marcaCodigo || !modeloCodigo) return
    setFipeLoading('valor')
    setFipeError(null)
    try {
      const veiculo = parseFipeValor(
        await buscarJson(fipeUrlValor(marcaCodigo, modeloCodigo, codigo)),
      )
      if (!veiculo) throw new Error('valor FIPE inválido')
      setFipeVeiculo(veiculo)
    } catch {
      setFipeError('Não foi possível obter o valor FIPE. Use o valor venal manual abaixo.')
    } finally {
      setFipeLoading(null)
    }
  }

  return (
    <section id="central-ipva" className="card space-y-4 p-4" aria-labelledby="central-ipva-titulo">
      <div>
        <h2 id="central-ipva-titulo" className="font-semibold">Central do IPVA</h2>
        <p className="text-sm text-slate-500">
          Salve a placa uma vez: vencimento, isenção do estado, estimativa e o caminho para o
          valor exato ficam num lugar só.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm">
          Placa do veículo
          <input
            value={placa}
            onChange={(event) => {
              setPlaca(event.target.value.toUpperCase())
              limparAvisos()
            }}
            placeholder="ABC1D23"
            autoComplete="off"
            maxLength={8}
            className={inputClass}
          />
        </label>
        <label className="text-sm">
          Estado (UF)
          <select
            value={uf}
            onChange={(event) => {
              setUf(event.target.value)
              limparAvisos()
            }}
            className={inputClass}
          >
            {IPVA_ESTADOS.map((estado) => (
              <option key={estado.uf} value={estado.uf}>
                {estado.uf}
                {estado.nome !== estado.uf ? ` — ${estado.nome}` : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          RENAVAM (opcional)
          <input
            value={renavam}
            onChange={(event) => {
              setRenavam(event.target.value)
              limparAvisos()
            }}
            placeholder="Só dígitos"
            autoComplete="off"
            inputMode="numeric"
            maxLength={14}
            className={inputClass}
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={salvarVeiculo}
          className="btn-primary h-11 rounded-xl px-4 text-sm font-semibold"
        >
          Salvar placa e estado
        </button>
        <p className="text-xs text-slate-500">
          Placa e RENAVAM ficam salvos nas suas configurações e não são enviados para nenhuma
          consulta automática.
        </p>
      </div>
      {placa && !placaOk ? (
        <p className="text-sm text-rose-600">
          Placa inválida: use ABC1234 (antiga) ou ABC1D23 (Mercosul).
        </p>
      ) : null}

      {uf === 'SP' ? (
        vencimentoSP && finalPlaca ? (
          <div className="space-y-1 text-sm">
            <p>
              Placa <strong>{formatarPlaca(placa)}</strong> (final {finalPlaca}): IPVA SP 2027
              vence em <strong>{formatDateISO(vencimentoSP)}</strong>.
            </p>
            <p>Pagamento integral em janeiro: <strong>3% de desconto</strong>.</p>
            <p>Pagamento integral em fevereiro: sem desconto, no mesmo dia do final da placa.</p>
            <p>
              Parcelamento sem desconto em <strong>até 5 vezes</strong> (janeiro a maio), conforme
              o valor do imposto.
            </p>
          </div>
        ) : (
          <p className="text-sm text-slate-500">
            Informe a placa para ver o vencimento do IPVA SP 2027 pelo final (11 a 22/01/2027,
            com 3% de desconto na cota única de janeiro e parcelamento em até 5x).
          </p>
        )
      ) : (
        <p className="text-sm text-slate-500">
          O calendário detalhado por final de placa aqui é o de SP; para {uf}, confira as datas
          de vencimento no site oficial do estado.
        </p>
      )}

      <p className="text-sm">
        <strong>Isenção em {isencao.uf}:</strong> {isencao.regra}
      </p>

      <div className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
        <h3 className="text-sm font-semibold">Valor exato</h3>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Não existe consulta automática gratuita pela placa: o valor exato só aparece no site
          oficial, com o seu login gov.br e/ou o RENAVAM. Abra o site, consulte e volte aqui
          para salvar o valor que apareceu lá.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {linkOficial ? (
            <a
              href={linkOficial.url}
              target="_blank"
              rel="noreferrer"
              className="btn-primary inline-flex h-11 items-center rounded-xl px-4 text-sm font-semibold"
            >
              Consultar valor exato no site oficial
            </a>
          ) : null}
          {uf === 'SP' ? (
            <a
              href={IPVA_SP_SIVEI}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-slate-500 underline"
            >
              Valor venal 2027 no Sivei (placa + gov.br)
            </a>
          ) : null}
          {linkOficial ? <span className="text-xs text-slate-500">{linkOficial.rotulo}</span> : null}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <MoneyInput
            id="central-ipva-valor-consultado"
            label="Valor que apareceu lá (R$)"
            value={valorConsultado}
            onChange={(valor) => {
              setValorConsultado(valor)
              limparAvisos()
            }}
            hint="Salve para o lembrete já nascer com o valor oficial."
          />
          {uf !== 'SP' ? (
            <label className="text-sm">
              Vencimento do lembrete
              <input
                type="date"
                value={dataLembrete}
                onChange={(event) => setDataLembrete(event.target.value)}
                className={inputClass}
              />
            </label>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={salvarValorConsultado}
            className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold dark:border-slate-700 dark:bg-slate-950"
          >
            Salvar valor consultado
          </button>
          <button
            type="button"
            disabled={!vencimentoLembrete || jaCadastrado || savingLembrete}
            onClick={() => void criarLembrete()}
            className="btn-primary h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
          >
            {savingLembrete ? 'Criando…' : 'Criar lembrete do IPVA 2027'}
          </button>
          {uf === 'SP' && !vencimentoSP ? (
            <span className="text-xs text-slate-500">Informe a placa para liberar o lembrete.</span>
          ) : null}
          {uf !== 'SP' && !dataLembrete ? (
            <span className="text-xs text-slate-500">
              Escolha o vencimento (veja no site oficial) para liberar o lembrete.
            </span>
          ) : null}
        </div>
        {jaCadastrado ? (
          <p className="text-sm text-emerald-700 dark:text-emerald-300">
            Esse lembrete já está cadastrado nos seus vencimentos.
          </p>
        ) : null}
      </div>

      <div className="space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
        <h3 className="text-sm font-semibold">Estimativa pela FIPE ou pelo valor venal</h3>
        {marcas.length === 0 ? (
          <button
            type="button"
            disabled={fipeLoading !== null}
            onClick={() => void carregarMarcas()}
            className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950"
          >
            {fipeLoading === 'marcas' ? 'Carregando marcas…' : 'Estimar pela FIPE (marca, modelo e ano)'}
          </button>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm">
              Marca (FIPE)
              <select
                value={marcaCodigo}
                onChange={(event) => void selecionarMarca(event.target.value)}
                className={inputClass}
              >
                <option value="">Selecione…</option>
                {marcas.map((marca) => (
                  <option key={marca.codigo} value={marca.codigo}>{marca.nome}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Modelo (FIPE)
              <select
                value={modeloCodigo}
                disabled={!marcaCodigo || fipeLoading === 'modelos'}
                onChange={(event) => void selecionarModelo(event.target.value)}
                className={inputClass}
              >
                <option value="">{fipeLoading === 'modelos' ? 'Carregando…' : 'Selecione…'}</option>
                {modelos.map((modelo) => (
                  <option key={modelo.codigo} value={modelo.codigo}>{modelo.nome}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Ano (FIPE)
              <select
                value={anoCodigo}
                disabled={!modeloCodigo || fipeLoading === 'anos'}
                onChange={(event) => void selecionarAno(event.target.value)}
                className={inputClass}
              >
                <option value="">{fipeLoading === 'anos' ? 'Carregando…' : 'Selecione…'}</option>
                {anos.map((ano) => (
                  <option key={ano.codigo} value={ano.codigo}>{ano.nome}</option>
                ))}
              </select>
            </label>
          </div>
        )}
        {fipeLoading === 'valor' ? <p className="text-sm text-slate-500">Buscando o valor FIPE…</p> : null}
        {fipeError ? <p role="alert" className="text-sm text-rose-600">{fipeError}</p> : null}
        {fipeVeiculo ? (
          <p className="text-sm">
            FIPE: <strong>{formatBRL(fipeVeiculo.valor)}</strong>
            {fipeVeiculo.marca || fipeVeiculo.modelo
              ? ` — ${fipeVeiculo.marca} ${fipeVeiculo.modelo}`.trimEnd()
              : ''}
            {fipeVeiculo.mesReferencia ? ` (${fipeVeiculo.mesReferencia})` : ''}
          </p>
        ) : null}
        {uf === 'SP' ? (
          <label className="block text-sm sm:max-w-xs">
            Tipo do veículo (SP 2027)
            <select value={tipoVeiculo} onChange={(e)=>setTipoVeiculo(e.target.value as TipoVeiculoIpva2027)} className={inputClass}>
              <option value="comum">Carro comum — 4%</option>
              <option value="hibrido">Híbrido flex ou a etanol — 1%</option>
            </select>
          </label>
        ) : null}
        <div className="sm:max-w-xs">
          <MoneyInput
            id="central-ipva-valor-venal"
            label="Ou informe o valor venal (R$)"
            value={valorVenalManual}
            onChange={setValorVenalManual}
            hint="Fallback manual, sem depender da FIPE."
          />
        </div>
        {estimativa ? (
          <div className="space-y-1 text-sm">
            <p>
              IPVA estimado em {estimativa.uf}: <strong>{formatBRL(estimativa.ipva)}</strong>{' '}
              (alíquota de {formatPercent(estimativa.aliquota)} sobre{' '}
              {formatBRL(estimativa.valorBase)})
            </p>
            {estimativa.janeiroComDesconto !== null ? (
              <p>
                Cota única em janeiro{vencimentoSP ? ` (até ${formatDateISO(vencimentoSP)})` : ''}{' '}
                com 3% de desconto: <strong>{formatBRL(estimativa.janeiroComDesconto)}</strong>
              </p>
            ) : null}
            {estimativa.fevereiroIntegral !== null ? (
              <p>
                Cota única em fevereiro, sem desconto:{' '}
                <strong>{formatBRL(estimativa.fevereiroIntegral)}</strong>
              </p>
            ) : null}
            {estimativa.parcela !== null && estimativa.parcelas !== null ? (
              <p>
                Parcelado sem desconto:{' '}
                <strong>
                  {estimativa.parcelas}x de {formatBRL(estimativa.parcela)}
                </strong>{' '}
                (janeiro a maio)
              </p>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-slate-500">
            Escolha o carro na FIPE ou informe o valor venal para ver a estimativa.
          </p>
        )}
        <p className="text-xs text-slate-500">
          É uma estimativa (valor FIPE/venal × alíquota de passeio da UF) — confirme no site
          oficial. O valor oficial é o da guia do IPVA.
        </p>
      </div>

      {feedback ? (
        <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{feedback}</p>
      ) : null}
      {error ? <p role="alert" className="text-sm text-rose-600">{error}</p> : null}
      {uf === 'SP' ? (
        <a
          href={IPVA_2027_FONTE}
          target="_blank"
          rel="noreferrer"
          className="text-xs text-slate-500 underline"
        >
          Calendário oficial: Decreto SP nº 70.960/2026
        </a>
      ) : null}
    </section>
  )
}
