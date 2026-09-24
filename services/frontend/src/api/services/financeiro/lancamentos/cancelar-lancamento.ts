import { simularLatencia, substituirLancamento } from './mock-db.ts'
import type { Lancamento } from './types.ts'

// Futuro: POST /financeiro/lancamentos/{id}/cancelamento
export async function cancelarLancamento(id: string, motivo: string): Promise<Lancamento> {
  await simularLatencia()

  return substituirLancamento(id, { status: 'cancelado', motivo })
}
