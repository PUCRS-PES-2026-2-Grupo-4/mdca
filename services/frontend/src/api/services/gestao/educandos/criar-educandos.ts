import { api } from '../../../client/index.ts'
import type { Educando, NovoEducando } from './types.ts'

/** POST /educandos/ — grava educando, responsáveis e projetos de uma vez. */
export function criarEducando(educando: NovoEducando): Promise<Educando> {
  return api.post<Educando>('/gestao/educandos/', educando)
}
