import { useState, type ChangeEvent, type FormEvent } from 'react'
import Button from '../../../components/buttons/button/index.tsx'
import IconButton from '../../../components/buttons/icon-button/index.tsx'
import Card from '../../../components/cards/card/index.tsx'
import { Modal } from '../../../components/modals/modal/index.tsx'
import { PageHeader } from '../../../components/layout/page-header/index.tsx'
import Select from '../../../components/inputs/select/index.tsx'
import TextField from '../../../components/inputs/text-field/index.tsx'
import Textarea from '../../../components/inputs/textarea/index.tsx'
import DataTable, { type DataTableColumn } from '../../../components/tables/data-table/index.tsx'
import StatusBadge, { type StatusBadgeColor } from '../../../components/badges/status-badge/index.tsx'
import { PencilIcon } from '../../../components/icons/pencil-icon/index.tsx'
import { TrashIcon } from '../../../components/icons/trash-icon/index.tsx'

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
  concluido: { label: 'Concluído', color: 'primary' },
}

const categoriaOptions = [
  { value: 'Educação', label: 'Educação' },
  { value: 'Esporte', label: 'Esporte' },
  { value: 'Arte e Cultura', label: 'Arte e Cultura' },
  { value: 'Tecnologia', label: 'Tecnologia' },
  { value: 'Saúde', label: 'Saúde' },
]

const statusOptions = Object.entries(statusConfig).map(([value, { label }]) => ({ value, label }))

