import { paraDataIso, paraDecimal, paraNumero } from '../adaptadores.ts'
import type {
  AttachmentDto,
  TransactionDetailDto,
  TransactionInputDto,
  TransactionSummaryDto,
} from '../contrato.ts'
import type { Anexo, Lancamento, LancamentoResumido, NovoLancamento } from './types.ts'

export function paraAnexo(dto: AttachmentDto): Anexo {
  return { id: dto.id, nome: dto.name, url: dto.url }
}

/** `TransactionSummary` do contrato para o lançamento das listas. */
export function paraLancamentoResumido(dto: TransactionSummaryDto): LancamentoResumido {
  const lancamento: LancamentoResumido = {
    id: dto.id,
    descricao: dto.description,
    tipo: dto.type,
    status: dto.status,
    valor: paraNumero(dto.amount),
    data: paraDataIso(dto.date),
    categoriaId: dto.categoryId,
    categoria: dto.categoryName,
    projetoId: dto.projectId,
    projeto: dto.projectName,
    contaId: dto.accountId,
    conta: dto.accountName,
    recorrente: dto.recurring,
  }
  if (dto.cancelReason) lancamento.motivo = dto.cancelReason

  return lancamento
}

/** `TransactionDetail` do contrato para o lançamento completo, com os campos do formulário. */
export function paraLancamento(dto: TransactionDetailDto): Lancamento {
  const lancamento: Lancamento = {
    ...paraLancamentoResumido(dto),
    anexos: dto.attachments.map(paraAnexo),
  }

  if (dto.partnerId !== null) {
    lancamento.parceiroId = dto.partnerId
    lancamento.parceiro = dto.partnerName ?? ''
  }
  if (dto.notes) lancamento.observacoes = dto.notes
  if (dto.recurrence) {
    lancamento.frequencia = dto.recurrence.frequency
    lancamento.fimRecorrencia = { modo: dto.recurrence.end.mode }
    if (dto.recurrence.end.value !== undefined) lancamento.fimRecorrencia.valor = dto.recurrence.end.value
  }

  return lancamento
}

/** O que o formulário devolve para o `TransactionInput` do contrato. */
export function paraTransactionInput(dados: NovoLancamento): TransactionInputDto {
  return {
    type: dados.tipo,
    description: dados.descricao,
    amount: paraDecimal(dados.valor),
    date: dados.data,
    categoryId: dados.categoriaId,
    projectId: dados.projetoId,
    accountId: dados.contaId,
    status: dados.status,
    partnerId: dados.parceiroId ?? null,
    recurrence:
      dados.recorrente && dados.frequencia
        ? {
            frequency: dados.frequencia,
            end: {
              mode: dados.fimRecorrencia?.modo ?? 'nunca',
              ...(dados.fimRecorrencia?.valor ? { value: dados.fimRecorrencia.valor } : {}),
            },
          }
        : null,
  }
}
