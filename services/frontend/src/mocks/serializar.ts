import type { TransactionDetailDto, TransactionSummaryDto } from '../api/services/financeiro/contrato.ts'
import { db } from './db.ts'
import type { LinhaTransacao } from './semente.ts'

/** Centavos inteiros para a string decimal do contrato (`"1500.50"`). */
export function dinheiro(centavos: number): string {
  return (centavos / 100).toFixed(2)
}

function nomeDe(linhas: { id: number; name: string }[], id: number): string {
  return linhas.find((linha) => linha.id === id)?.name ?? ''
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
    attachments: db.anexos.daTransacao(linha.id).map(({ id, name, url }) => ({ id, name, url })),
    recurrence: linha.recurrence,
  }
}
