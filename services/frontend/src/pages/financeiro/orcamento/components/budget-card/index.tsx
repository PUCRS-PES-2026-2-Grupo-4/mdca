import { PencilIcon } from '../../../../../components/icons/pencil-icon'
import { TrashIcon } from '../../../../../components/icons/trash-icon'
interface BudgetCardProps {
  title: string
  budgetAmount: number
  period: string
  realizedAmount: number
  plannedAmount: number
  availableAmount: number
  revenues: number
  expenses: number
  balance: number
  hasWarning?: boolean
  onEdit?: () => void
  onDelete?: () => void
}

const formatCurrency = (val: number) => 
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 }).format(val)

export function BudgetCard({
  title,
  budgetAmount,
  period,
  realizedAmount,
  plannedAmount,
  availableAmount,
  revenues,
  expenses,
  balance,
  hasWarning,
  onEdit,
  onDelete
}: BudgetCardProps) {
  // Cálculo percentual para a barra de progresso (limitado a 100% no total)
  const realizedPct = Math.min(100, (realizedAmount / budgetAmount) * 100)
  const plannedPct = Math.min(100 - realizedPct, (plannedAmount / budgetAmount) * 100)

  return (
    <div className="card bg-base-200 border border-base-300 w-full rounded-2xl overflow-hidden flex flex-col">
      <div className="p-6 space-y-6 flex-1">
        {/* Cabeçalho do Card */}
        <div className="flex justify-between items-start">
          <div>
            <div className="flex items-center gap-3">
              <h3 className="text-lg font-medium text-base-content">{title}</h3>
              {hasWarning && (
                <span className="badge badge-warning badge-sm bg-warning/10 text-warning border-none">
                  Atenção
                </span>
              )}
            </div>
            <p className="text-sm text-base-content/60 mt-1">
              Orçamento fixo: {formatCurrency(budgetAmount)} · {period}
            </p>
          </div>
         {/* Grupo de botões de ação */}
          <div className="flex items-center gap-1">
            <button 
              onClick={onEdit}
              className="btn btn-ghost btn-sm btn-square rounded-md text-base-content/50 hover:text-base-content"
              title="Editar orçamento"
            >
              <PencilIcon />
            </button>
            <button 
              onClick={onDelete}
              className="btn btn-ghost btn-sm btn-square rounded-md text-base-content/50 hover:text-error hover:bg-error/10"
              title="Excluir orçamento"
            >
              <TrashIcon />
            </button>
          </div>
        </div>
        
        {/* Barra de Progresso */}
        <div className="space-y-4">
          <div className="h-2 w-full flex bg-base-300 rounded-full overflow-hidden">
            <div className="bg-secondary" style={{ width: `${realizedPct}%` }}></div>
            <div className="bg-accent" style={{ width: `${plannedPct}%` }}></div>
          </div>
          
          {/* Legenda de Valores da Barra */}
          <div className="flex justify-between items-end text-sm">
            <div>
              <div className="flex items-center gap-1.5 text-base-content">
                <div className="w-2 h-2 rounded-full bg-secondary"></div>
                <span className="font-medium">{formatCurrency(realizedAmount)}</span>
              </div>
              <div className="text-xs text-base-content/50 ml-3.5">Realizado</div>
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-base-content">
                <div className="w-2 h-2 rounded-full bg-accent"></div>
                <span className="font-medium">{formatCurrency(plannedAmount)}</span>
              </div>
              <div className="text-xs text-base-content/50 ml-3.5">Planejado</div>
            </div>
            <div className="text-right">
              <div className="font-medium text-base-content">{formatCurrency(availableAmount)}</div>
              <div className="text-xs text-base-content/50">Disponível</div>
            </div>
          </div>
        </div>
        
        <div className="h-px w-full bg-base-300"></div>
        
        {/* Resumo Financeiro */}
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div>
            <p className="text-base-content/60 text-xs mb-1">Receitas</p>
            <p className="text-secondary font-medium">+{formatCurrency(revenues)}</p>
          </div>
          <div>
            <p className="text-base-content/60 text-xs mb-1">Despesas</p>
            <p className="text-error font-medium">-{formatCurrency(expenses)}</p>
          </div>
          <div>
            <p className="text-base-content/60 text-xs mb-1">Saldo</p>
            <p className={`font-medium ${balance >= 0 ? "text-secondary" : "text-error"}`}>
              {balance >= 0 ? '+' : ''}{formatCurrency(balance)}
            </p>
          </div>
        </div>
      </div>
      
      {/* Botão de Rodapé */}
      <button className="w-full py-3 bg-base-300/30 hover:bg-base-300/60 text-xs font-medium text-base-content/70 transition-colors flex items-center justify-center gap-2 border-t border-base-300">
        <svg className="size-3" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 5.5L7 9l3.5-3.5" /></svg>
        Ver detalhes por categoria
      </button>
    </div>
  )
}