// Mock local só para a tela funcionar antes de existir
// api/services/gestao/projetos. Trocar por uma query do TanStack Query
// (com queryOptions exportadas do service) quando o endpoint existir.
const projetosIniciais: Projeto[] = [
  {
    id: 1,
    nome: 'Reforço Escolar',
    categoria: 'Educação',
    status: 'ativo',
    coordenador: 'Ana Ferreira',
    dataInicio: '10/03/2026',
    beneficiarios: 3,
  },
  {
    id: 2,
    nome: 'Futsal Comunitário',
    categoria: 'Esporte',
    status: 'ativo',
    coordenador: 'Carlos Mendes',
    dataInicio: '15/01/2026',
    beneficiarios: 2,
  },
  {
    id: 3,
    nome: 'Oficina de Teatro',
    categoria: 'Arte e Cultura',
    status: 'planejamento',
    coordenador: 'Diana Souza',
    dataInicio: '01/09/2026',
    beneficiarios: 0,
  },
  {
    id: 4,
    nome: 'Inclusão Digital',
    categoria: 'Tecnologia',
    status: 'ativo',
    coordenador: 'Eduardo Lima',
    dataInicio: '02/02/2026',
    beneficiarios: 1,
  },
  {
    id: 5,
    nome: 'Saúde em Movimento',
    categoria: 'Saúde',
    status: 'concluido',
    coordenador: 'Fernanda Costa',
    dataInicio: '05/01/2026',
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

function obterMesAnoAtual(): string {
  const formatado = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date())
  return formatado.charAt(0).toUpperCase() + formatado.slice(1)
}

function GestaoProjetos() {
  const [projetos, setProjetos] = useState<Projeto[]>(projetosIniciais)
  const [modalAberto, setModalAberto] = useState(false)
  // null = modal em modo "criar"; com um id, o modal edita esse projeto.
  const [projetoEmEdicaoId, setProjetoEmEdicaoId] = useState<number | null>(null)
  const [form, setForm] = useState<ProjetoFormState>(formVazio)
  const [erros, setErros] = useState<Partial<Record<keyof ProjetoFormState, string>>>({})
  // Projeto marcado para exclusão; controla o modal de confirmação.
  const [projetoParaExcluir, setProjetoParaExcluir] = useState<Projeto | null>(null)

  const abrirModalCriacao = () => {
    setProjetoEmEdicaoId(null)
    setForm(formVazio)
    setErros({})
    setModalAberto(true)
  }

  const abrirModalEdicao = (projeto: Projeto) => {
    setProjetoEmEdicaoId(projeto.id)
    setForm({
      nome: projeto.nome,
      descricao: projeto.descricao ?? '',
      categoria: projeto.categoria,
      status: projeto.status,
      coordenador: projeto.coordenador,
      dataInicio: projeto.dataInicio,
    })
    setErros({})
    setModalAberto(true)
  }

  const fecharModal = () => setModalAberto(false)

  const abrirModalExclusao = (projeto: Projeto) => setProjetoParaExcluir(projeto)

  const fecharModalExclusao = () => setProjetoParaExcluir(null)

  const confirmarExclusao = () => {
    if (!projetoParaExcluir) return
    //trocar pelo DELETE de api/services/gestao/projetos quando existir.
    setProjetos((atual) => atual.filter((item) => item.id !== projetoParaExcluir.id))
    setProjetoParaExcluir(null)
  }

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

    const dadosDoFormulario = {
      nome: form.nome.trim(),
      categoria: form.categoria || 'Sem categoria',
      status: form.status,
      coordenador: form.coordenador.trim(),
      dataInicio: form.dataInicio,
      descricao: form.descricao.trim() || undefined,
    }

    if (projetoEmEdicaoId !== null) {
      //trocar pelo PUT/PATCH quando existir.
      setProjetos((atual) =>
        atual.map((projeto) => (projeto.id === projetoEmEdicaoId ? { ...projeto, ...dadosDoFormulario } : projeto)),
      )
    } else {
      //trocar pelo POST quando existir.
      const novoProjeto: Projeto = {
        id: Math.max(0, ...projetos.map((projeto) => projeto.id)) + 1,
        beneficiarios: 0,
        ...dadosDoFormulario,
      }
      setProjetos((atual) => [novoProjeto, ...atual])
    }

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
    { key: 'dataInicio', header: 'Início' },
    { key: 'beneficiarios', header: 'Benef.', align: 'center' },
    {
      key: 'acoes',
      header: '',
      align: 'right',
      render: (row) => (
        <div className="flex justify-end gap-1">
          <IconButton icon={<PencilIcon className="h-4 w-4" />} label={`Editar ${row.nome}`} onClick={() => abrirModalEdicao(row)} />
          <IconButton
            icon={<TrashIcon className="h-4 w-4" />}
            label={`Excluir ${row.nome}`}
            className="hover:text-error"
            onClick={() => abrirModalExclusao(row)}
          />
        </div>
      ),
    },
  ]

  return (
    <main className="flex flex-col gap-6">
      <div className="px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <PageHeader title="Projetos" subtitle={obterMesAnoAtual()} />

          <Button color="primary" onClick={abrirModalCriacao} className="self-start sm:self-auto">
            + Novo Projeto
          </Button>
        </div>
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
            <Button color="primary" size="sm" onClick={abrirModalCriacao}>
              + Novo Projeto
            </Button>
          }
        />
      </Card>

      <Modal
        isOpen={modalAberto}
        onClose={fecharModal}
        title={projetoEmEdicaoId === null ? 'Novo Projeto' : 'Editar Projeto'}
      >
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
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
              placeholder="DD/MM/AAAA"
              value={form.dataInicio}
              onChange={atualizarCampo('dataInicio')}
              error={erros.dataInicio}
            />
          </div>

          <div className="mt-2 flex gap-3">
            <Button type="submit" color="primary" className="flex-1">
              Salvar
            </Button>
            <Button type="button" variant="outline" className="flex-1" onClick={fecharModal}>
              Cancelar
            </Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={projetoParaExcluir !== null} onClose={fecharModalExclusao} title="Excluir Projeto">
        <div className="mt-4 space-y-6">
          <p className="text-base-content/80">
            Tem certeza que deseja excluir o projeto{' '}
            <strong className="text-base-content">{projetoParaExcluir?.nome}</strong>? Essa ação não pode ser
            desfeita.
          </p>

          <div className="mt-8 flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={fecharModalExclusao}>
              Cancelar
            </Button>
            <Button type="button" className="btn-error text-error-content" onClick={confirmarExclusao}>
              Sim, excluir
            </Button>
          </div>
        </div>
      </Modal>
    </main>
  )
}

export default GestaoProjetos