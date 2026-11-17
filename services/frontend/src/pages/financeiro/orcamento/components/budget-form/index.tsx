import type { FormEvent } from 'react'

export interface BudgetFormData {
  projetoId: string
  valorTotal: string
  periodo: string
}

interface BudgetFormProps {
  /** Projetos que o select oferece, vindos da API. */
  projetos: { id: number; nome: string }[]
  initialData?: BudgetFormData
  onSubmit: (data: BudgetFormData) => void
  onCancel: () => void
  isLoading?: boolean
  /** Mensagem do backend quando o salvamento é recusado; o formulário continua aberto. */
  error?: string
}

export function BudgetForm({ projetos, initialData, onSubmit, onCancel, isLoading, error }: BudgetFormProps) {
  // `onSubmit` em vez de `action`: a action do React limpa os campos ao terminar, e quando o
  // backend recusa o salvamento os dados precisam continuar na tela para corrigir.
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const data: BudgetFormData = {
      projetoId: formData.get('projetoId') as string,
      valorTotal: formData.get('valorTotal') as string,
      periodo: formData.get('periodo') as string,
    }
    onSubmit(data)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Campo: Projeto (Select) */}
      <fieldset className="fieldset">
        <label className="fieldset-label text-base-content font-medium">Projeto</label>
        <select 
          name="projetoId"
          className="select select-bordered w-full bg-base-100"
          defaultValue={initialData?.projetoId || ""}
          required
        >
          <option value="" disabled>Selecione um projeto</option>
          {projetos.map((projeto) => (
            <option key={projeto.id} value={projeto.id}>{projeto.nome}</option>
          ))}
        </select>
      </fieldset>

      {/* Campo: Valor Total */}
      <fieldset className="fieldset">
        <label className="fieldset-label text-base-content font-medium">Valor Total (R$)</label>
        <input 
          name="valorTotal"
          type="number" 
          step="0.01"
          className="input input-bordered w-full bg-base-100"
          placeholder="Ex: 50000.00"
          defaultValue={initialData?.valorTotal || ""}
          required
        />
      </fieldset>

      {/* Campo: Período */}
      <fieldset className="fieldset">
        <label className="fieldset-label text-base-content font-medium">Período</label>
        <select 
          name="periodo"
          className="select select-bordered w-full bg-base-100"
          defaultValue={initialData?.periodo || "Mensal"}
          required
        >
          <option value="Mensal">Mensal</option>
          <option value="Semestral">Semestral</option>
          <option value="Anual">Anual</option>
        </select>
      </fieldset>

      {error && (
        <p role="alert" className="text-sm text-error">
          {error}
        </p>
      )}

      {/* Ações */}
      <div className="flex justify-end gap-3 mt-8">
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={isLoading}>
          Cancelar
        </button>
        <button type="submit" className="btn btn-secondary text-secondary-content" disabled={isLoading}>
          {isLoading ? 'Salvando...' : 'Salvar Orçamento'}
        </button>
      </div>
    </form>
  )
}