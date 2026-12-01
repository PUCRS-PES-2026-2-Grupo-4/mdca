import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { mensagemDeErro } from '../../../api/client/index.ts'
import { invalidarOrcamentos } from '../../../api/services/financeiro/invalidar.ts'
import { atualizarOrcamento } from '../../../api/services/financeiro/orcamentos/atualizar-orcamento.ts'
import { criarOrcamento } from '../../../api/services/financeiro/orcamentos/criar-orcamento.ts'
import { orcamentosQueryOptions } from '../../../api/services/financeiro/orcamentos/listar-orcamentos.ts'
import { removerOrcamento } from '../../../api/services/financeiro/orcamentos/remover-orcamento.ts'
import type {
  NovoOrcamento,
  Orcamento,
  PeriodoDeOrcamento,
} from '../../../api/services/financeiro/orcamentos/types.ts'
import { projetosQueryOptions } from '../../../api/services/financeiro/referencias/listar-projetos.ts'
import { BudgetCard } from './components/budget-card'
import { ActionBar } from '../../../components/layout/action-bar'
import { PageHeader } from '../../../components/layout/page-header'
import { LegendItem } from '../../../components/data-display/legend'
import { Modal } from '../../../components/modals/modal'
import { BudgetForm } from './components/budget-form'
import type { BudgetFormData } from './components/budget-form'
import Button from '../../../components/buttons/button/index.tsx'
import ErrorState from '../../../components/feedback/error-state/index.tsx'
import { useToast } from '../../../components/feedback/toast/toast-context.ts'
import { mesPorExtensoDoMes } from '../../../lib/format.ts'

function paraNovoOrcamento(data: BudgetFormData): NovoOrcamento {
  return {
    projetoId: Number(data.projetoId),
    valorTotal: Number(data.valorTotal),
    periodo: data.periodo as PeriodoDeOrcamento,
  }
}

