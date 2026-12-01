import type {
  Frequencia,
  StatusLancamento,
  TipoLancamento,
} from '../../../api/services/financeiro/lancamentos/types.ts'
import type { StatusBadgeColor, StatusBadgeVariant } from '../../../components/badges/status-badge/index.tsx'

// A página é quem conhece o domínio: traduz status e tipo para as cores do tema.
export const CORES_POR_STATUS: Record<StatusLancamento, StatusBadgeColor> = {
  pago: 'success',
  pendente: 'warning',
  cancelado: 'neutral',
}

export const VARIANTES_POR_STATUS: Record<StatusLancamento, StatusBadgeVariant> = {
  pago: 'soft',
  pendente: 'soft',
  cancelado: 'solid',
}

export const ROTULOS_POR_STATUS: Record<StatusLancamento, string> = {
  pago: 'Pago',
  pendente: 'Pendente',
  cancelado: 'Cancelado',
}

export const ROTULOS_POR_TIPO: Record<TipoLancamento, string> = {
  entrada: 'Entrada',
  saida: 'Saída',
  planejado: 'Planejado',
}

export const ROTULOS_POR_FREQUENCIA: Record<Frequencia, string> = {
  mensal: 'Mensal',
  quinzenal: 'Quinzenal',
  semanal: 'Semanal',
}
