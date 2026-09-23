import { useState } from 'react'
import { BudgetCard } from './components/budget-card'
import { ActionBar } from '../../../components/layout/action-bar'
import { PageHeader } from '../../../components/layout/page-header'
import { LegendItem } from '../../../components/data-display/legend'
import { Modal } from '../../../components/modals/modal'
import { BudgetForm } from './components/budget-form'
import type { BudgetFormData } from './components/budget-form'

// Dados mockados baseados no Figma
const initialBudgets = [
  {
    id: 1,
    title: 'Reforço Escolar',
    budgetAmount: 50000,
    period: 'Mensal',
    realizedAmount: 0,
    plannedAmount: 10100,
    availableAmount: 50000,
    revenues: 48000,
    expenses: 0,
    balance: 48000,
  },
  {
    id: 2,
    title: 'Futsal Comunitário',
    budgetAmount: 30000,
    period: 'Mensal',
    realizedAmount: 0,
    plannedAmount: 3200,
    availableAmount: 30000,
    revenues: 42000,
    expenses: 0,
    balance: 42000,
  },
  {
    id: 3,
    title: 'Inclusão Digital',
    budgetAmount: 40000,
    period: 'Mensal',
    realizedAmount: 37000,
    plannedAmount: 0,
    availableAmount: 3000,
    revenues: 30000,
    expenses: 37000,
    balance: -7000,
    hasWarning: true,
  },
  {
    id: 4,
    title: 'Saúde em Movimento',
    budgetAmount: 25000,
    period: 'Mensal',
    realizedAmount: 0,
    plannedAmount: 0,
    availableAmount: 25000,
    revenues: 0,
    expenses: 0,
    balance: 0,
  }
]

export default function FinanceiroOrcamento() {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [editingBudget, setEditingBudget] = useState<typeof initialBudgets[0] | null>(null)
  
  // 1. Faltava este estado para controlar o modal de deleção
  const [budgetToDelete, setBudgetToDelete] = useState<typeof initialBudgets[0] | null>(null)
  
  const [budgets, setBudgets] = useState(initialBudgets)

  // Funções mockadas que atualizam o estado local (simulando o backend)
  const handleCreateBudget = async (data: BudgetFormData) => {
    console.log('Criar orçamento mockado:', data)
    
    // Cria um item falso para aparecer na tela imediatamente
    const newBudget = {
      id: Date.now(), 
      title: `Projeto Selecionado (${data.projetoId})`,
      budgetAmount: Number(data.valorTotal),
      period: data.periodo,
      realizedAmount: 0,
      plannedAmount: 0,
      availableAmount: Number(data.valorTotal),
      revenues: 0,
      expenses: 0,
      balance: 0,
    }
    
    setBudgets((prev) => [...prev, newBudget])
    setIsAddModalOpen(false)
  }

  const handleDeleteMockado = () => {
    if (!budgetToDelete) return

    setBudgets((prevBudgets) => 
      prevBudgets.filter((budget) => budget.id !== budgetToDelete.id)
    )
    
    setBudgetToDelete(null)
  }
  
  const handleUpdateBudget = async (data: BudgetFormData) => {
    if (!editingBudget) return
    console.log('Atualizar orçamento mockado:', editingBudget.id, data)
    
    // Atualiza o card específico no array local
    setBudgets((prev) => 
      prev.map(budget => budget.id === editingBudget.id ? {
        ...budget,
        budgetAmount: Number(data.valorTotal),
        period: data.periodo,
        // Recalcula o disponível mockado
        availableAmount: Number(data.valorTotal) - budget.realizedAmount
      } : budget)
    )
    
    setEditingBudget(null)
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
              projetoId: editingBudget.id.toString(),
              valorTotal: editingBudget.budgetAmount.toString(),
              periodo: editingBudget.period
            }}
            onSubmit={handleUpdateBudget} 
            onCancel={() => setEditingBudget(null)} 
          />
        )}
      </Modal>

      {/* 2. Faltava renderizar o Modal de Exclusão aqui */}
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
              onClick={handleDeleteMockado}
            >
              Sim, excluir
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}