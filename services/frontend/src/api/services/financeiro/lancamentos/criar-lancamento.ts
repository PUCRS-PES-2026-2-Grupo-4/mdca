import { inserirLancamento, simularLatencia } from './mock-db.ts'
import type { Lancamento, NovoLancamento } from './types.ts'

// Futuro: POST /financeiro/lancamentos
export async function criarLancamento(dados: NovoLancamento): Promise<Lancamento> {
  await simularLatencia()

  return inserirLancamento(dados)
}
