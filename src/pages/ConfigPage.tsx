import { useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useData } from '../data/DataContext'
import { useDrive } from '../drive/DriveContext'
import { useTheme } from '../theme/ThemeContext'
import {
  applyImport,
  applyImportContasFixas,
  applyImportManutencoes,
  backupToJson,
  parseBackupJson,
} from '../lib/backup'
import { downloadJsonBackup, downloadTextFile, fullBackupToCsv } from '../lib/csv'
import { todayISO } from '../lib/format'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { CategoriasPage } from './CategoriasPage'
import type { ImportMode } from '../lib/backup'
import type { ThemePreference } from '../types'
import { aggregateRegistros } from '../lib/calculations'
import { getCombustivelValor } from '../lib/fuel'
import { exportarRelatorioPDF } from '../utils/pdfExport'
import {
  CATEGORIAS_MANUTENCAO_STAMP_KEY,
  getLocalCategoriasManutencaoStamp,
  ULTIMA_MODIFICACAO_KEY,
  ULTIMA_SINCRONIZACAO_KEY,
} from '../drive/syncStorage'
import { supabase, getAccessToken } from '../services/supabase'
import { clearUserData } from '../db/database'
import { SETTINGS_STORAGE_KEY } from '../settings/storage'
import { clearDriveFileIds } from '../drive/fileIds'
import {
  ACESSOS_FILE_NAME,
  DADOS_FILE_NAME,
  deleteDriveFile,
  findFileByName,
} from '../drive/api'

const ABAS = [
  { id: 'metas', label: 'Metas' },
  { id: 'alertas', label: 'Alertas' },
  { id: 'aparencia', label: 'Aparência' },
  { id: 'dados', label: 'Dados/Drive' },
  { id: 'categorias', label: 'Categorias' },
  { id: 'conta', label: 'Conta' },
] as const

type AbaConfig = (typeof ABAS)[number]['id']

const UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG',
  'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const

