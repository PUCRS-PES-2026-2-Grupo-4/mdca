import type { AccountDto, AccountInputDto } from '../contrato.ts'
import type { Conta, DadosDaConta } from './types.ts'

export function paraConta(dto: AccountDto): Conta {
  return {
    id: dto.id,
    projetoId: dto.projectId,
    nome: dto.name,
    banco: dto.bank,
    agencia: dto.agency,
    numero: dto.number,
  }
}

/** O backend também apara os campos; aparar aqui mantém a tela igual ao que foi salvo. */
export function paraAccountInput(dados: DadosDaConta): AccountInputDto {
  return {
    name: dados.nome.trim(),
    bank: dados.banco.trim(),
    agency: dados.agencia.trim(),
    number: dados.numero.trim(),
  }
}
