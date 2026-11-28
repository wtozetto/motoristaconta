/**
 * Serviço de integração com Gemini API
 * - Rotação automática entre múltiplas chaves para evitar limites
 * - Cache de sugestões para reduzir custo
 * - Tratamento de erro e fallback
 */

const GEMINI_KEYS =
  (import.meta.env.GEMINI_API_KEYS as string | undefined)
    ?.split(',')
    .map((k) => k.trim())
    .filter(Boolean) ?? []

const GEMINI_MODEL =
  (import.meta.env.GEMINI_MODEL as string | undefined) || 'gemini-2.0-flash'

// Índice da chave atual (persistente na memória)
let currentKeyIndex = 0
const CACHE_TTL = 1000 * 60 * 60 * 2 // 2 horas — não regenerar dica a cada carregamento

interface CacheEntry {
  data: string
  timestamp: number
  hash: string // baseado nos dados usados para gerar a dica
}

const suggestionCache = new Map<string, CacheEntry>()

/**
 * Retorna a próxima chave disponível (rotação circular)
 */
function getNextApiKey(): string | null {
  if (GEMINI_KEYS.length === 0) return null

  const key = GEMINI_KEYS[currentKeyIndex]
  currentKeyIndex = (currentKeyIndex + 1) % GEMINI_KEYS.length
  return key
}

/**
 * Gera um hash simples dos dados para verificar se precisamos de nova dica
 */
function getDataFingerprint(data: Record<string, unknown>): string {
  return btoa(JSON.stringify(data)).slice(0, 40)
}

/**
 * Constrói o prompt enviado para a IA — mantenha claro e objetivo
 */
function buildPrompt(dashboardData: DashboardMetrics): string {
  return `Você é um conselheiro experiente para motoristas de aplicativo (Uber, 99, Indrive).
Seu papel: dar dicas PRÁTICAS, CURTAS e CONSTRUTIVAS com base nos dados abaixo.
Seja direto e positivo. Máximo de 120 caracteres.

📊 Dados do motorista:
• Período: ${dashboardData.periodo}
• Ganhos brutos: R$ ${dashboardData.ganhosMes.toFixed(2)}
• Gastos: R$ ${dashboardData.gastosMes.toFixed(2)}
• Km rodado: ${dashboardData.kmMes} km
• Dias trabalhados: ${dashboardData.diasTrabalhados}
• Melhor dia: ${dashboardData.melhorDia}
• Pior dia: ${dashboardData.piorDia}
• Aplicativo principal: ${dashboardData.appPrincipal}
• Meta diária: R$ ${dashboardData.metaDiaria.toFixed(2)}
• Média atual: R$ ${dashboardData.mediaKm.toFixed(2)}/km

💡 Sua dica (seja específico e prático):`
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

  const prompt = buildPrompt(dados)
  const maxTentativas = Math.max(1, GEMINI_KEYS.length)
  let ultimoErro: Error | null = null

  for (let tentativa = 0; tentativa < maxTentativas; tentativa++) {
    const apiKey = getNextApiKey()
    if (!apiKey) {
      return {
        texto: '💡 Configure GEMINI_API_KEYS no .env para receber dicas personalizadas.',
        fonte: 'fallback',
        modeloUsado: 'nenhum',
      }
    }

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature:
                Number(import.meta.env.GEMINI_TEMPERATURE) || 0.7,
              maxOutputTokens:
                Number(import.meta.env.GEMINI_MAX_TOKENS) || 512,
            },
          }),
        },
      )

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`API Error: ${response.status} — ${errorText}`)
      }

      const result = await response.json()
      const texto =
        result?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() as
          | string
          | undefined

      if (!texto) throw new Error('Resposta vazia da IA')

      // Salvar no cache
      suggestionCache.set(fingerprint, {
        data: `🤖 ${texto}`,
        timestamp: Date.now(),
        hash: fingerprint,
      })

      return {
        texto: `🤖 ${texto}`,
        fonte: 'ia',
        modeloUsado: GEMINI_MODEL,
      }
    } catch (err) {
      ultimoErro = err as Error
      console.warn(
        `[Gemini] Falha com chave ${tentativa + 1}/${maxTentativas}:`,
        (err as Error).message,
      )
      // Continua para próxima chave
    }
  }

  // Todas as chaves falharam — retorna dica padrão
  console.warn(
    '[Gemini] Todas as chaves indisponíveis, usando fallback. Motivo:',
    ultimoErro?.message,
  )
  return {
    texto: '💡 Dica: Concentre seus horários nos períodos de maior movimento e monitore seu gasto com combustível semanalmente.',
    fonte: 'fallback',
    modeloUsado: 'padrão',
  }
}

/**
 * Testa vários modelos do Gemini para encontrar o mais confiável/econômico
 * Executar apenas localmente durante desenvolvimento
 */
export async function testarModelos(
  apiKey: string,
): Promise<
  Array<{
    modelo: string
    sucesso: boolean
    tempoMs: number
    custoEstimado: string
    observacao?: string
  }>
> {
  if (import.meta.env.PROD) return [] // Não rodar em produção

  const modelos = [
    { nome: 'gemini-2.0-flash', descricao: 'Rápido, baixo custo — recomendado' },
    { nome: 'gemini-1.5-flash', descricao: 'Versão anterior, estável' },
    { nome: 'gemini-2.0-flash-lite-preview', descricao: 'Mais leve e barato' },
    { nome: 'gemini-1.5-pro', descricao: 'Mais capaz, mais caro' },
  ]

  const testePrompt =
    'Responda com apenas uma frase curta: "Sistema operacional de um motorista é a disciplina."'
  const resultados: Array<{
    modelo: string
    sucesso: boolean
    tempoMs: number
    custoEstimado: string
    observacao?: string
  }> = []

  for (const m of modelos) {
    const inicio = performance.now()
    let sucesso = false
    let observacao = ''

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${m.nome}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: testePrompt }] }],
            generationConfig: { temperature: 0.7, maxOutputTokens: 64 },
          }),
        },
      )

      sucesso = res.ok
      if (!sucesso) {
        observacao = `HTTP ${res.status}`
      } else {
        const json = await res.json()
        if (json.error) {
          sucesso = false
          observacao = (json.error.message as string) || 'Erro na API'
        }
      }
    } catch (e) {
      sucesso = false
      observacao = (e as Error).message
    }

    const tempoMs = Math.round(performance.now() - inicio)
    resultados.push({
      modelo: m.nome,
      sucesso,
      tempoMs,
      custoEstimado: m.nome.includes('pro') ? 'Alto' : 'Baixo',
      observacao,
    })

    await new Promise((r) => setTimeout(r, 200)) // Respeitar limite de taxa
  }

  return resultados
}
