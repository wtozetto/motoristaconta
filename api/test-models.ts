import type { VercelRequest, VercelResponse } from '@vercel/node'

const GEMINI_KEYS = (process.env.GEMINI_API_KEYS || '')
  .split(',')
  .map((key) => key.trim())
  .filter(Boolean)

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  if (process.env.VERCEL_ENV === 'production') {
    return res.status(404).json({ error: 'Not available' })
  }
  if (GEMINI_KEYS.length === 0) {
    return res.status(200).json({
      resultados: [{
        modelo: 'Nenhuma chave configurada',
        sucesso: false,
        tempoMs: 0,
        custoEstimado: '-',
        observacao: 'Configure GEMINI_API_KEYS no ambiente serverless',
      }],
    })
  }

  const apiKey = GEMINI_KEYS[0]
  const listResponse = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${apiKey}`,
  )
  if (!listResponse.ok) {
    return res.status(200).json({
      resultados: [{
        modelo: 'Listagem indisponível',
        sucesso: false,
        tempoMs: 0,
        custoEstimado: '-',
        observacao: `HTTP ${listResponse.status}`,
      }],
    })
  }

  const catalog = await listResponse.json() as {
    models?: Array<{
      name: string
      displayName?: string
      supportedGenerationMethods?: string[]
    }>
  }
  const models = (catalog.models || [])
    .filter((model) => model.supportedGenerationMethods?.includes('generateContent'))
    .filter((model) => /flash|pro/i.test(model.name))
    .slice(0, 8)

  const resultados = []
  for (const model of models) {
    const inicio = Date.now()
    let sucesso = false
    let observacao = ''
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/${model.name}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: 'Responda com uma frase curta.' }] }],
            generationConfig: { temperature: 0.7, maxOutputTokens: 64 },
          }),
        },
      )
      sucesso = response.ok
      if (!sucesso) observacao = `HTTP ${response.status}`
    } catch (error) {
      observacao = (error as Error).message
    }
    resultados.push({
      modelo: model.name.replace(/^models\//, ''),
      sucesso,
      tempoMs: Date.now() - inicio,
      custoEstimado: /pro/i.test(model.name) ? 'Alto' : 'Baixo',
      observacao: observacao || model.displayName,
    })
  }

  return res.status(200).json({ resultados })
}
