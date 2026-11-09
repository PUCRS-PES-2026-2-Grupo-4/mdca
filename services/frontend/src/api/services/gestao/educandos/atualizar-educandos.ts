import { api } from '../../../client/index.ts'
import type { AtualizarEducando, Educando } from './types.ts'

/** PUT /educandos/{cpf} — substitui o educando inteiro, inclusive responsáveis e projetos. */
export function atualizarEducando(cpf: string, educando: AtualizarEducando): Promise<Educando> {
  return api.put<Educando>(`/gestao/educandos/${encodeURIComponent(cpf)}`, educando)
}
