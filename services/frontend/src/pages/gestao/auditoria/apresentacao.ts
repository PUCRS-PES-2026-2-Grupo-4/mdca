import type { StatusBadgeColor, StatusBadgeVariant } from '../../../components/badges/status-badge/index.tsx'
import type { AcaoDeAuditoria, Mudanca, RegistroDeAuditoria } from '../../../api/services/gestao/auditoria/types.ts'
import { isoParaBR } from '../../../lib/format.ts'

type Acao = { value: AcaoDeAuditoria; label: string; cor: StatusBadgeColor; variante?: StatusBadgeVariant }

export const ACOES: Acao[] = [
  { value: 'criado', label: 'Criado', cor: 'success' },
  { value: 'editado', label: 'Editado', cor: 'info' },
  { value: 'pago', label: 'Pago', cor: 'secondary' },
  { value: 'cancelado', label: 'Cancelado', cor: 'neutral', variante: 'solid' },
  { value: 'reativado', label: 'Reativado', cor: 'warning' },
  { value: 'excluido', label: 'Excluído', cor: 'error' },
  { value: 'restaurado', label: 'Restaurado', cor: 'primary' },
]

const VALORES_DO_FILTRO: AcaoDeAuditoria[] = ['criado', 'editado', 'excluido']
export const ACOES_DO_FILTRO = ACOES.filter(({ value }) => VALORES_DO_FILTRO.includes(value))

export const TIPOS_DE_ENTIDADE: { value: string; label: string }[] = [
  { value: 'pessoa', label: 'Pessoa' },
  { value: 'projeto', label: 'Projeto' },
  { value: 'atividade', label: 'Atividade' },
  { value: 'participante', label: 'Participante' },
]

const CAMPOS_DE_DATA = new Set(['dataInicio', 'dataFim', 'nascimento', 'identidadeEmissao'])
const CAMPOS_DE_DATA_E_HORA = new Set(['dataHora'])
const CAMPOS_DE_DINHEIRO = new Set(['rendaFamiliar'])

const FORMATO_DE_DINHEIRO = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

const ROTULOS_DOS_VALORES: Record<string, string> = {
  true: 'Presente',
  false: 'Ausente',
}

function dataHoraLocal(iso: string): string {
  const data = new Date(iso)

  if (Number.isNaN(data.getTime())) return iso

  return data.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

export function formatarValor(campo: string, valor: string | null): string {
  if (valor === null || valor === '') return '—'
  if (CAMPOS_DE_DINHEIRO.has(campo)) return FORMATO_DE_DINHEIRO.format(Number(valor))
  if (CAMPOS_DE_DATA.has(campo)) return isoParaBR(valor.slice(0, 10))
  if (CAMPOS_DE_DATA_E_HORA.has(campo)) return dataHoraLocal(valor)
  if (campo === 'presenca') return ROTULOS_DOS_VALORES[valor] ?? valor

  return valor
}
export function descreverMudanca({ campo, rotulo, de, para }: Mudanca): string {
  return `${rotulo}: ${formatarValor(campo, de)} → ${formatarValor(campo, para)}`
}

export function resumir({ acao, motivo, mudancas }: RegistroDeAuditoria): string {
  if (motivo) return `Motivo: ${motivo}`
  if (mudancas.length === 0) return '—'
  if (acao === 'editado' || mudancas.length <= 2) return mudancas.map(({ rotulo }) => rotulo).join(', ')

  return `${mudancas.length} campos`
}

/** `2026-08-25T14:32:10-03:00` → `25/08/2026 14:32`, no horário em que foi registrado. */
export function dataHora(quando: string): string {
  return `${isoParaBR(quando.slice(0, 10))} ${quando.slice(11, 16)}`
}