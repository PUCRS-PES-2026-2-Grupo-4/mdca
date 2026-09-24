import { removerLancamento, simularLatencia } from './mock-db.ts'

// Futuro: DELETE /financeiro/lancamentos/{id}
export async function excluirLancamento(id: string, motivo: string): Promise<void> {
  await simularLatencia()
  // O motivo vai para a auditoria quando o backend existir.
  void motivo
  removerLancamento(id)
}
