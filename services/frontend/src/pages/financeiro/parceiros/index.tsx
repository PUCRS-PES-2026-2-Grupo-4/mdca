import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import './styles.css'
import { invalidarFinanceiro } from '../../../api/services/financeiro/invalidar.ts'
import { criarParceiro } from '../../../api/services/financeiro/parceiros/criar-parceiro.ts'
import type { NovoParceiro, Parceiro } from '../../../api/services/financeiro/parceiros/types.ts'
import { useToast } from '../../../components/feedback/toast/toast-context.ts'
import { PageHeader } from '../../../components/layout/page-header'
import Card from '../../../components/cards/card/index.tsx'
import DataTable from '../../../components/tables/data-table/index.tsx'

const iniciais = (nome: string) => nome.trim().slice(0, 2).toUpperCase()

type ParceiroFormData = {
  nome: string
  tipo: string
  recorrente: boolean
  projetos: string
}

function paraNovoParceiro(data: ParceiroFormData): NovoParceiro {
  return {
    nome: data.nome.trim(),
    tipo: data.tipo,
    recorrente: data.recorrente,
    projetos: data.projetos,
  }
}

const PARCEIROS: Parceiro[] = [
  {
    id: 1,
    nome: 'Parceiro A',
    recorrente: true,
    tipo: 'Empresa',
    total: 'R$ 15.000',
    contribuicoes: 1,
    ultima: '20/08/2026',
    projetos: 'Reforço Escolar',
  },
  {
    id: 2,
    nome: 'Igreja São José',
    recorrente: true,
    tipo: 'Igreja',
    total: 'R$ 1.200',
    contribuicoes: 1,
    ultima: '05/08/2026',
    projetos: 'Geral',
  },
]

function FinanceiroParceiros() {
  const queryClient = useQueryClient()
  const [, setIsAddModalOpen] = useState(false)
  const { showToast } = useToast()

  const invalidar = () => invalidarFinanceiro(queryClient)

  const criar = useMutation({
    mutationFn: (data: ParceiroFormData) => criarParceiro(paraNovoParceiro(data)),
    onSuccess: async () => {
      await invalidar()
      setIsAddModalOpen(false)
      showToast('Parceiro criado.')
    },
  })

  const abrirCriacao = () => {
    criar.reset()
    setIsAddModalOpen(true)
  }

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-10">
      <div className="space-y-6">
        <PageHeader title="Parceiros" />
        <Card
          title="Parceiros e doadores"
          actions={
            <button
              onClick={abrirCriacao}
              className="btn btn-secondary text-secondary-content rounded-xl px-6"
            >
              + Novo Parceiro
            </button>
          }
        >
          <DataTable
            columns={[
              {
                key: 'nome',
                header: 'Parceiro',
                sortable: true,
                render: (p: Parceiro) => (
                  <div className="flex items-center gap-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
                      {iniciais(p.nome)}
                    </span>
                    <div>
                      <div className="font-medium">{p.nome}</div>
                      {p.recorrente && (
                        <div className="text-xs text-success">↻ recorrente</div>
                      )}
                    </div>
                  </div>
                ),
              },
              { key: 'tipo', header: 'Tipo' },
              {
                key: 'total',
                header: 'Total contribuído',
                align: 'left',
                render: (p: Parceiro) => (
                  <span className="text-success font-medium">{p.total}</span>
                ),
              },
              { key: 'contribuicoes', header: 'Contribuições', align: 'left' },
              { key: 'ultima', header: 'Última', align: 'left' },
              { key: 'projetos', header: 'Projetos' },
              {
                key: 'acao',
                header: '',
                render: () => <span className="text-success">▷</span>,
              },
            ]}
            rows={PARCEIROS}
            getRowId={(p) => p.id}
            zebra
          />
        </Card>
      </div>
    </div>
  )
}

export default FinanceiroParceiros
