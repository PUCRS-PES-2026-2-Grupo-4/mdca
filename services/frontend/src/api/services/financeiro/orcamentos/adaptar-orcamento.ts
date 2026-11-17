import { paraDecimal, paraNumero } from '../adaptadores.ts'
import type { BudgetDto, BudgetInputDto } from '../contrato.ts'
import type { NovoOrcamento, Orcamento } from './types.ts'

/** Card de orçamento do contrato (1.4) para o tipo da tela. */
export function paraOrcamento(dto: BudgetDto): Orcamento {
  return {
    id: dto.id,
    projetoId: dto.projectId,
    projeto: dto.projectName,
    valorTotal: paraNumero(dto.amount),
    periodo: dto.period,
    realizado: paraNumero(dto.realized),
    planejado: paraNumero(dto.planned),
    disponivel: paraNumero(dto.available),
    receitas: paraNumero(dto.income),
    despesas: paraNumero(dto.expenses),
    saldo: paraNumero(dto.balance),
    acimaDoLimite: dto.overLimit,
  }
}

/** O que o formulário devolve para o `BudgetInput` do contrato (2.2). */
export function paraBudgetInput(dados: NovoOrcamento): BudgetInputDto {
  return { projectId: dados.projetoId, amount: paraDecimal(dados.valorTotal), period: dados.periodo }
}
