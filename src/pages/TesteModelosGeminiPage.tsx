import { useState, useEffect } from 'react'
import { testarModelos } from '../lib/gemini-service'

export function TesteModelosGeminiPage() {
  const [resultados, setResultados] = useState<
    Awaited<ReturnType<typeof testarModelos>>
  >([])
  const [rodando, setRodando] = useState(false)

  useEffect(() => {
    if (!import.meta.env.DEV) return
    async function rodar() {
      setRodando(true)
      const res = await testarModelos()
      setResultados(res)
      setRodando(false)
    }
    void rodar()
  }, [])

  if (import.meta.env.PROD) return null

  return (
    <div className="page-shell page-shell--media px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="text-xl font-bold mb-4">🧪 Teste de Modelos Gemini</h1>
      {rodando && <p>Testando modelos… aguarde.</p>}
      <div className="table-scroll overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left">
              <th className="py-2 pr-3">Modelo</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 pr-3">Tempo</th>
              <th className="py-2 pr-3">Custo</th>
              <th className="py-2 pr-3">Observação</th>
            </tr>
          </thead>
          <tbody>
            {resultados.map((r, i) => (
              <tr key={i} className="border-t border-slate-700">
                <td className="py-2 font-mono text-xs">{r.modelo}</td>
                <td className={r.sucesso ? 'text-green-400' : 'text-red-400'}>
                  {r.sucesso ? '✅ OK' : '❌ Falha'}
                </td>
                <td>{r.tempoMs}ms</td>
                <td>{r.custoEstimado}</td>
                <td className="text-xs text-slate-400">
                  {r.observacao || '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-sm text-slate-400">
        💡 Defina <code>GEMINI_MODEL=gemini-2.0-flash</code> no .env com o
        modelo que apresentou melhor resultado/custo.
      </p>
    </div>
  )
}
