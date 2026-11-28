import type { VercelRequest, VercelResponse } from '@vercel/node'

const GEMINI_KEYS = (process.env.GEMINI_API_KEYS || '')
  .split(',')
  .map((key) => key.trim())
  .filter(Boolean)
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.0-flash'

let currentKeyIndex = 0

function getNextApiKey(): string | null {
  if (GEMINI_KEYS.length === 0) return null
  const key = GEMINI_KEYS[currentKeyIndex]
  currentKeyIndex = (currentKeyIndex + 1) % GEMINI_KEYS.length
  return key
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const dados = req.body?.dados
  if (!dados || typeof dados !== 'object') {
    return res.status(400).json({ error: 'Missing dashboard data' })
  }

  const prompt = `Você é um conselheiro experiente para motoristas de aplicativo.
Seja direto, positivo e prático. Máximo de 120 caracteres.

Dados do motorista:
• Ganhos: R$ ${Number(dados.ganhosMes || 0).toFixed(2)}
• Gastos: R$ ${Number(dados.gastosMes || 0).toFixed(2)}
• Km: ${Number(dados.kmMes || 0)} km
• Dias trabalhados: ${Number(dados.diasTrabalhados || 0)}
• Melhor dia: ${dados.melhorDia || '—'}
• Pior dia: ${dados.piorDia || '—'}
• Aplicativo principal: ${dados.appPrincipal || 'Geral'}
• Meta diária: R$ ${Number(dados.metaDiaria || 0).toFixed(2)}
• Média atual: R$ ${Number(dados.mediaKm || 0).toFixed(2)}/km

Sua dica curta e prática:`

  let ultimoErro: Error | null = null
  for (let tentativa = 0; tentativa < Math.max(1, GEMINI_KEYS.length); tentativa++) {
    const apiKey = getNextApiKey()
    if (!apiKey) break
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: Number(process.env.GEMINI_TEMPERATURE) || 0.7,
              maxOutputTokens: Number(process.env.GEMINI_MAX_TOKENS) || 512,
            },
          }),
        },
      )
      if (!response.ok) {
        ultimoErro = new Error(`Gemini HTTP ${response.status}`)
        continue
      }
      const result = await response.json() as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
      }
      const texto = result.candidates?.[0]?.content?.parts?.[0]?.text?.trim()
      if (!texto) {
        ultimoErro = new Error('Resposta vazia da API')
        continue
      }
      return res.status(200).json({ success: true, dica: texto, modelo: GEMINI_MODEL })
    } catch (error) {
      ultimoErro = error as Error
    }
  }

  console.error('[Gemini] Todas as chaves falharam:', ultimoErro?.message)
  return res.status(200).json({
    success: false,
    dica: '💡 Concentre-se nos horários de pico e monitore seu gasto com combustível semanalmente.',
    modelo: 'fallback',
  })
}
