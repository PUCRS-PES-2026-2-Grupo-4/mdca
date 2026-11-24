import type { AcaoDeAuditoria, CampoAuditado, Mudanca, RegistroDeAuditoria } from '../../../api/services/financeiro/auditoria/types.ts'
import type { StatusBadgeColor, StatusBadgeVariant } from '../../../components/badges/status-badge/index.tsx'
import { formatarMoeda, isoParaBR } from '../../../lib/format.ts'

type Acao = { value: AcaoDeAuditoria; label: string; cor: StatusBadgeColor; variante?: StatusBadgeVariant }

/** Na ordem dos filtros. Cancelado sai sólido, como em Lançamentos: o neutro suave quase some no tema escuro. */
export const ACOES: Acao[] = [
  { value: 'criado', label: 'Criado', cor: 'success' },
  { value: 'editado', label: 'Editado', cor: 'info' },
  { value: 'pago', label: 'Pago', cor: 'secondary' },
  { value: 'cancelado', label: 'Cancelado', cor: 'neutral', variante: 'solid' },
  { value: 'reativado', label: 'Reativado', cor: 'warning' },
  { value: 'excluido', label: 'Excluído', cor: 'error' },
  { value: 'restaurado', label: 'Restaurado', cor: 'primary' },
]

const ROTULOS_DOS_CAMPOS: Record<CampoAuditado, string> = {
  descricao: 'Descrição',
  tipo: 'Tipo',
  status: 'Status',
  valor: 'Valor',
  data: 'Data',
  categoria: 'Categoria',
  projeto: 'Projeto',
  conta: 'Conta',
  parceiro: 'Parceiro',
  observacoes: 'Observações',
  recorrencia: 'Recorrência',
}

/** Valores de enum que chegam do contrato, como as outras telas mostram. */
const ROTULOS_DOS_VALORES: Record<string, string> = {
  entrada: 'Entrada',
  saida: 'Saída',
  planejado: 'Planejado',
  pago: 'Pago',
  pendente: 'Pendente',
  cancelado: 'Cancelado',
  mensal: 'Mensal',
  quinzenal: 'Quinzenal',
  semanal: 'Semanal',
}

export function rotuloDoCampo(campo: CampoAuditado): string {
  return ROTULOS_DOS_CAMPOS[campo]
}

export function formatarValor(campo: CampoAuditado, valor: string | null): string {
  if (valor === null || valor === '') return '—'
  if (campo === 'valor') return formatarMoeda(Number(valor))
  if (campo === 'data') return isoParaBR(valor)

  return ROTULOS_DOS_VALORES[valor] ?? valor
}

/** Ex.: `Valor: R$ 4.100,00 → R$ 4.320,00`. */
export function descreverMudanca({ campo, de, para }: Mudanca): string {
  return `${ROTULOS_DOS_CAMPOS[campo]}: ${formatarValor(campo, de)} → ${formatarValor(campo, para)}`
}

/**
 * O que a linha da lista mostra; o antes → depois completo fica no detalhe.
 * Ex.: `Motivo: duplicado`, `Valor, Categoria`, `5 campos`.
 */
export function resumir({ acao, motivo, mudancas }: RegistroDeAuditoria): string {
  if (motivo) return `Motivo: ${motivo}`
  if (mudancas.length === 0) return '—'
  if (acao === 'editado' || mudancas.length <= 2) return mudancas.map(({ campo }) => ROTULOS_DOS_CAMPOS[campo]).join(', ')

  return `${mudancas.length} campos`
}

/** `2026-08-25T14:32:10-03:00` → `25/08/2026 14:32`, no horário em que foi registrado. */
export function dataHora(quando: string): string {
  return `${isoParaBR(quando.slice(0, 10))} ${quando.slice(11, 16)}`
}
