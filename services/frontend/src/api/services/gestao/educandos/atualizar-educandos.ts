import { api } from '../../../client/index.ts'
import type { AtualizarEducando, Educando } from './types.ts'

/**
 * O educando lido, como corpo do PUT. O PUT substitui tudo, então o formulário parte disto e
 * troca só o que edita: assim os campos que a tela não mostra não viram `null`.
 */
export function paraEntrada(educando: Educando): AtualizarEducando {
  const { projetos, ...campos } = educando
  const entrada: AtualizarEducando & { cpf?: string } = {
    ...campos,
    nascimento: educando.nascimento ?? '',
    projetoIds: projetos.map((projeto) => projeto.id),
  }
  // O CPF vai no caminho do PUT.
  delete entrada.cpf

  return entrada
}

/** PUT /educandos/{cpf} — substitui o educando inteiro, inclusive responsáveis e projetos. */
export function atualizarEducando(cpf: string, educando: AtualizarEducando): Promise<Educando> {
  return api.put<Educando>(`/gestao/educandos/${encodeURIComponent(cpf)}`, educando)
}
