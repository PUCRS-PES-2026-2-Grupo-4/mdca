import type {
  AttachmentDto,
  TransactionDetailDto,
  TransactionSummaryDto,
} from '../api/services/financeiro/contrato.ts'
import { db } from './db.ts'
import type { LinhaAnexo, LinhaTransacao } from './semente.ts'

/** Centavos inteiros para a string decimal do contrato (`"1500.50"`). */
export function dinheiro(centavos: number): string {
  return (centavos / 100).toFixed(2)
}

function nomeDe(linhas: { id: number; name: string }[], id: number): string {
  return linhas.find((linha) => linha.id === id)?.name ?? ''
}

/**
 * Anexo do banco para o formato do contrato. Os anexos da semente não têm conteúdo:
 * na primeira vez que aparecem, ganham um arquivo de exemplo para o link abrir.
 */
export function paraAttachment(anexo: LinhaAnexo): AttachmentDto {
  let { url } = anexo
  if (!url) {
    url = URL.createObjectURL(
      new Blob([`Arquivo de exemplo do mock server: ${anexo.name}\n`], { type: 'text/plain' }),
    )
    db.anexos.atualizar(anexo.id, { url })
  }

  return { id: anexo.id, name: anexo.name, url }
}

/** Linha do banco para o `TransactionSummary` do contrato, com os nomes resolvidos. */
export function paraTransactionSummary(linha: LinhaTransacao): TransactionSummaryDto {
  return {
    id: linha.id,
    description: linha.description,
    type: linha.type,
    status: linha.status,
    amount: dinheiro(linha.amountCents),
    date: linha.date,
    categoryId: linha.categoryId,
    categoryName: nomeDe(db.categorias.listar(), linha.categoryId),
    projectId: linha.projectId,
    projectName: nomeDe(db.projetos.listar(), linha.projectId),
    accountId: linha.accountId,
    accountName: nomeDe(db.contas.listar(), linha.accountId),
    recurring: linha.recurrence !== null,
    cancelReason: linha.cancelReason,
  }
}

/** Linha do banco para o `TransactionDetail` do contrato. */
export function paraTransactionDetail(linha: LinhaTransacao): TransactionDetailDto {
  return {
    ...paraTransactionSummary(linha),
    partnerId: linha.partnerId,
    partnerName: linha.partnerId === null ? null : nomeDe(db.parceiros.listar(), linha.partnerId),
    notes: linha.notes,
    attachments: db.anexos.daTransacao(linha.id).map(paraAttachment),
    recurrence: linha.recurrence,
  }
}
