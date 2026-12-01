import { api } from '../../../client/index.ts'
import type { Financiador, NovoFinanciador } from './types.ts'

/** Corpo do PUT (o CNPJ vai no caminho): opcionais vazios como `null`, pois o PUT substitui tudo. */
export function financiadorParaCorpo(financiador: NovoFinanciador) {
  return {
    nome: financiador.nome,
    representante: financiador.representante || null,
    telefone: financiador.telefone || null,
    enderecoCep: financiador.enderecoCep || null,
    enderecoBairro: financiador.enderecoBairro || null,
    enderecoNumero: financiador.enderecoNumero || null,
  }
}

/** POST /financiadores/ — o CNPJ pode ir com ou sem máscara; `409` se já existe. */
export function criarFinanciador(financiador: NovoFinanciador & { cnpj: string }): Promise<Financiador> {
  return api.post<Financiador>('/gestao/financiadores/', { ...financiadorParaCorpo(financiador), cnpj: financiador.cnpj })
}
