import { api } from '../../../client/index.ts'
import type { LookupDto } from '../contrato.ts'
import { paraPartnerInput, paraParceiroCriado } from './adaptar-parceiro.ts'
import type { NovoParceiro, ParceiroCriado } from './types.ts'

/** POST /partners — cadastra um parceiro pelo nome. */
export async function criarParceiro(dados: NovoParceiro): Promise<ParceiroCriado> {
  return paraParceiroCriado(
    await api.post<LookupDto>('/financeiro/partners', paraPartnerInput(dados)),
  )
}
