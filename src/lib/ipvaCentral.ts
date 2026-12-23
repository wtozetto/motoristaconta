import { estimativaIpva2027, type TipoVeiculoIpva2027 } from './ipva2027'

/**
 * Central do IPVA — funções puras (sem rede, sem log de placa/RENAVAM).
 *
 * Não existe API oficial pública e gratuita de "placa → valor exato do
 * IPVA": o valor exato é consultado pelo próprio motorista no site oficial
 * (gov.br/RENAVAM) e a estimativa usa valor FIPE/venal × alíquota da UF.
 * Auditoria: ~/workspace/proactivity/motoristaconta-ux-ipva-placa.md
 */

/* ---------- Placa ---------- */

/** Remove hífen/espaços e deixa maiúscula: "abc-1d23" → "ABC1D23". */
export function normalizarPlaca(entrada: string): string {
  return entrada.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

const PLACA_ANTIGA = /^[A-Z]{3}[0-9]{4}$/ // ABC1234
const PLACA_MERCOSUL = /^[A-Z]{3}[0-9][A-Z][0-9]{2}$/ // ABC1D23

export function placaValida(entrada: string): boolean {
  const placa = normalizarPlaca(entrada)
  return PLACA_ANTIGA.test(placa) || PLACA_MERCOSUL.test(placa)
}

/** "ABC1234" → "ABC-1234"; Mercosul fica "ABC1D23". Inválida → normalizada. */
export function formatarPlaca(entrada: string): string {
  const placa = normalizarPlaca(entrada)
  if (PLACA_ANTIGA.test(placa)) return `${placa.slice(0, 3)}-${placa.slice(3)}`
  return placa
}

/** Último dígito da placa válida ("ABC1D23" → "3"); inválida → null. */
export function finalDaPlaca(entrada: string): string | null {
  if (!placaValida(entrada)) return null
  return normalizarPlaca(entrada).slice(-1)
}

/* ---------- RENAVAM (opcional, só para o usuário copiar no site oficial) ---------- */

export function normalizarRenavam(entrada: string): string {
  return entrada.replace(/\D/g, '')
}

/** RENAVAM tem 9 a 11 dígitos (modelos antigos têm 9). Vazio não é válido. */
export function renavamValido(entrada: string): boolean {
  const digitos = normalizarRenavam(entrada)
  return digitos.length >= 9 && digitos.length <= 11
}

/* ---------- Alíquotas (estimativa) ---------- */

/**
 * Alíquota de IPVA para carro de passeio por UF — tabela conhecida usada
 * SOMENTE para estimativa. Pode variar por ano, tipo de veículo e
 * combustível; confirme na Sefaz da UF. SP passeio = 4%.
 */
export const ALIQUOTAS_IPVA_PASSEIO: Readonly<Record<string, number>> = {
  AC: 0.02, AL: 0.0275, AM: 0.03, AP: 0.03, BA: 0.025, CE: 0.025,
  DF: 0.03, ES: 0.02, GO: 0.0375, MA: 0.025, MG: 0.04, MS: 0.03,
  MT: 0.03, PA: 0.025, PB: 0.025, PE: 0.03, PI: 0.025, PR: 0.019,
  RJ: 0.04, RN: 0.03, RO: 0.03, RR: 0.03, RS: 0.03, SC: 0.02,
  SE: 0.025, SP: 0.04, TO: 0.02,
}

export function aliquotaIpvaPasseio(uf: string): number | null {
  return ALIQUOTAS_IPVA_PASSEIO[uf.trim().toUpperCase()] ?? null
}

/* ---------- Links oficiais ---------- */

export interface LinkOficialIpva {
  url: string
  rotulo: string
}

/** SP: valor exato/pagamento no Pix Veículos (RENAVAM); valor venal no Sivei (placa + gov.br). */
export const IPVA_SP_PIX_VEICULOS = 'https://pixveiculos.fazenda.sp.gov.br/'
export const IPVA_SP_SIVEI = 'https://www3.fazenda.sp.gov.br/SIVEI/'

/**
 * Site oficial para consultar o valor exato. SP → Pix Veículos da Sefaz-SP.
 * Demais UFs → Detran da UF no padrão oficial detran.<uf>.gov.br (em alguns
 * estados o IPVA fica na Sefaz — o Detran aponta o caminho). UF desconhecida
 * → null (não inventamos URL).
 */
export function linkOficialIpva(uf: string): LinkOficialIpva | null {
  const sigla = uf.trim().toUpperCase()
  if (sigla === 'SP') {
    return { url: IPVA_SP_PIX_VEICULOS, rotulo: 'Pix Veículos — Sefaz-SP (valor exato e pagamento)' }
  }
  if (!aliquotaIpvaPasseio(sigla)) return null
  return {
    url: `https://www.detran.${sigla.toLowerCase()}.gov.br/`,
    rotulo: `Detran-${sigla} (site oficial do estado)`,
  }
}

/* ---------- Estimativa ---------- */

export interface EstimativaIpvaCentral {
  uf: string
  /** Valor base usado (FIPE ou venal informado). */
  valorBase: number
  aliquota: number
  ipva: number
  /** Só SP 2027: cota única de janeiro com 3% de desconto. */
  janeiroComDesconto: number | null
  /** Só SP 2027: cota única de fevereiro, sem desconto. */
  fevereiroIntegral: number | null
  /** Só SP 2027: parcela do parcelamento em 5x, sem desconto. */
  parcela: number | null
  parcelas: number | null
}

const arredondaCentavos = (valor: number) => Math.round(valor * 100) / 100

/**
 * Estimativa = valor (FIPE/venal) × alíquota de passeio da UF. Para SP
 * reusa estimativaIpva2027 (janeiro −3%, fevereiro integral, 5 parcelas).
 * Retorna null para valor inválido ou UF desconhecida.
 */
export function estimativaIpvaCentral(valorBase: number, uf: string, tipo: TipoVeiculoIpva2027 = 'comum'): EstimativaIpvaCentral | null {
  const sigla = uf.trim().toUpperCase()
  if (!Number.isFinite(valorBase) || valorBase <= 0) return null
  if (sigla === 'SP') {
    const sp = estimativaIpva2027(valorBase, tipo)
    if (!sp) return null
    return {
      uf: sigla,
      valorBase,
      aliquota: sp.aliquota,
      ipva: sp.ipva,
      janeiroComDesconto: sp.janeiroComDesconto,
      fevereiroIntegral: sp.fevereiroIntegral,
      parcela: sp.parcela,
      parcelas: sp.parcelas,
    }
  }
  const aliquota = aliquotaIpvaPasseio(sigla)
  if (aliquota === null) return null
  return {
    uf: sigla,
    valorBase,
    aliquota,
    ipva: arredondaCentavos(valorBase * aliquota),
    janeiroComDesconto: null,
    fevereiroIntegral: null,
    parcela: null,
    parcelas: null,
  }
}

/* ---------- FIPE (API parallelum, gratuita) ---------- */

export const FIPE_API_BASE = 'https://parallelum.com.br/fipe/api/v1/carros'

export function fipeUrlMarcas(): string {
  return `${FIPE_API_BASE}/marcas`
}

export function fipeUrlModelos(marcaCodigo: string): string {
  return `${FIPE_API_BASE}/marcas/${encodeURIComponent(marcaCodigo)}/modelos`
}

export function fipeUrlAnos(marcaCodigo: string, modeloCodigo: string): string {
  return `${FIPE_API_BASE}/marcas/${encodeURIComponent(marcaCodigo)}/modelos/${encodeURIComponent(modeloCodigo)}/anos`
}

export function fipeUrlValor(marcaCodigo: string, modeloCodigo: string, anoCodigo: string): string {
  return `${fipeUrlAnos(marcaCodigo, modeloCodigo)}/${encodeURIComponent(anoCodigo)}`
}

export interface FipeOpcao {
  codigo: string
  nome: string
}

/** Normaliza a lista da API ([{codigo, nome}]); itens malformados são ignorados. */
export function parseFipeOpcoes(dados: unknown): FipeOpcao[] {
  if (!Array.isArray(dados)) return []
  const opcoes: FipeOpcao[] = []
  for (const item of dados) {
    if (item && typeof item === 'object') {
      const { codigo, nome } = item as { codigo?: unknown; nome?: unknown }
      if ((typeof codigo === 'string' || typeof codigo === 'number') && typeof nome === 'string') {
        opcoes.push({ codigo: String(codigo), nome })
      }
    }
  }
  return opcoes
}

/** A rota de modelos devolve { modelos: [...], anos: [...] }. */
export function parseFipeModelos(dados: unknown): FipeOpcao[] {
  if (dados && typeof dados === 'object') {
    return parseFipeOpcoes((dados as { modelos?: unknown }).modelos)
  }
  return []
}

/** "R$ 50.000,00" → 50000; "1.234,56" → 1234.56; inválido → null. */
export function parseValorFipe(texto: string): number | null {
  if (typeof texto !== 'string') return null
  const limpo = texto.replace(/R\$/gi, '').replace(/\s/g, '')
  if (!limpo) return null
  const normalizado = limpo.includes(',')
    ? limpo.replace(/\./g, '').replace(',', '.')
    : limpo
  if (!/^\d+(\.\d+)?$/.test(normalizado)) return null
  const valor = Number(normalizado)
  return Number.isFinite(valor) && valor > 0 ? valor : null
}

export interface FipeValorVeiculo {
  valor: number
  marca: string
  modelo: string
  anoModelo: number | null
  combustivel: string
  mesReferencia: string
}

/** Normaliza a resposta de valor da API; sem Valor válido → null. */
export function parseFipeValor(dados: unknown): FipeValorVeiculo | null {
  if (!dados || typeof dados !== 'object') return null
  const d = dados as Record<string, unknown>
  const valor = typeof d.Valor === 'string' ? parseValorFipe(d.Valor) : null
  if (valor === null) return null
  return {
    valor,
    marca: typeof d.Marca === 'string' ? d.Marca : '',
    modelo: typeof d.Modelo === 'string' ? d.Modelo : '',
    anoModelo: typeof d.AnoModelo === 'number' ? d.AnoModelo : null,
    combustivel: typeof d.Combustivel === 'string' ? d.Combustivel : '',
    mesReferencia: typeof d.MesReferencia === 'string' ? d.MesReferencia : '',
  }
}
