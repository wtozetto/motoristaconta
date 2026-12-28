import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useData } from '../data/DataContext'
import { useTheme } from '../theme/ThemeContext'
import { supabase } from '../services/supabase'
import type { TimeEntry } from '../types'
import { formatBRL, formatNumber2, formatPercent, todayISO } from '../lib/format'
import {
  IPVA_ESTADOS, compararPasse, consumoReal, ipvaDoEstado, mapaMelhoresDias, melhorCombustivel,
  custoCompletoPorKm, metaDoDia, resumoImposto, simularCenario, type Cenario, type CustoKmInput, type PasseInput,
} from '../lib/ferramentas'
import { ValeCorrida } from '../components/ValeCorrida'

const card = 'rounded-2xl border border-amber-200 bg-white p-4 shadow-sm dark:border-amber-900/40 dark:bg-slate-900'
const input = 'mt-1 h-10 w-full rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-950'
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

function Num({ label, value, onChange, step = '1' }: { label: string; value: number; onChange: (n: number) => void; step?: string }) {
  return (
    <label className="text-sm">{label}
      <input type="number" min="0" step={step} value={value} className={input}
        onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))} />
    </label>
  )
}

export function FerramentasPage() {
  const { registros } = useData()
  const { session } = useAuth()
  const { settings, updateSettings } = useTheme()
  const hoje = todayISO()
  const [uf, setUf] = useState(() => localStorage.getItem('mc-uf') ?? 'SP')
  const [viagensPi, setViagensPi] = useState(0)
  const [ano, setAno] = useState(2027)
  const [diasMes, setDiasMes] = useState(26)
  const [precoEtanol, setPrecoEtanol] = useState(4.23)
  const [precoGasolina, setPrecoGasolina] = useState(6.37)
  const [entries, setEntries] = useState<TimeEntry[]>([])
  const [passes, setPasses] = useState<PasseInput[]>([
    { nome: 'Passe Uber', preco: 0, duracaoDias: 7, ganhosPeriodo: 0, taxaAtualPercent: 0, ganhoMedioCorrida: 0, ganhoPorHora: 0 },
    { nome: 'Pacote Taxa Zero 99', preco: 0, duracaoDias: 7, ganhosPeriodo: 0, taxaAtualPercent: 0, ganhoMedioCorrida: 0, ganhoPorHora: 0 },
  ])
  const [cenarios, setCenarios] = useState<Cenario[]>([
    { nome: 'Próprio combustão', custoFixoSemanal: 350, kmSemana: 1200, horasSemana: 50, consumoPorKm: 0.09, precoEnergia: 6.37, manutencaoPorKm: 0.15, ganhoBrutoSemanal: 3000 },
    { nome: 'Alugado elétrico', custoFixoSemanal: 1300, kmSemana: 1200, horasSemana: 50, consumoPorKm: 0.15, precoEnergia: 1.0, manutencaoPorKm: 0.02, ganhoBrutoSemanal: 3000 },
  ])

  const [custoKm, setCustoKm] = useState<CustoKmInput>(() => {
    try { return { precoLitro: 6.37, kmPorLitro: 12, manutencaoMensal: 300, pneusJogo: 2000, pneusVidaKm: 40000, seguroMensal: 250, valorCarro: 60000, depreciacaoAnualPercent: 10, kmMes: 5000, ...JSON.parse(localStorage.getItem('mc-custo-km') ?? '{}') } }
    catch { return { precoLitro: 6.37, kmPorLitro: 12, manutencaoMensal: 300, pneusJogo: 2000, pneusVidaKm: 40000, seguroMensal: 250, valorCarro: 60000, depreciacaoAnualPercent: 10, kmMes: 5000 } }
  })
  useEffect(() => { localStorage.setItem('mc-uf', uf) }, [uf])
  useEffect(() => { localStorage.setItem('mc-custo-km', JSON.stringify(custoKm)) }, [custoKm])
  useEffect(() => {
    if (!supabase || !session?.supabaseUserId) return
    let active = true
    void supabase.from('time_entries')
      .select('id, user_id, platform, minutes_online, date, notes, created_at')
      .eq('user_id', session.supabaseUserId).order('date', { ascending: false }).limit(500)
      .then(({ data }) => { if (active) setEntries((data ?? []) as TimeEntry[]) })
    return () => { active = false }
  }, [session?.supabaseUserId])

  const ipva = ipvaDoEstado(uf)
  const imposto = useMemo(() => resumoImposto(registros, ano), [registros, ano])
  const meta = useMemo(
    () => metaDoDia(registros, hoje, settings.gastosFixosMensais, diasMes, settings.reservaPercent),
    [registros, hoje, settings.gastosFixosMensais, diasMes, settings.reservaPercent],
  )
  const consumo = useMemo(() => consumoReal(registros), [registros])
  const mapa = useMemo(() => mapaMelhoresDias(registros, entries), [registros, entries])
  const melhor = melhorCombustivel(precoEtanol, precoGasolina, consumo.limiteEtanol)

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header>
        <h1 className="text-2xl font-bold">Ferramentas do motorista</h1>
        <p className="text-sm text-slate-500">Vale a corrida, IPVA, imposto, meta do dia, simulador, consumo real, melhores dias, comparador de passes e custo completo por km — usando seus lançamentos.</p>
      </header>

      <section id="vale-corrida" className={card}>
        <h2 className="text-lg font-bold">🚦 Vale a corrida?</h2>
        <ValeCorrida custoKm={custoKm} />
      </section>

      <section className={card}>
        <h2 className="font-bold">1. IPVA 2027 — seu estado isenta?</h2>
        <p className="mt-1 text-sm text-slate-500">Não existe isenção nacional: IPVA é estadual. Situação verificada em dez/2026 — confirme na Sefaz do seu estado antes de deixar de pagar.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm">Estado do veículo
            <select value={uf} onChange={(e) => setUf(e.target.value)} className={input}>
              {IPVA_ESTADOS.map((e) => <option key={e.uf} value={e.uf}>{e.uf}{e.nome !== e.uf ? ` — ${e.nome}` : ''}</option>)}
            </select>
          </label>
          {uf === 'PI' && <Num label="Viagens iniciadas no PI nos últimos 10 meses" value={viagensPi} onChange={setViagensPi} />}
        </div>
        <p className="mt-3 text-sm"><strong>{ipva.uf}:</strong> {ipva.regra}</p>
        {uf === 'PI' && <p className="mt-1 text-sm">{viagensPi >= 2200 ? '✅ Você atinge o mínimo de 2.200 viagens.' : `Faltam ${2200 - viagensPi} viagens para o mínimo de 2.200.`}</p>}
        <Link
          to="/lembretes#central-ipva"
          className="btn-primary mt-4 inline-flex h-11 items-center rounded-xl px-4 text-sm font-semibold"
        >
          Abrir Central do IPVA: placa, vencimento e estimativa
        </Link>
      </section>

      <section className={card}>
        <h2 className="font-bold">2. Imposto 2027 — MEI × nanoempreendedor × autônomo</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="text-sm">Ano
            <select value={ano} onChange={(e) => setAno(Number(e.target.value))} className={input}>
              <option value={2026}>2026</option><option value={2027}>2027</option><option value={2028}>2028</option>
            </select>
          </label>
          <p className="text-sm">Faturamento lançado<br /><strong>{formatBRL(imposto.faturamento)}</strong></p>
          <p className="text-sm">Teto MEI {ano}<br /><strong>{formatBRL(imposto.tetoMei)}</strong> ({formatPercent(imposto.percentualTeto)} usado)</p>
        </div>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div className={`h-full ${imposto.alerta === 'ok' ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: `${Math.min(100, imposto.percentualTeto * 100)}%` }} />
        </div>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
          <li>Restam {formatBRL(imposto.restanteTeto)} até o teto; projeção do ano: {formatBRL(imposto.projecaoAnual)}{imposto.alerta === 'estouro' ? ' — ⚠️ acima do teto, fale com um contador.' : '.'}</li>
          <li>Nanoempreendedor (sem CNPJ, fora de IBS/CBS): só 25% do bruto conta — {formatBRL(imposto.receitaNano)} de {formatBRL(imposto.tetoNanoMotorista)}: {imposto.cabeNano ? 'você cabe hoje.' : 'acima do limite.'} Quem é MEI não é nanoempreendedor.</li>
          <li>MEI: DAS vence dia 20 todo mês (a guia de janeiro/2027 vence em 22/02/2027); declaração anual (DASN-SIMEI) até 31/05. DAS 2027: salário mínimo de R$ 1.743,00 (Decreto nº 13.219/2026), INSS de R$ 87,15; serviços somam R$ 92,15 (INSS + ISS de R$ 5,00). ⚠️ Ainda falta confirmar no PGMEI se o R$ 1,00 de CBS/IBS entra já em janeiro/fevereiro (total R$ 93,15) ou só a partir de março — confira o valor da guia antes de pagar.</li>
          <li>Autônomo: reserva de IR sugerida de {formatBRL(imposto.reservaIrMensalSugerida)}/mês (estimativa simplificada).</li>
        </ul>
        <p className="mt-2 text-xs text-slate-500">Estimativas para planejamento — não substituem um contador. Teto 2027 (LC 238/2026) depende de confirmação no orçamento federal.</p>
      </section>

      <section className={card}>
        <h2 className="font-bold">3. Meta do dia — ponto de equilíbrio</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Num label="Custos fixos do mês (R$)" value={settings.gastosFixosMensais} onChange={(n) => updateSettings({ gastosFixosMensais: n })} />
          <Num label="Dias trabalhados no mês" value={diasMes} onChange={setDiasMes} />
          <Num label="Reserva de cada ganho (%)" value={settings.reservaPercent} onChange={(n) => updateSettings({ reservaPercent: Math.min(100, n) })} />
        </div>
        <p className="mt-3 text-sm">
          Custo fixo/dia {formatBRL(meta.custoFixoDia)} · gastos variáveis ≈ {formatPercent(meta.percentualVariavel)} do ganho (seus últimos lançamentos).<br />
          <strong>Precisa faturar {formatBRL(meta.pontoEquilibrio)} hoje para empatar.</strong>{' '}
          Já lançou {formatBRL(meta.ganhoHoje)} — {meta.faltaHoje > 0 ? `faltam ${formatBRL(meta.faltaHoje)}.` : 'meta batida! 🎉'}
        </p>
        <p className="mt-2 text-sm">Reserva de hoje ({settings.reservaPercent}%): {meta.reservas.map((r) => `${r.nome} ${formatBRL(r.valor)}`).join(' · ')}</p>
      </section>

      <section className={card}>
        <h2 className="font-bold">4. Simulador — alugar × próprio, elétrico × combustão</h2>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          {cenarios.map((c, i) => {
            const r = simularCenario(c)
            const set = (patch: Partial<Cenario>) => setCenarios(cenarios.map((x, j) => (j === i ? { ...x, ...patch } : x)))
            return (
              <div key={i} className="space-y-2 rounded-xl border p-3 dark:border-slate-700">
                <input value={c.nome} onChange={(e) => set({ nome: e.target.value })} className={input} aria-label="Nome do cenário" />
                <div className="grid grid-cols-2 gap-2">
                  <Num label="Fixo/semana (aluguel, parcela, seguro)" value={c.custoFixoSemanal} onChange={(n) => set({ custoFixoSemanal: n })} />
                  <Num label="Ganho bruto/semana" value={c.ganhoBrutoSemanal} onChange={(n) => set({ ganhoBrutoSemanal: n })} />
                  <Num label="Km/semana" value={c.kmSemana} onChange={(n) => set({ kmSemana: n })} />
                  <Num label="Horas/semana" value={c.horasSemana} onChange={(n) => set({ horasSemana: n })} />
                  <Num label="Consumo (L ou kWh por km)" value={c.consumoPorKm} step="0.01" onChange={(n) => set({ consumoPorKm: n })} />
                  <Num label="Preço do litro/kWh (R$)" value={c.precoEnergia} step="0.01" onChange={(n) => set({ precoEnergia: n })} />
                  <Num label="Manutenção por km (R$)" value={c.manutencaoPorKm} step="0.01" onChange={(n) => set({ manutencaoPorKm: n })} />
                </div>
                <p className="text-sm">Custo/semana {formatBRL(r.custoSemanal)} · <strong>Lucro {formatBRL(r.lucroSemanal)}/semana</strong>
                  {r.lucroPorHora !== null && <> · {formatBRL(r.lucroPorHora)}/h</>}
                  {r.lucroPorKm !== null && <> · {formatBRL(r.lucroPorKm)}/km</>}</p>
              </div>
            )
          })}
        </div>
        <p className="mt-2 text-xs text-slate-500">GNV/híbrido: use consumo em m³/km ou L/km e o preço correspondente. Elétrico: kWh/km e preço da recarga (casa × rua muda tudo).</p>
      </section>

      <section className={card}>
        <h2 className="font-bold">5. Consumo real + etanol ou gasolina do seu carro</h2>
        <p className="mt-2 text-sm">
          Seu carro: etanol {consumo.kmPorLitroEtanol ? `${formatNumber2(consumo.kmPorLitroEtanol)} km/L` : 'sem dados'} ·
          gasolina {consumo.kmPorLitroGasolina ? `${formatNumber2(consumo.kmPorLitroGasolina)} km/L` : 'sem dados'} ·
          limite personalizado {formatPercent(consumo.limiteEtanol)} (regra genérica: 70%).
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Num label="Preço do etanol (R$/L)" value={precoEtanol} step="0.01" onChange={setPrecoEtanol} />
          <Num label="Preço da gasolina (R$/L)" value={precoGasolina} step="0.01" onChange={setPrecoGasolina} />
        </div>
        <p className="mt-3 text-sm"><strong>Hoje compensa: {melhor === 'etanol' ? 'etanol ⛽' : 'gasolina ⛽'}</strong> (preços iniciais ANP-SP dez/2026, edite com o preço do seu posto).</p>
        {consumo.abastecimentos.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm text-slate-600 dark:text-slate-300">
            {consumo.abastecimentos.map((a, i) => (
              <li key={i}>{a.data} · {a.tipo} · {formatBRL(a.valor)}{a.litros ? ` · ${formatNumber2(a.litros)} L` : ''} · odômetro {a.odometro.toLocaleString('pt-BR')} km</li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-slate-500">Lance litros e tipo em Lançamentos para o km/L ficar preciso. Em 2027, imposto novo pode encarecer o litro — acompanhe o preço no posto.</p>
      </section>

      <section className={card}>
        <h2 className="font-bold">6. Mapa de melhores dias (lucro/hora)</h2>
        {mapa.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Registre o tempo online no Dashboard e lance os ganhos do dia para ver em quais dias e apps seu lucro por hora é maior.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-slate-500"><th className="py-1 pr-3">Dia</th><th className="py-1 pr-3">App</th><th className="py-1 pr-3">Horas</th><th className="py-1">Lucro/hora</th></tr></thead>
              <tbody>
                {mapa.map((c, i) => (
                  <tr key={i} className="border-t dark:border-slate-800">
                    <td className="py-1 pr-3">{DIAS[c.diaSemana]}</td><td className="py-1 pr-3">{c.platform}</td>
                    <td className="py-1 pr-3">{formatNumber2(c.minutos / 60)}h</td>
                    <td className="py-1 font-semibold">{c.lucroPorHora !== null ? formatBRL(c.lucroPorHora) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 text-xs text-slate-500">O tempo online é registrado por dia (sem hora de início), então o mapa é por dia da semana × app, com gastos do dia rateados pelos ganhos.</p>
      </section>
      <section className={card}>
        <h2 className="font-bold">7. Comparador de passes — Passe Uber × Pacote Taxa Zero 99</h2>
        <p className="mt-1 text-sm text-slate-500">
          Digite os valores que aparecem para você no app: a conta usa só o que você digitar, sem preço presumido.
          A conta supõe taxa zerada durante o pacote: economia no período = ganhos brutos (antes da taxa) × taxa atual.
          O equilíbrio mostra quantas corridas e horas até a economia de taxa pagar o pacote.
        </p>
        <p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          ⚠️ Os preços dos pacotes variam por praça/cidade e por motorista — confira o valor no seu app antes de decidir.
          O Passe Uber e o Pacote Taxa Zero estão sob disputa judicial, embora em vigor: as regras podem mudar por decisão da Justiça.
        </p>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          {passes.map((passe, i) => {
            const r = compararPasse(passe)
            const set = (patch: Partial<PasseInput>) => setPasses(passes.map((x, j) => (j === i ? { ...x, ...patch } : x)))
            return (
              <div key={passe.nome} className="space-y-2 rounded-xl border p-3 dark:border-slate-700">
                <h3 className="font-semibold">{passe.nome}</h3>
                <div className="grid grid-cols-2 gap-2">
                  <Num label="Preço do pacote (R$)" value={passe.preco} step="0.01" onChange={(n) => set({ preco: n })} />
                  <Num label="Duração do pacote (dias)" value={passe.duracaoDias} onChange={(n) => set({ duracaoDias: n })} />
                  <Num label="Ganhos brutos no período, antes da taxa (R$)" value={passe.ganhosPeriodo} step="0.01" onChange={(n) => set({ ganhosPeriodo: n })} />
                  <Num label="Taxa atual sem o pacote (%)" value={passe.taxaAtualPercent} step="0.1" onChange={(n) => set({ taxaAtualPercent: Math.min(100, n) })} />
                  <Num label="Ganho bruto médio por corrida (R$)" value={passe.ganhoMedioCorrida} step="0.01" onChange={(n) => set({ ganhoMedioCorrida: n })} />
                  <Num label="Ganho bruto médio por hora online (R$)" value={passe.ganhoPorHora} step="0.01" onChange={(n) => set({ ganhoPorHora: n })} />
                </div>
                {r.compensa === null && r.corridasEquilibrio === null ? (
                  <p className="text-sm text-slate-500">Preencha preço, ganhos e taxa para ver se compensa.</p>
                ) : (
                  <ul className="list-disc space-y-1 pl-5 text-sm">
                    {r.corridasEquilibrio !== null && (
                      <li>Equilíbrio: <strong>{r.corridasEquilibrio} corridas</strong> (economia de {formatBRL(r.economiaPorCorrida)}/corrida)</li>
                    )}
                    {r.horasEquilibrio !== null && (
                      <li>Equilíbrio: <strong>{formatNumber2(r.horasEquilibrio)} horas online</strong> (economia de {formatBRL(r.economiaPorHora)}/hora)</li>
                    )}
                    {r.ganhoBrutoNecessario !== null && (
                      <li>Precisa faturar {formatBRL(r.ganhoBrutoNecessario)} brutos no período para empatar.</li>
                    )}
                    {r.compensa !== null && (
                      <li>
                        Com {formatBRL(passe.ganhosPeriodo)} brutos em {passe.duracaoDias} dia(s): economia de taxa de {formatBRL(r.economiaPeriodo)},
                        saldo de <strong>{formatBRL(r.saldoPeriodo)}</strong>
                        {r.saldoPorDia !== null && <> ({formatBRL(r.saldoPorDia)}/dia)</>} —{' '}
                        <strong>{r.compensa ? 'compensa ✅' : 'não compensa ❌'}</strong>
                      </li>
                    )}
                  </ul>
                )}
              </div>
            )
          })}
        </div>
        {(() => {
          const [a, b] = passes.map(compararPasse)
          if (a.compensa === null || b.compensa === null || a.saldoPorDia === null || b.saldoPorDia === null) return null
          const melhorPasse = a.saldoPorDia >= b.saldoPorDia ? a : b
          return (
            <p className="mt-3 text-sm">
              Comparando os dois com os valores digitados, o melhor saldo por dia é o <strong>{melhorPasse.nome}</strong> ({formatBRL(melhorPasse.saldoPorDia ?? 0)}/dia).
            </p>
          )
        })()}
        <p className="mt-2 text-xs text-slate-500">
          Exemplo de conta: pacote de R$ 100, taxa atual de 25% e ganho médio de R$ 20/corrida → economia de R$ 5/corrida → equilíbrio em 20 corridas.
          Se o seu pacote reduzir a taxa sem zerar, a economia real será menor que a calculada aqui.
        </p>
      </section>

      <section className={card}>
        <h2 className="font-bold">8. Custo completo por km</h2>
        <p className="mt-1 text-sm text-slate-500">Quanto cada quilômetro custa de verdade, somando combustível, manutenção, pneus, seguro e depreciação. Edite com seus números — recalcula na hora e fica salvo neste aparelho. Compare com seu ganho por km e com o lucro líquido por hora do Dashboard.</p>
        {(() => {
          const r = custoCompletoPorKm(custoKm)
          const set = (patch: Partial<CustoKmInput>) => setCustoKm({ ...custoKm, ...patch })
          const linhas: [string, number][] = [
            ['Combustível', r.combustivelPorKm], ['Manutenção', r.manutencaoPorKm],
            ['Pneus', r.pneusPorKm], ['Seguro/proteção', r.seguroPorKm], ['Depreciação', r.depreciacaoPorKm],
          ]
          return (<>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <Num label="Preço do litro (R$)" value={custoKm.precoLitro} step="0.01" onChange={(n) => set({ precoLitro: n })} />
              <Num label="Consumo do carro (km/L)" value={custoKm.kmPorLitro} step="0.1" onChange={(n) => set({ kmPorLitro: n })} />
              <Num label="Km rodados no mês" value={custoKm.kmMes} onChange={(n) => set({ kmMes: n })} />
              <Num label="Manutenção por mês (R$)" value={custoKm.manutencaoMensal} step="0.01" onChange={(n) => set({ manutencaoMensal: n })} />
              <Num label="Jogo de pneus (R$)" value={custoKm.pneusJogo} step="0.01" onChange={(n) => set({ pneusJogo: n })} />
              <Num label="Vida do jogo de pneus (km)" value={custoKm.pneusVidaKm} onChange={(n) => set({ pneusVidaKm: n })} />
              <Num label="Seguro/proteção por mês (R$)" value={custoKm.seguroMensal} step="0.01" onChange={(n) => set({ seguroMensal: n })} />
              <Num label="Valor atual do carro (R$)" value={custoKm.valorCarro} step="0.01" onChange={(n) => set({ valorCarro: n })} />
              <Num label="Depreciação ao ano (%)" value={custoKm.depreciacaoAnualPercent} step="0.1" onChange={(n) => set({ depreciacaoAnualPercent: Math.min(100, n) })} />
            </div>
            <ul className="mt-3 space-y-1 text-sm">
              {linhas.map(([nome, v]) => <li key={nome} className="flex justify-between border-b border-dashed pb-1 dark:border-slate-800"><span>{nome}</span><strong>{formatBRL(v)}/km</strong></li>)}
            </ul>
            <p className="mt-3 text-base">Custo completo: <strong>{formatBRL(r.totalPorKm)}/km</strong> · ≈ {formatBRL(r.totalMes)}/mês rodando {custoKm.kmMes.toLocaleString('pt-BR')} km.</p>
            <p className="mt-1 text-sm text-slate-500">Corrida que paga menos que {formatBRL(r.totalPorKm)}/km (contando ida até o passageiro) sai no prejuízo. Valores iniciais são exemplos editáveis, não preços oficiais.</p>
          </>)
        })()}
      </section>

    </div>
  )
}
