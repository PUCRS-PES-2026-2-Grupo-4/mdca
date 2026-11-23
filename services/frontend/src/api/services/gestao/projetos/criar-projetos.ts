import { api } from '../../../client/index.ts'
import { brParaIso } from '../../../../lib/format.ts'
import type { NovoProjeto, Projeto } from './types.ts'

/** Corpo do POST e do PUT: datas em ISO e opcionais vazios como `null` (o PUT substitui tudo). */
export function paraCorpo(projeto: NovoProjeto) {
  return {
    nome: projeto.nome,
    tipo: projeto.tipo || null,
    dataInicio: brParaIso(projeto.dataInicio),
    dataFim: projeto.dataFim ? brParaIso(projeto.dataFim) : null,
    financiadorCnpj: projeto.financiadorCnpj || null,
  }
}

/** POST /projetos/ */
export function criarProjeto(projeto: NovoProjeto): Promise<Projeto> {
  return api.post<Projeto>('/gestao/projetos/', paraCorpo(projeto))
}
