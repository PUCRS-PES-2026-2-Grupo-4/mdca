import { useState, type ChangeEvent, type FormEvent } from 'react'
import Button from '../../../components/buttons/button/index.tsx'
import IconButton from '../../../components/buttons/icon-button/index.tsx'
import Card from '../../../components/cards/card/index.tsx'
//import Modal from '../../../components/modals/modal/index.tsx'
import Select from '../../../components/inputs/select/index.tsx'
import TextField from '../../../components/inputs/text-field/index.tsx'
import Textarea from '../../../components/inputs/textarea/index.tsx'
import DataTable, { type DataTableColumn } from '../../../components/tables/data-table/index.tsx'
import StatusBadge, { type StatusBadgeColor } from '../../../components/badges/status-badge/index.tsx'

const dateFormatter = new Intl.DateTimeFormat('pt-BR')
const monthYearFormatter = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' })

/**
 * Formata uma data para `dd/mm/aaaa`. Para strings no formato `aaaa-mm-dd`
 * (o que vem de `<input type="date">`), formata direto os componentes para
 * não sofrer o deslocamento de fuso horário do `new Date('aaaa-mm-dd')`.
 */
function formatDate(value: string | Date): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-')
    return `${day}/${month}/${year}`
  }

  const date = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(date.getTime())) return '—'
  return dateFormatter.format(date)
}

/** Ex.: `formatMonthYear()` -> "Setembro 2026". */
function formatMonthYear(value: string | Date = new Date()): string {
  const date = typeof value === 'string' ? new Date(value) : value
  const formatted = monthYearFormatter.format(date)
  return formatted.charAt(0).toUpperCase() + formatted.slice(1)
}
// `status`, `descricao` e `coordenador` ainda não existem na tabela `projeto`
// do create_tables.sql (que só tem nome, data_inicio, data_fim, tipo,
// financiador_cnpj). Mantidos aqui para bater com o layout aprovado;
// alinhar com o backend quando o endpoint de projetos existir.
type StatusProjeto = 'planejamento' | 'ativo' | 'concluido'

type Projeto = {
  id: number
  nome: string
  categoria: string
  status: StatusProjeto
  coordenador: string
  dataInicio: string
  beneficiarios: number
  descricao?: string
}

const statusConfig: Record<StatusProjeto, { label: string; color: StatusBadgeColor }> = {
  planejamento: { label: 'Planejamento', color: 'info' },
  ativo: { label: 'Ativo', color: 'success' },
  concluido: { label: 'Concluído', color: 'neutral' },
}

const categoriaOptions = [
  { value: 'Educação', label: 'Educação' },
  { value: 'Esporte', label: 'Esporte' },
  { value: 'Arte e Cultura', label: 'Arte e Cultura' },
  { value: 'Tecnologia', label: 'Tecnologia' },
  { value: 'Saúde', label: 'Saúde' },
]

const statusOptions = Object.entries(statusConfig).map(([value, { label }]) => ({ value, label }))

// Mock local só para a tela funcionar
const projetosIniciais: Projeto[] = [
  {
    id: 1,
    nome: 'Reforço Escolar',
    categoria: 'Educação',
    status: 'ativo',
    coordenador: 'Ana Ferreira',
    dataInicio: '2026-03-10',
    beneficiarios: 3,
  },
  {
    id: 2,
    nome: 'Futsal Comunitário',
    categoria: 'Esporte',
    status: 'ativo',
    coordenador: 'Carlos Mendes',
    dataInicio: '2026-01-15',
    beneficiarios: 2,
  },
  {
    id: 3,
    nome: 'Oficina de Teatro',
    categoria: 'Arte e Cultura',
    status: 'planejamento',
    coordenador: 'Diana Souza',
    dataInicio: '2026-09-01',
    beneficiarios: 0,
  },
  {
    id: 4,
    nome: 'Inclusão Digital',
    categoria: 'Tecnologia',
    status: 'ativo',
    coordenador: 'Eduardo Lima',
    dataInicio: '2026-02-02',
    beneficiarios: 1,
  },
  {
    id: 5,
    nome: 'Saúde em Movimento',
    categoria: 'Saúde',
    status: 'concluido',
    coordenador: 'Fernanda Costa',
    dataInicio: '2026-01-05',
    beneficiarios: 0,
  },
]

type ProjetoFormState = {
  nome: string
  descricao: string
  categoria: string
  status: StatusProjeto
  coordenador: string
  dataInicio: string
}

const formVazio: ProjetoFormState = {
  nome: '',
  descricao: '',
  categoria: '',
  status: 'ativo',
  coordenador: '',
  dataInicio: '',
}

