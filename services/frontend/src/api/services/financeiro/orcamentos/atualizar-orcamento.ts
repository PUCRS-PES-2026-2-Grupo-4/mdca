import { simularLatencia } from '../lancamentos/mock-db.ts'
import { substituirOrcamento } from './mock-db.ts'
import type { NovoOrcamento, Orcamento } from './types.ts'

// Futuro: PUT /financeiro/orcamentos/:id
export async function atualizarOrcamento(id: number, dados: NovoOrcamento): Promise<Orcamento> {
  await simularLatencia()

  return substituirOrcamento(id, dados)
}
