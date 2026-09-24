import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { atualizarOrcamento } from '../../../api/services/financeiro/orcamentos/atualizar-orcamento.ts'
import { criarOrcamento } from '../../../api/services/financeiro/orcamentos/criar-orcamento.ts'
import { orcamentosQueryOptions } from '../../../api/services/financeiro/orcamentos/listar-orcamentos.ts'
import { removerOrcamento } from '../../../api/services/financeiro/orcamentos/remover-orcamento.ts'
import type { NovoOrcamento, Orcamento } from '../../../api/services/financeiro/orcamentos/types.ts'
import { BudgetCard } from './components/budget-card'
import { ActionBar } from '../../../components/layout/action-bar'
import { PageHeader } from '../../../components/layout/page-header'
import { LegendItem } from '../../../components/data-display/legend'
import { Modal } from '../../../components/modals/modal'
import { BudgetForm } from './components/budget-form'
import type { BudgetFormData } from './components/budget-form'

// Ids das opções do BudgetForm → nome do projeto.
const PROJETOS_DO_FORM: Record<string, string> = {
  '1': 'Reforço Escolar',
  '2': 'Futsal Comunitário',
  '3': 'Inclusão Digital',
  '4': 'Saúde em Movimento',
}

function paraNovoOrcamento(data: BudgetFormData): NovoOrcamento {
  return {
    projeto: PROJETOS_DO_FORM[data.projetoId] ?? `Projeto ${data.projetoId}`,
    valorTotal: Number(data.valorTotal),
    periodo: data.periodo,
  }
}

function idDoProjeto(projeto: string): string {
  return Object.keys(PROJETOS_DO_FORM).find((id) => PROJETOS_DO_FORM[id] === projeto) ?? ''
}

export default function FinanceiroOrcamento() {
  const queryClient = useQueryClient()
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [editingBudget, setEditingBudget] = useState<Orcamento | null>(null)
  const [budgetToDelete, setBudgetToDelete] = useState<Orcamento | null>(null)

  const { data: budgets = [] } = useQuery(orcamentosQueryOptions())

  // A Visão Geral mostra o uso dos orçamentos; o resumo dela também precisa ser recarregado.
  const invalidar = () => {
    queryClient.invalidateQueries({ queryKey: ['financeiro', 'orcamentos'] })
    queryClient.invalidateQueries({ queryKey: ['financeiro', 'lancamentos', 'resumo'] })
  }

  const criar = useMutation({
    mutationFn: (data: BudgetFormData) => criarOrcamento(paraNovoOrcamento(data)),
    onSuccess: () => {
      invalidar()
      setIsAddModalOpen(false)
    },
  })

  const atualizar = useMutation({
    mutationFn: ({ id, data }: { id: number; data: BudgetFormData }) =>
      atualizarOrcamento(id, paraNovoOrcamento(data)),
    onSuccess: () => {
      invalidar()
      setEditingBudget(null)
    },
  })

  const remover = useMutation({
    mutationFn: (id: number) => removerOrcamento(id),
    onSuccess: () => {
      invalidar()
      setBudgetToDelete(null)
    },
  })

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
        <PageHeader title="Orçamento" subtitle="Agosto 2026" />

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
              onClick={() => setIsAddModalOpen(true)}
              className="btn btn-secondary text-secondary-content rounded-xl px-6"
            >
              + Novo orçamento
            </button>
          }
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {budgets.map((budget) => (
          <BudgetCard 
            key={budget.id} 
            {...budget} 
            onEdit={() => setEditingBudget(budget)}
            onDelete={() => setBudgetToDelete(budget)} 
          />
        ))}
      </div>

      {/* Modal de Criação */}
      <Modal 
        isOpen={isAddModalOpen} 
        onClose={() => setIsAddModalOpen(false)} 
        title="Novo Orçamento"
      >
        <BudgetForm 
          onSubmit={handleCreateBudget} 
          onCancel={() => setIsAddModalOpen(false)} 
          isLoading={criar.isPending}
        />
      </Modal>

      {/* Modal de Edição */}
      <Modal 
        isOpen={!!editingBudget} 
        onClose={() => setEditingBudget(null)} 
        title="Editar Orçamento"
      >
        {editingBudget && (
          <BudgetForm 
            initialData={{
              projetoId: idDoProjeto(editingBudget.title),
              valorTotal: editingBudget.budgetAmount.toString(),
              periodo: editingBudget.period
            }}
            onSubmit={handleUpdateBudget} 
            onCancel={() => setEditingBudget(null)} 
            isLoading={atualizar.isPending}
          />
        )}
      </Modal>

      {/* Modal de Exclusão */}
      <Modal 
        isOpen={!!budgetToDelete} 
        onClose={() => setBudgetToDelete(null)} 
        title="Excluir Orçamento"
      >
        <div className="space-y-6 mt-4">
          <p className="text-base-content/80 text-lg">
            Tem certeza que deseja excluir o orçamento de <strong className="text-base-content">{budgetToDelete?.title}</strong>? 
            Esta ação não poderá ser desfeita.
          </p>
          
          <div className="flex justify-end gap-3 mt-8">
            <button 
              className="btn btn-ghost" 
              onClick={() => setBudgetToDelete(null)}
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