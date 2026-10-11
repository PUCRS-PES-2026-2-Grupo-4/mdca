import './styles.css'
import { PageHeader } from '../../../components/layout/page-header'
import Button from '../../../components/buttons/button/index.tsx'
import Card from '../../../components/cards/card/index.tsx'
import DataTable from '../../../components/tables/data-table/index.tsx'

const iniciais = (nome: string) => nome.trim().slice(0, 2).toUpperCase()

type Parceiro = {
  id: number
  nome: string
  recorrente: boolean
  tipo: string
  total: string
  contribuicoes: number
  ultima: string
  projetos: string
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
  return (
    <div className="p-8 max-w-7xl mx-auto space-y-10">
      <div className="space-y-6">
        <PageHeader title="Parceiros" />

        <Card
          title="Parceiros e doadores"
          actions={<Button size="sm">+ Novo Parceiro</Button>}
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
				<div className="text-success text-base-content/60">↻ recorrente</div>
			)}
			</div>
			</div>
                ),
              },
              { key: 'tipo', header: 'Tipo' },
              { key: 'total', header: 'Total contribuído', align: 'left' },
              { key: 'contribuicoes', header: 'Contribuições', align: 'left', render: (p: Parceiro) =>
		      ( <span className="text-success font-medium">{p.total}</span> ),
	      },
              { key: 'ultima', header: 'Última', align: 'left' },
              { key: 'projetos', header: 'Projetos' },
              { key: 'acao', header: '', render: () => 
		      <span className="text-success">▷</span> },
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
