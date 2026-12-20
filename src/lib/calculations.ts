import type {
  DerivedMetrics,
  Ganhos,
  PlatformFilter,
  PlatformKey,
  Registro,
} from '../types'
import { getCombustivelValor } from './fuel'

function perKm(value: number, km: number): number {
  if (km === 0) return 0
  return value / km
}

export function ganhosFiltrados(ganhos: Ganhos, filter: PlatformFilter): number {
  if (filter === 'todas') {
    return ganhos.uber + ganhos.noventaenove + ganhos.indrive
  }
  return ganhos[filter]
}

export function totalGanhosPlataformas(ganhos: Ganhos): number {
  return ganhos.uber + ganhos.noventaenove + ganhos.indrive
}

export function deriveRegistro(
  registro: Registro,
  filter: PlatformFilter = 'todas',
): DerivedMetrics {
  const km = registro.kmFinal - registro.kmInicial
  const totalGanhos = ganhosFiltrados(registro.ganhos, filter)
  const totalGastos = getCombustivelValor(registro.combustivel) + (registro.outrosGastos ?? 0)
  const lucroLiquido = totalGanhos - totalGastos
  const fullGanhos = totalGanhosPlataformas(registro.ganhos)
  const shares: Ganhos = {
    uber: fullGanhos === 0 ? 0 : registro.ganhos.uber / fullGanhos,
    noventaenove: fullGanhos === 0 ? 0 : registro.ganhos.noventaenove / fullGanhos,
    indrive: fullGanhos === 0 ? 0 : registro.ganhos.indrive / fullGanhos,
  }
  return {
    km,
    totalGanhos,
    totalGastos,
    lucroLiquido,
    mediaGanhoPorKm: perKm(totalGanhos, km),
    custoPorKm: perKm(totalGastos, km),
    lucroPorKm: perKm(lucroLiquido, km),
    shares,
  }
}

export function emptyGanhos(): Ganhos {
  return { uber: 0, noventaenove: 0, indrive: 0 }
}

export function sumGanhos(items: Ganhos[]): Ganhos {
  return items.reduce<Ganhos>(
    (acc, g) => ({
      uber: acc.uber + g.uber,
      noventaenove: acc.noventaenove + g.noventaenove,
      indrive: acc.indrive + g.indrive,
    }),
    emptyGanhos(),
  )
}

export function aggregateRegistros(
  registros: Registro[],
  filter: PlatformFilter = 'todas',
): DerivedMetrics & { count: number; ganhosPorPlataforma: Ganhos } {
  const ganhosPorPlataforma = sumGanhos(registros.map((r) => r.ganhos))
  const totals = registros.reduce(
    (acc, r) => {
      const d = deriveRegistro(r, filter)
      acc.km += d.km
      acc.totalGanhos += d.totalGanhos
      acc.totalGastos += d.totalGastos
      acc.lucroLiquido += d.lucroLiquido
      return acc
    },
    { km: 0, totalGanhos: 0, totalGastos: 0, lucroLiquido: 0 },
  )
  const fullGanhos = totalGanhosPlataformas(ganhosPorPlataforma)
  return {
    ...totals,
    mediaGanhoPorKm: perKm(totals.totalGanhos, totals.km),
    custoPorKm: perKm(totals.totalGastos, totals.km),
    lucroPorKm: perKm(totals.lucroLiquido, totals.km),
    shares: {
      uber: fullGanhos === 0 ? 0 : ganhosPorPlataforma.uber / fullGanhos,
      noventaenove:
        fullGanhos === 0 ? 0 : ganhosPorPlataforma.noventaenove / fullGanhos,
      indrive: fullGanhos === 0 ? 0 : ganhosPorPlataforma.indrive / fullGanhos,
    },
    count: registros.length,
    ganhosPorPlataforma,
  }
}

export function trendDelta(current: number, previous: number): number | null {
  if (previous === 0 && current === 0) return 0
  if (previous === 0) return null
  return (current - previous) / Math.abs(previous)
}

export interface GoalProjection {
  remaining: number
  dailyRequired: number
  daysToGoal: number | null
}

export function calculateGoalProjection(
  amountSoFar: number,
  goal: number,
  elapsedDays: number,
  remainingDays: number,
): GoalProjection {
  const remaining = Math.max(0, goal - amountSoFar)
  const dailyAverage = elapsedDays > 0 ? amountSoFar / elapsedDays : 0
  return {
    remaining,
    dailyRequired: remainingDays > 0 ? remaining / remainingDays : remaining,
    daysToGoal:
      remaining === 0 ? 0 : dailyAverage > 0 ? Math.ceil(remaining / dailyAverage) : null,
  }
}

export const PLATFORM_KEYS: PlatformKey[] = ['uber', 'noventaenove', 'indrive']

/**
 * Lucro líquido por hora trabalhada.
 * Retorna null quando não há tempo online registrado no período,
 * para a tela mostrar "—" em vez de um zero enganoso.
 */
export function lucroLiquidoPorHora(
  lucroLiquido: number,
  minutosOnline: number,
): number | null {
  if (!Number.isFinite(minutosOnline) || minutosOnline <= 0) return null
  return lucroLiquido / (minutosOnline / 60)
}

export interface LucroPorHoraPlataforma {
  platform: string
  minutosOnline: number
  ganhos: number
  /** null quando não há ganhos no período para ratear os gastos. */
  lucroLiquido: number | null
  lucroPorHora: number | null
}

const PLATFORM_KEY_BY_LABEL: Record<string, PlatformKey> = {
  uber: 'uber',
  '99': 'noventaenove',
  noventaenove: 'noventaenove',
  indrive: 'indrive',
}

/**
 * Lucro/hora separado por app. Os gastos do período (combustível, outros
 * e, se a tela pedir, manutenção) são compartilhados entre os apps, então
 * são rateados pela participação de cada app nos ganhos do período.
 * Plataformas sem ganhos lançados (ex.: iFood) ficam de fora.
 */
export function lucroPorHoraPorPlataforma(
  ganhosPorPlataforma: Ganhos,
  totalGastos: number,
  minutosPorPlataforma: Record<string, number>,
): LucroPorHoraPlataforma[] {
  const totalGanhos = totalGanhosPlataformas(ganhosPorPlataforma)
  const rows: LucroPorHoraPlataforma[] = []
  for (const [platform, minutosOnline] of Object.entries(minutosPorPlataforma)) {
    const key = PLATFORM_KEY_BY_LABEL[platform.trim().toLowerCase()]
    if (!key) continue
    const ganhos = ganhosPorPlataforma[key]
    const lucroLiquido =
      totalGanhos > 0 ? ganhos - totalGastos * (ganhos / totalGanhos) : null
    rows.push({
      platform,
      minutosOnline,
      ganhos,
      lucroLiquido,
      lucroPorHora:
        lucroLiquido === null ? null : lucroLiquidoPorHora(lucroLiquido, minutosOnline),
    })
  }
  return rows.sort((a, b) => b.ganhos - a.ganhos)
}
