import { db } from '../../../../mocks/db.ts'
import type { LinhaOrcamento, PeriodoDeOrcamento } from '../../../../mocks/semente.ts'
import type { NovoOrcamento, Orcamento } from './types.ts'

/**
 * TEMPORÁRIO: ponte entre os services de orçamento e o banco do mock server
 * (`src/mocks/db.ts`), enquanto eles não falam HTTP.
 *
 * O banco só guarda projeto, valor e período. Os agregados abaixo são os números
 * fixos do protótipo; passam a ser calculados dos lançamentos quando o
 * `GET /budgets/search` entrar.
 */
type Agregados = Pick<
  Orcamento,
  'realizedAmount' | 'plannedAmount' | 'revenues' | 'expenses' | 'balance' | 'hasWarning'
>

const SEM_MOVIMENTO: Agregados = { realizedAmount: 0, plannedAmount: 0, revenues: 0, expenses: 0, balance: 0 }

const AGREGADOS_DO_PROTOTIPO: Record<number, Agregados> = {
  1: { realizedAmount: 0, plannedAmount: 10100, revenues: 48000, expenses: 0, balance: 48000 },
  2: { realizedAmount: 0, plannedAmount: 3200, revenues: 42000, expenses: 0, balance: 42000 },
  3: { realizedAmount: 37000, plannedAmount: 0, revenues: 30000, expenses: 37000, balance: -7000, hasWarning: true },
  4: SEM_MOVIMENTO,
}

function paraLegado(linha: LinhaOrcamento): Orcamento {
  const agregados = AGREGADOS_DO_PROTOTIPO[linha.id] ?? SEM_MOVIMENTO
  const valorTotal = linha.amountCents / 100

  return {
    id: linha.id,
    title: db.projetos.listar().find((projeto) => projeto.id === linha.projectId)?.name ?? '',
    budgetAmount: valorTotal,
    period: linha.period,
    availableAmount: valorTotal - agregados.realizedAmount,
    ...agregados,
  }
}

function doLegado(dados: NovoOrcamento): Omit<LinhaOrcamento, 'id'> {
  const projeto = db.projetos.listar().find((candidato) => candidato.name === dados.projeto)
  if (!projeto) throw new Error(`Projeto "${dados.projeto}" não existe no mock.`)

  return {
    projectId: projeto.id,
    amountCents: Math.round(dados.valorTotal * 100),
    period: dados.periodo as PeriodoDeOrcamento,
  }
}

export function lerOrcamentos(): Orcamento[] {
  return db.orcamentos.listar().map(paraLegado)
}

export function inserirOrcamento(dados: NovoOrcamento): Orcamento {
  return paraLegado(db.orcamentos.inserir(doLegado(dados)))
}

export function substituirOrcamento(id: number, dados: NovoOrcamento): Orcamento {
  const linha = db.orcamentos.atualizar(id, doLegado(dados))
  if (!linha) throw new Error(`Orçamento ${id} não encontrado.`)

  return paraLegado(linha)
}

export function apagarOrcamento(id: number): void {
  db.orcamentos.remover(id)
}
