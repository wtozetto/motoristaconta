const CACHE_TTL = 1000 * 60 * 60 * 2 // 2 horas — não regenerar dica a cada carregamento

interface CacheEntry {
  data: string
  timestamp: number
  hash: string // baseado nos dados usados para gerar a dica
}

const suggestionCache = new Map<string, CacheEntry>()

/**
 * Gera um hash simples dos dados para verificar se precisamos de nova dica
 */
function getDataFingerprint(data: Record<string, unknown>): string {
  return btoa(JSON.stringify(data)).slice(0, 40)
}

export interface DashboardMetrics {
  periodo: string
  ganhosMes: number
  gastosMes: number
  kmMes: number
  diasTrabalhados: number
  melhorDia: string
  piorDia: string
  appPrincipal: string
  metaDiaria: number
  mediaKm: number
}

/**
 * Gera dica inteligente com rotação de chaves e cache
 */
export async function gerarDicaIA(dados: DashboardMetrics): Promise<{
  texto: string
  fonte: 'cache' | 'ia' | 'fallback'
  modeloUsado: string
}> {
  const fingerprint = getDataFingerprint(dados as unknown as Record<string, unknown>)

  // Verificar cache
  const cached = suggestionCache.get(fingerprint)
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return {
      texto: cached.data,
      fonte: 'cache',
      modeloUsado: '(cache)',
    }
  }

  try {
    const response = await fetch('/api/gemini-suggestion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dados }),
    })
    if (!response.ok) throw new Error(`Erro ${response.status}`)

    const result = (await response.json()) as {
      success: boolean
      dica: string
      modelo: string
    }
    if (result.success) {
      suggestionCache.set(fingerprint, {
        data: `🤖 ${result.dica}`,
        timestamp: Date.now(),
        hash: fingerprint,
      })
      return {
        texto: `🤖 ${result.dica}`,
        fonte: 'ia',
        modeloUsado: result.modelo,
      }
    }
    return {
      texto: result.dica,
      fonte: 'fallback',
      modeloUsado: result.modelo,
    }
  } catch (error) {
    console.warn('[Gemini Cliente] Falha ao buscar dica:', error)
    return {
      texto: '💡 Concentre-se nos horários de pico e monitore seu gasto com combustível semanalmente.',
      fonte: 'fallback',
      modeloUsado: 'offline',
    }
  }
}

export async function testarModelos(): Promise<
  Array<{
    modelo: string
    sucesso: boolean
    tempoMs: number
    custoEstimado: string
    observacao?: string
  }>
> {
  if (import.meta.env.PROD) return []
  try {
    const response = await fetch('/api/test-models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    })
    if (!response.ok) throw new Error(`Erro ${response.status}`)
    const json = (await response.json()) as {
      resultados?: Array<{
        modelo: string
        sucesso: boolean
        tempoMs: number
        custoEstimado: string
        observacao?: string
      }>
    }
    return json.resultados ?? []
  } catch (error) {
    console.error('[Teste Modelos] Falha:', error)
    return [{
      modelo: 'Erro de conexão',
      sucesso: false,
      tempoMs: 0,
      custoEstimado: '-',
      observacao: 'Rota /api/test-models indisponível. Use npx vercel dev.',
    }]
  }
}