export function ConfigPage() {
  const { session, logout, ensureDriveToken } = useAuth()
  const navigate = useNavigate()
  const { settings, setTheme, updateSettings } = useTheme()
  const {
    registros,
    manutencoes,
    contasFixas,
    categoriasManutencao,
    importRegistros,
    importManutencoes,
    importContasFixas,
    importCategoriasManutencao,
  } = useData()
  const { status, message: driveMessage, lastSyncAt, syncNow, reconnect } = useDrive()
  const fileRef = useRef<HTMLInputElement>(null)
  const [importMode, setImportMode] = useState<ImportMode | null>(null)
  const [pendingPayload, setPendingPayload] = useState<ReturnType<typeof parseBackupJson> | null>(
    null,
  )
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSyncing, setIsSyncing] = useState(false)
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false)
  const [deletingAccount, setDeletingAccount] = useState(false)
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(null)
  const [searchParams, setSearchParams] = useSearchParams()
  const abaParam = searchParams.get('aba')
  const aba: AbaConfig = ABAS.some((item) => item.id === abaParam)
    ? (abaParam as AbaConfig)
    : 'metas'
  function selecionarAba(novaAba: AbaConfig) {
    setSearchParams({ aba: novaAba }, { replace: true })
  }

  async function handleDeleteAccount() {
    if (!supabase || !session?.supabaseUserId || deletingAccount) return

    setDeletingAccount(true)
    setDeleteAccountError(null)
    let serverDeleted = false
    let driveFilesRemoved = false
    try {
      if (session.googleId !== session.supabaseUserId) {
        const driveToken = await ensureDriveToken('')
        for (const name of [DADOS_FILE_NAME, ACESSOS_FILE_NAME]) {
          const file = await findFileByName(driveToken, name)
          if (file) {
            await deleteDriveFile(driveToken, file.id)
            driveFilesRemoved = true
          }
        }
      }

      const accessToken = await getAccessToken()
      const response = await fetch('/api/delete-account', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      const result: unknown = await response.json()
      if (
        !response.ok
        || typeof result !== 'object'
        || result === null
        || !('success' in result)
        || result.success !== true
      ) {
        const message =
          typeof result === 'object' && result !== null && 'error' in result && typeof result.error === 'string'
            ? result.error
            : 'Não foi possível excluir a conta.'
        throw new Error(message)
      }
      serverDeleted = true

      await clearUserData(session.googleId)
      const encodedScope = encodeURIComponent(session.googleId)
      for (const key of [
        SETTINGS_STORAGE_KEY,
        ULTIMA_MODIFICACAO_KEY,
        ULTIMA_SINCRONIZACAO_KEY,
        CATEGORIAS_MANUTENCAO_STAMP_KEY,
      ]) {
        localStorage.removeItem(`${key}.${encodedScope}`)
      }
      if (localStorage.getItem('motoristaconta.legacyDataOwner') === session.googleId) {
        localStorage.removeItem('motoristaconta.legacyDataOwner')
        localStorage.removeItem(SETTINGS_STORAGE_KEY)
        localStorage.removeItem(ULTIMA_MODIFICACAO_KEY)
        localStorage.removeItem(ULTIMA_SINCRONIZACAO_KEY)
        localStorage.removeItem(CATEGORIAS_MANUTENCAO_STAMP_KEY)
        localStorage.removeItem(`motoristaconta.legacyDataMigrated:${encodedScope}`)
      }
      clearDriveFileIds(session.googleId)
      logout()
      navigate('/login', { replace: true })
    } catch (error) {
      setDeleteAccountError(
        serverDeleted
          ? 'A conta foi excluída, mas não foi possível limpar todos os dados locais. Remova os dados deste dispositivo nas configurações do navegador.'
          : driveFilesRemoved
            ? `Os arquivos do Google Drive foram removidos, mas a conta ainda não foi excluída. ${error instanceof Error ? error.message : ''}`
            : error instanceof Error ? error.message : 'Não foi possível excluir a conta.',
      )
      if (serverDeleted) {
        window.alert(
          'A conta foi excluída, mas não foi possível limpar todos os dados locais. Remova os dados deste dispositivo nas configurações do navegador.',
        )
        logout()
        navigate('/login', { replace: true })
      }
    } finally {
      setDeletingAccount(false)
      setDeleteAccountOpen(false)
    }
  }

  function exportJson() {
    const json = backupToJson(
      registros,
      settings,
      manutencoes,
      undefined,
      undefined,
      undefined,
      contasFixas,
      categoriasManutencao,
      getLocalCategoriasManutencaoStamp(),
    )
    downloadJsonBackup(`motoristaconta-${todayISO()}.json`, json)
  }

  function exportCsv() {
    downloadTextFile(
      `motoristaconta-${todayISO()}.csv`,
      fullBackupToCsv(registros, manutencoes),
      'text/csv;charset=utf-8',
    )
  }

  function exportPdf() {
    const metrics = aggregateRegistros(registros)
    const manutencaoTotal = manutencoes.reduce((total, item) => total + item.valor, 0)
    exportarRelatorioPDF({
      titulo: 'Relatório completo',
      periodo: 'Histórico completo',
      resumo: {
        ganhos: metrics.totalGanhos,
        gastos: metrics.totalGastos,
        combustivel: registros.reduce(
          (total, registro) => total + getCombustivelValor(registro.combustivel),
          0,
        ),
        manutencao: manutencaoTotal,
        lucro: metrics.lucroLiquido - manutencaoTotal,
        km: metrics.km,
      },
      registros: registros.map((registro) => ({
        data: registro.data,
        ganhos: aggregateRegistros([registro]).totalGanhos,
        gastos: getCombustivelValor(registro.combustivel) + registro.outrosGastos,
        km: registro.kmFinal - registro.kmInicial,
      })),
      manutencoes: manutencoes.map((item) => ({
        data: item.data,
        categoria: item.categoria,
        descricao: item.descricao,
        valor: item.valor,
      })),
    })
  }

  async function onFile(file: File) {
    try {
      const text = await file.text()
      const payload = parseBackupJson(text)
      setPendingPayload(payload)
      setImportMode('merge')
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'JSON inválido.')
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Configurações</h1>
        <p className="text-sm text-slate-500">
          Preferências locais, metas, alertas de manutenção e backup em nuvem.
        </p>
      </header>

      <div
        role="tablist"
        aria-label="Seções de configurações"
        className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
      >
        {ABAS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={aba === item.id}
            onClick={() => selecionarAba(item.id)}
            className={`h-11 flex-none rounded-full px-4 text-sm font-semibold ${
              aba === item.id
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {aba === 'metas' ? (
        <>
      {/* Metas financeiras */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="font-semibold">Metas Financeiras</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            Meta R$/km
            <input
              type="number"
              min={0}
              step="0.01"
              className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 dark:border-slate-700 dark:bg-slate-950"
              value={settings.metaRsPorKm}
              onChange={(e) => {
                const n = Number(e.target.value)
                updateSettings({ metaRsPorKm: Number.isFinite(n) && n >= 0 ? n : 0 })
              }}
            />
          </label>
          <label className="text-sm">
            Meta mensal de ganhos (R$)
            <input
              type="number"
              min={0}
              step="0.01"
              className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 dark:border-slate-700 dark:bg-slate-950"
              value={settings.metaMensal}
              onChange={(e) => {
                const amount = Number(e.target.value)
                updateSettings({ metaMensal: Number.isFinite(amount) ? Math.max(0, amount) : 0 })
              }}
            />
          </label>
          <label className="text-sm">
            Reserva (%)
            <input
              type="number"
              min={0}
              max={100}
              step="1"
              className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 dark:border-slate-700 dark:bg-slate-950"
              value={settings.reservaPercent}
              onChange={(e) => {
                const n = Number(e.target.value)
                updateSettings({
                  reservaPercent: Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0,
                })
              }}
            />
          </label>
          <label className="text-sm">
            Meta diária de ganhos (R$)
            <input
              type="number"
              min={0}
              step="10"
              className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 dark:border-slate-700 dark:bg-slate-950"
              value={settings.metaDiaria ?? 0}
              onChange={(e) => {
                const amount = Number(e.target.value)
                updateSettings({ metaDiaria: Number.isFinite(amount) ? Math.max(0, amount) : 0 })
              }}
            />
          </label>
          <label className="text-sm">
            Placa do veículo
            <input
              type="text"
              maxLength={8}
              autoComplete="off"
              placeholder="ABC1D23"
              className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 uppercase dark:border-slate-700 dark:bg-slate-950"
              value={settings.placaVeiculo ?? ''}
              onChange={(e) =>
                updateSettings({
                  placaVeiculo: e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase(),
                })
              }
            />
          </label>
          <label className="text-sm">
            Estado do veículo (UF)
            <select
              className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 dark:border-slate-700 dark:bg-slate-950"
              value={settings.ufVeiculo ?? ''}
              onChange={(e) => updateSettings({ ufVeiculo: e.target.value })}
            >
              <option value="">Selecione</option>
              {UFS.map((sigla) => (
                <option key={sigla} value={sigla}>
                  {sigla}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Padrão de reserva: 15% dos ganhos brutos. A dica do dashboard compara esse valor acumulado
          com o lucro líquido do período. A placa e o estado alimentam os lembretes de IPVA; a meta
          diária aparece no Início.
        </p>
      </section>

        </>
      ) : null}

      {aba === 'alertas' ? (
        <>
      {/* Notificações de vencimentos */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="font-semibold">Notificações de vencimentos</h2>
        <label className="mt-3 flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={settings.notificacoesVencimento}
            onChange={(event) => updateSettings({ notificacoesVencimento: event.target.checked })}
            className="mt-0.5 h-4 w-4 accent-emerald-600"
          />
          <span>
            Avisar neste navegador quando uma conta ou manutenção vencer hoje ou estiver atrasada.
            A permissão do navegador é solicitada ao abrir Lembretes.
          </span>
        </label>
      </section>

      {/* Alertas de Manutenção */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="font-semibold">Alertas de Manutenção Preventiva</h2>
        <p className="mt-1 text-xs text-slate-500">
          Configure com quanta antecedência o aplicativo deve avisar sobre manutenções próximas de
          vencer.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            Antecedência por dias
            <input
              type="number"
              min={1}
              max={180}
              step={1}
              className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 dark:border-slate-700 dark:bg-slate-950"
              value={settings.alertaManutencaoDias}
              onChange={(e) =>
                updateSettings({ alertaManutencaoDias: Math.max(1, Number(e.target.value)) })
              }
            />
            <span className="text-[11px] text-slate-400">Padrão: 30 dias de antecedência</span>
          </label>

          <label className="text-sm">
            Antecedência por quilometragem (KM)
            <input
              type="number"
              min={50}
              step={50}
              className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 dark:border-slate-700 dark:bg-slate-950"
              value={settings.alertaManutencaoKm}
              onChange={(e) =>
                updateSettings({ alertaManutencaoKm: Math.max(50, Number(e.target.value)) })
              }
            />
            <span className="text-[11px] text-slate-400">Padrão: 500 km de antecedência</span>
          </label>
        </div>
      </section>

        </>
      ) : null}

      {aba === 'aparencia' ? (
      /* Aparência */
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="font-semibold">Aparência</h2>
        <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Tema">
          {(
            [
              ['light', 'Claro'],
              ['dark', 'Escuro'],
              ['system', 'Sistema'],
            ] as [ThemePreference, string][]
          ).map(([value, label]) => (
            <label
              key={value}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-sm font-medium ${
                settings.theme === value
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800'
              }`}
            >
              <input
                type="radio"
                className="sr-only"
                name="theme"
                checked={settings.theme === value}
                onChange={() => setTheme(value)}
              />
              {label}
            </label>
          ))}
        </div>
      </section>

      ) : null}

      {aba === 'dados' ? (
        <>
      {/* Backup e exportação */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="font-semibold">Backup e exportação</h2>
        <p className="mt-1 text-xs text-slate-500">
          Os arquivos exportados contêm todos os lançamentos diários, histórico de manutenções e
          configurações.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportJson}
            className="h-11 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white dark:bg-white dark:text-slate-900"
          >
            Exportar JSON
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold dark:border-slate-700"
          >
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={exportPdf}
            className="h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold dark:border-slate-700"
          >
            Exportar PDF
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold dark:border-slate-700"
          >
            Importar JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void onFile(file)
              e.target.value = ''
            }}
          />
        </div>
        {message ? <p className="mt-2 text-sm text-emerald-600">{message}</p> : null}
        {error ? <p className="mt-2 text-sm text-rose-600">{error}</p> : null}
      </section>

      {/* Google Drive */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="font-semibold">Google Drive (automático)</h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          O aplicativo compara a data de modificação entre este aparelho e o Google Drive,
          garantindo que <strong>sempre a versão mais recente prevaleça</strong>. Se houver
          alterações simultâneas, uma <strong>mesclagem inteligente</strong> é realizada registro a
          registro, salvando em ambos os lados.
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-500">
          {(status === 'syncing' || status === 'connecting' || isSyncing) ? (
            <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
          ) : null}
          Status:{' '}
          {status === 'ok'
            ? 'sincronizado'
            : status === 'syncing' || status === 'connecting'
              ? 'sincronizando…'
              : status === 'error'
                ? 'falhou'
                : status === 'reconnect'
                  ? 'desconectado'
                  : status === 'dev'
                  ? 'modo de teste (sem Drive)'
                  : 'aguardando'}
          {lastSyncAt
            ? ` · ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(lastSyncAt))}`
            : ''}
        </p>
        {driveMessage ? (
          <p
            className={`mt-2 text-sm font-medium ${
              status === 'error'
                ? 'text-rose-600 dark:text-rose-400'
                : status === 'reconnect' || driveMessage.includes('Mesclagem')
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {status === 'error'
              ? '🔴 '
              : status === 'reconnect' || driveMessage.includes('Mesclagem')
                ? '⚠️ '
                : '✅ '}
            {driveMessage}
          </p>
        ) : null}
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={isSyncing}
            onClick={() => {
              setIsSyncing(true)
              void syncNow(true)
                .catch((err: unknown) =>
                  setError(err instanceof Error ? err.message : 'Falha ao sincronizar.'),
                )
                .finally(() => setIsSyncing(false))
            }}
            className="flex h-11 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
          >
            {isSyncing ? (
              <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
            ) : null}
            {isSyncing ? 'Sincronizando…' : 'Sincronizar agora'}
          </button>
          <button
            type="button"
            onClick={() => {
              void reconnect().catch((err: unknown) =>
                setError(err instanceof Error ? err.message : 'Falha ao reconectar.'),
              )
            }}
            className="h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold dark:border-slate-700"
          >
            Reconectar Drive
          </button>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Escopo usado: drive.file — o app só vê arquivos que ele mesmo criou, não a sua pasta
          inteira. Exportar JSON/CSV continua disponível como cópia extra neste aparelho.
        </p>
      </section>

        </>
      ) : null}

      {aba === 'categorias' ? <CategoriasPage /> : null}

      {aba === 'conta' ? (
        <>
      {/* Conta */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="font-semibold">Conta</h2>
        <dl className="mt-3 space-y-1 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">Nome</dt>
            <dd>{session?.name}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">E-mail</dt>
            <dd className="truncate">{session?.email}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">ID Google</dt>
            <dd className="truncate">{session?.googleId}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">Último acesso</dt>
            <dd>
              {session?.lastAccessAt
                ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
                    new Date(session.lastAccessAt),
                  )
                : '—'}
            </dd>
          </div>
        </dl>
        <button
          type="button"
          onClick={logout}
          className="mt-4 h-11 w-full rounded-xl border border-slate-200 text-sm font-semibold dark:border-slate-700"
        >
          Sair
        </button>
      </section>

      {/* Exclusão da conta */}
      <section className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 dark:border-rose-900 dark:bg-rose-950/20">
        <h2 className="font-semibold text-rose-700 dark:text-rose-300">Zona de perigo</h2>
        <p className="mt-2 text-sm text-rose-700 dark:text-rose-200">
          Excluir a conta remove permanentemente o perfil, os dados sincronizados com o app, os
          registros deste dispositivo e, se houver uma conta Google vinculada, os arquivos do
          MotoristaConta no Drive.
        </p>
        {supabase && session?.supabaseUserId ? (
          <button
            type="button"
            disabled={deletingAccount}
            onClick={() => {
              setDeleteAccountError(null)
              setDeleteAccountOpen(true)
            }}
            className="mt-3 h-11 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
          >
            {deletingAccount ? 'Excluindo conta...' : 'Excluir minha conta e dados'}
          </button>
        ) : (
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
            A exclusão da conta requer uma sessão Supabase ativa.
          </p>
        )}
        {deleteAccountError ? (
          <p role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-300">
            {deleteAccountError}
          </p>
        ) : null}
      </section>

        </>
      ) : null}

      <ConfirmDialog
        open={deleteAccountOpen}
        title="Excluir conta permanentemente?"
        confirmLabel={deletingAccount ? 'Excluindo...' : 'Excluir tudo'}
        danger
        confirmDisabled={deletingAccount}
        onCancel={() => {
          if (!deletingAccount) setDeleteAccountOpen(false)
        }}
        onConfirm={() => void handleDeleteAccount()}
      >
        Esta ação não pode ser desfeita. O perfil e os registros serão apagados do sistema e deste
        dispositivo. Se houver uma conta Google vinculada, os arquivos do MotoristaConta no Drive
        também serão removidos.
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(importMode && pendingPayload)}
        title="Como importar o JSON?"
        confirmLabel={importMode === 'replace' ? 'Substituir tudo' : 'Mesclar'}
        danger={importMode === 'replace'}
        onCancel={() => {
          setImportMode(null)
          setPendingPayload(null)
        }}
        onConfirm={async () => {
          if (!pendingPayload || !importMode) return
          const nextRegistros = applyImport(registros, pendingPayload.registros, importMode)
          await importRegistros(nextRegistros, 'replace')

          if (pendingPayload.manutencoes) {
            const nextManutencoes = applyImportManutencoes(
              manutencoes,
              pendingPayload.manutencoes,
              importMode,
            )
            await importManutencoes(nextManutencoes, 'replace')
          }

          if (pendingPayload.contasFixas) {
            const nextContasFixas = applyImportContasFixas(
              contasFixas,
              pendingPayload.contasFixas,
              importMode,
            )
            await importContasFixas(nextContasFixas, 'replace')
          }

          if (pendingPayload.categoriasManutencao) {
            await importCategoriasManutencao(
              pendingPayload.categoriasManutencao,
              importMode,
              pendingPayload.categoriasManutencaoAtualizadoEm,
            )
          }

          if (pendingPayload.settings) {
            updateSettings(pendingPayload.settings)
          }

          setMessage(
            importMode === 'replace'
              ? 'Dados substituídos pelo arquivo importado.'
              : 'Dados mesclados com sucesso. Registros mais recentes prevalecem.',
          )
          setImportMode(null)
          setPendingPayload(null)
        }}
      >
        <p>
          Encontramos {pendingPayload?.registros.length ?? 0} lançamento(s),{' '}
          {pendingPayload?.manutencoes?.length ?? 0} registro(s) de manutenção,{' '}
          {pendingPayload?.contasFixas?.length ?? 0} vencimento(s) e{' '}
          {pendingPayload?.categoriasManutencao?.length ?? 0} categoria(s) personalizada(s) no arquivo. Escolha
          mesclar (mantém os seus e atualiza registros coincidentes se o arquivo for mais novo) ou
          substituir (apaga os dados atuais).
        </p>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            className={`rounded-lg px-3 py-1 text-sm ${
              importMode === 'merge'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800'
            }`}
            onClick={() => setImportMode('merge')}
          >
            Mesclar
          </button>
          <button
            type="button"
            className={`rounded-lg px-3 py-1 text-sm ${
              importMode === 'replace'
                ? 'bg-rose-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800'
            }`}
            onClick={() => setImportMode('replace')}
          >
            Substituir
          </button>
        </div>
      </ConfirmDialog>
    </div>
  )
}
