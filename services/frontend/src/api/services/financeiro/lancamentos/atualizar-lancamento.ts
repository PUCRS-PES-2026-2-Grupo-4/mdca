import { simularLatencia, substituirLancamento } from './mock-db.ts'
import type { Lancamento, NovoLancamento } from './types.ts'

// Futuro: PUT /financeiro/lancamentos/{id}
export async function atualizarLancamento(id: string, dados: NovoLancamento): Promise<Lancamento> {
  await simularLatencia()

  return substituirLancamento(id, dados)
}