export default function FinanceiroOrcamento() {
  const queryClient = useQueryClient()
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  // O modal de criação fica sempre montado: cada abertura muda a `key` do formulário, para
  // ele não voltar com o que foi digitado da última vez.
  const [aberturasDaCriacao, setAberturasDaCriacao] = useState(0)
  const [editingBudget, setEditingBudget] = useState<Orcamento | null>(null)
  const [budgetToDelete, setBudgetToDelete] = useState<Orcamento | null>(null)

  const { showToast } = useToast()

  // Sem mês: o backend usa o mês corrente e diz qual foi, para o subtítulo.
  const { data: busca, isPending, isError, error, isFetching, refetch } = useQuery(orcamentosQueryOptions())
  const budgets = busca?.orcamentos ?? []
  const projetosQuery = useQuery(projetosQueryOptions())
  const projetos = projetosQuery.data

  // A Visão Geral mostra o uso dos orçamentos; o resumo dela também precisa ser recarregado.
  const invalidar = () => invalidarOrcamentos(queryClient)

  const criar = useMutation({
    mutationFn: (data: BudgetFormData) => criarOrcamento(paraNovoOrcamento(data)),
    onSuccess: async () => {
      await invalidar()
      setIsAddModalOpen(false)
      showToast('Orçamento criado.')
    },
  })

  const atualizar = useMutation({
    mutationFn: ({ id, data }: { id: number; data: BudgetFormData }) =>
      atualizarOrcamento(id, paraNovoOrcamento(data)),
    onSuccess: async () => {
      await invalidar()
      setEditingBudget(null)
      showToast('Orçamento atualizado.')
    },
  })

  const remover = useMutation({
    mutationFn: (id: number) => removerOrcamento(id),
    onSuccess: async () => {
      await invalidar()
      setBudgetToDelete(null)
      showToast('Orçamento excluído.')
    },
  })

  // Ao abrir um formulário, o erro da tentativa anterior não pode reaparecer.
  const abrirCriacao = () => {
    criar.reset()
    setAberturasDaCriacao((total) => total + 1)
    setIsAddModalOpen(true)
  }
  const abrirEdicao = (budget: Orcamento) => {
    atualizar.reset()
    setEditingBudget(budget)
  }
  const abrirExclusao = (budget: Orcamento) => {
    remover.reset()
    setBudgetToDelete(budget)
  }

  const handleCreateBudget = (data: BudgetFormData) => criar.mutate(data)

  const handleUpdateBudget = (data: BudgetFormData) => {
    if (!editingBudget) return
    atualizar.mutate({ id: editingBudget.id, data })
  }

  const handleDelete = () => {
    if (!budgetToDelete) return
    remover.mutate(budgetToDelete.id)
  }

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-10">
      <div className="space-y-6">
        <PageHeader title="Orçamento" subtitle={busca ? mesPorExtensoDoMes(busca.mes) : undefined} />

        <ActionBar 
          leftContent={
            <>
              <LegendItem label="Gasto Realizado" colorClass="bg-secondary" />
              <LegendItem label="Planejado pendente" colorClass="bg-accent" />
              <LegendItem label="Acima do limite" colorClass="bg-error" />
            </>
          }
          rightContent={
            <button 
              onClick={abrirCriacao}
              disabled={!projetos}
              className="btn btn-secondary text-secondary-content rounded-xl px-6"
            >
              + Novo orçamento
            </button>
          }
        />
      </div>

      {/* Sem os projetos não dá para criar nem editar: avisa, em vez de só deixar o botão desabilitado. */}
      {projetosQuery.isError && (
        <p role="alert" className="-mt-6 flex flex-wrap items-center gap-2 text-sm text-error">
          Não foi possível carregar os projetos: {mensagemDeErro(projetosQuery.error)}
          <Button size="sm" variant="ghost" loading={projetosQuery.isFetching} onClick={() => void projetosQuery.refetch()}>
            Tentar de novo
          </Button>
        </p>
      )}

      {isError ? (
        <ErrorState
          title="Não foi possível carregar os orçamentos"
          message={mensagemDeErro(error)}
          retrying={isFetching}
          onRetry={() => void refetch()}
        />
      ) : isPending ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="skeleton h-72 w-full rounded-2xl" />
          <div className="skeleton h-72 w-full rounded-2xl" />
        </div>
      ) : budgets.length === 0 ? (
        <div className="flex items-center justify-center rounded-lg border border-dashed border-base-300 bg-base-200/50 py-10 text-sm text-base-content/50">
          Nenhum orçamento cadastrado.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {budgets.map((budget) => (
            <BudgetCard
              key={budget.id}
              title={budget.projeto}
              budgetAmount={budget.valorTotal}
              period={budget.periodo}
              realizedAmount={budget.realizado}
              plannedAmount={budget.planejado}
              availableAmount={budget.disponivel}
              revenues={budget.receitas}
              expenses={budget.despesas}
              balance={budget.saldo}
              hasWarning={budget.acimaDoLimite}
              onEdit={() => abrirEdicao(budget)}
              onDelete={() => abrirExclusao(budget)}
            />
          ))}
        </div>
      )}

      {/* Os modais não fecham enquanto salvam: o fim de um salvamento antigo fecharia o próximo aberto. */}
      {/* Modal de Criação */}
      <Modal 
        isOpen={isAddModalOpen} 
        onClose={() => setIsAddModalOpen(false)} 
        travado={criar.isPending}
        title="Novo Orçamento"
      >
        {projetos && (
          <BudgetForm 
            key={aberturasDaCriacao}
            projetos={projetos}
            onSubmit={handleCreateBudget} 
            onCancel={() => setIsAddModalOpen(false)} 
            isLoading={criar.isPending}
            error={criar.error ? mensagemDeErro(criar.error) : undefined}
          />
        )}
      </Modal>

      {/* Modal de Edição */}
      <Modal 
        isOpen={!!editingBudget} 
        travado={atualizar.isPending}
        onClose={() => setEditingBudget(null)} 
        title="Editar Orçamento"
      >
        {editingBudget && projetos && (
          <BudgetForm 
            projetos={projetos}
            initialData={{
              projetoId: String(editingBudget.projetoId),
              valorTotal: editingBudget.valorTotal.toString(),
              periodo: editingBudget.periodo
            }}
            onSubmit={handleUpdateBudget} 
            onCancel={() => setEditingBudget(null)} 
            isLoading={atualizar.isPending}
            error={atualizar.error ? mensagemDeErro(atualizar.error) : undefined}
          />
        )}
      </Modal>

      {/* Modal de Exclusão */}
      <Modal 
        isOpen={!!budgetToDelete} 
        onClose={() => setBudgetToDelete(null)} 
        travado={remover.isPending}
        title="Excluir Orçamento"
      >
        <div className="space-y-6 mt-4">
          <p className="text-base-content/80 text-lg">
            Tem certeza que deseja excluir o orçamento de <strong className="text-base-content">{budgetToDelete?.projeto}</strong>? 
            Esta ação não poderá ser desfeita.
          </p>
          
          {/* O erro fica no diálogo, que continua aberto: um toast ficaria atrás do fundo escurecido. */}
          {remover.error && (
            <p role="alert" className="text-sm text-error">
              {mensagemDeErro(remover.error)}
            </p>
          )}

          <div className="flex justify-end gap-3 mt-8">
            <button 
              className="btn btn-ghost" 
              onClick={() => setBudgetToDelete(null)}
              disabled={remover.isPending}
            >
              Cancelar
            </button>
            <button 
              className="btn btn-error text-error-content" 
              onClick={handleDelete}
              disabled={remover.isPending}
            >
              {remover.isPending ? 'Excluindo...' : 'Sim, excluir'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}