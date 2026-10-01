import { simularLatencia, substituirLancamento } from './mock-db.ts'
import type { Lancamento } from './types.ts'

// Futuro: DELETE /financeiro/lancamentos/{id}/cancelamento
export async function reativarLancamento(id: number): Promise<Lancamento> {
  await simularLatencia()

  return substituirLancamento(id, { status: 'pendente', motivo: undefined })
}