const editIcon = (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M12 20h9" strokeLinecap="round" />
    <path d="M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4L16.5 3.5z" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

function GestaoProjetos() {
  const [projetos, setProjetos] = useState<Projeto[]>(projetosIniciais)
  const [modalAberto, setModalAberto] = useState(false)
  const [form, setForm] = useState<ProjetoFormState>(formVazio)
  const [erros, setErros] = useState<Partial<Record<keyof ProjetoFormState, string>>>({})

  const abrirModal = () => {
    setForm(formVazio)
    setErros({})
    setModalAberto(true)
  }

  const fecharModal = () => setModalAberto(false)

  function atualizarCampo<K extends keyof ProjetoFormState>(campo: K) {
    return (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const valor = event.target.value as ProjetoFormState[K]
      setForm((atual) => ({ ...atual, [campo]: valor }))
    }
  }

  const validar = (): boolean => {
    const novosErros: Partial<Record<keyof ProjetoFormState, string>> = {}
    if (!form.nome.trim()) novosErros.nome = 'Informe o título do projeto.'
    if (!form.coordenador.trim()) novosErros.coordenador = 'Informe o coordenador.'
    if (!form.dataInicio) novosErros.dataInicio = 'Informe a data de início.'
    setErros(novosErros)
    return Object.keys(novosErros).length === 0
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!validar()) return

    //trocar pelo POST depois
    const novoProjeto: Projeto = {
      id: Math.max(0, ...projetos.map((projeto) => projeto.id)) + 1,
      nome: form.nome.trim(),
      categoria: form.categoria || 'Sem categoria',
      status: form.status,
      coordenador: form.coordenador.trim(),
      dataInicio: form.dataInicio,
      beneficiarios: 0,
      descricao: form.descricao.trim() || undefined,
    }

    setProjetos((atual) => [novoProjeto, ...atual])
    setModalAberto(false)
  }

  const columns: DataTableColumn<Projeto>[] = [
    {
      key: 'nome',
      header: 'Título',
      render: (row) => <span className="font-semibold">{row.nome}</span>,
    },
    { key: 'categoria', header: 'Categoria' },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge label={statusConfig[row.status].label} color={statusConfig[row.status].color} />,
    },
    { key: 'coordenador', header: 'Coord.' },
    {
      key: 'dataInicio',
      header: 'Início',
      render: (row) => formatDate(row.dataInicio),
    },
    { key: 'beneficiarios', header: 'Benef.', align: 'center' },
    {
      key: 'acoes',
      header: '',
      align: 'right',
      render: (row) => (
        <IconButton
          icon={editIcon}
          label={`Editar ${row.nome}`}
          onClick={() => {
            //abrir o modal
          }}
        />
      ),
    },
  ]

  return (
    <main className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl">Projetos</h1>
          <p className="text-base-content/60">{formatMonthYear()}</p>
        </div>
        <Button color="primary" onClick={abrirModal}>
          + Novo Projeto
        </Button>
      </div>

      <Card
        title={<span className="text-sm font-semibold uppercase tracking-wide">Todos os projetos</span>}
        actions={<span className="text-sm text-base-content/60">{projetos.length} projetos</span>}
      >
        <DataTable
          columns={columns}
          rows={projetos}
          getRowId={(row) => row.id}
          emptyMessage="Nenhum projeto cadastrado ainda."
          emptyAction={
            <Button color="primary" size="sm" onClick={abrirModal}>
              + Novo Projeto
            </Button>
          }
        />
      </Card>

      <Modal
        open={modalAberto}
        onClose={fecharModal}
        title="Novo Projeto"
        actions={
          <>
            <Button type="submit" form="form-novo-projeto" color="primary">
              Salvar
            </Button>
            <Button type="button" variant="outline" onClick={fecharModal}>
              Cancelar
            </Button>
          </>
        }
      >
        <form id="form-novo-projeto" className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <TextField
            label="Título *"
            placeholder="Nome do projeto"
            value={form.nome}
            onChange={atualizarCampo('nome')}
            error={erros.nome}
          />
          <Textarea
            label="Descrição"
            placeholder="Descreva o projeto..."
            value={form.descricao}
            onChange={atualizarCampo('descricao')}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Categoria"
              placeholder="Selecione"
              options={categoriaOptions}
              value={form.categoria}
              onChange={atualizarCampo('categoria')}
            />
            <Select label="Status" options={statusOptions} value={form.status} onChange={atualizarCampo('status')} />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="Coordenador *"
              placeholder="Nome do responsável"
              value={form.coordenador}
              onChange={atualizarCampo('coordenador')}
              error={erros.coordenador}
            />
            <TextField
              label="Data de início *"
              type="date"
              value={form.dataInicio}
              onChange={atualizarCampo('dataInicio')}
              error={erros.dataInicio}
            />
          </div>
        </form>
      </Modal>
    </main>
  )
}

export default GestaoProjetos