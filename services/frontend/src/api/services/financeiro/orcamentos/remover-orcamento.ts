import { simularLatencia } from '../lancamentos/mock-db.ts'
import { apagarOrcamento } from './mock-db.ts'

// Futuro: DELETE /financeiro/orcamentos/:id
export async function removerOrcamento(id: number): Promise<void> {
  await simularLatencia()
  apagarOrcamento(id)
}
