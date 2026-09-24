import { simularLatencia } from '../lancamentos/mock-db.ts'
import { inserirOrcamento } from './mock-db.ts'
import type { NovoOrcamento, Orcamento } from './types.ts'

// Futuro: POST /financeiro/orcamentos
export async function criarOrcamento(dados: NovoOrcamento): Promise<Orcamento> {
  await simularLatencia()

  return inserirOrcamento(dados)
}
