import { useState, useEffect } from 'react'
import { gerarDicaIA, type DashboardMetrics } from '../lib/gemini-service'

interface DicaIACardProps {
  dados: DashboardMetrics
}

export function DicaIACard({ dados }: DicaIACardProps) {
  const [dica, setDica] = useState<string>('')
  const [carregando, setCarregando] = useState(false)
  const [fonte, setFonte] = useState<'cache' | 'ia' | 'fallback' | ''>('')

  useEffect(() => {
    let montado = true

    async function carregarDica() {
      setCarregando(true)
      try {
        const resultado = await gerarDicaIA(dados)
        if (montado) {
          setDica(resultado.texto)
          setFonte(resultado.fonte)
        }
      } catch {
        if (montado) {
          setDica(
            '💡 Concentre-se nos horários de pico para maximizar seus ganhos por hora.',
          )
          setFonte('fallback')
        }
      } finally {
        if (montado) setCarregando(false)
      }
    }

    void carregarDica()
    return () => {
      montado = false
    }
  }, [dados])

  const bgColor =
    fonte === 'ia'
      ? 'bg-emerald-900/30 border-emerald-600/40'
      : fonte === 'cache'
        ? 'bg-sky-900/30 border-sky-600/40'
        : 'bg-slate-800/50 border-slate-600/40'

  return (
    <div className={`rounded-lg border p-4 ${bgColor} transition-colors`}>
      <div className="flex items-center justify-between mb-2">
        <h3 className="font-semibold text-sm flex items-center gap-2">
          🤖 Dica Inteligente
          {fonte === 'cache' && (
            <span className="text-xs text-slate-400">(da última análise)</span>
          )}
          {fonte === 'fallback' && (
            <span className="text-xs text-amber-400">(sugestão padrão)</span>
          )}
        </h3>
      </div>
      <div className="text-sm leading-relaxed min-h-[40px]">
        {carregando ? (
          <span className="text-slate-400 animate-pulse">
            Analisando seus dados…
          </span>
        ) : (
          <p>{dica}</p>
        )}
      </div>
    </div>
  )
}
