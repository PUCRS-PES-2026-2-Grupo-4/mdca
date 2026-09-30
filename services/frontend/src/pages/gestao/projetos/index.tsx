import { useState, type ChangeEvent, type FormEvent } from 'react'
import Button from '../../../components/buttons/button/index.tsx'
import IconButton from '../../../components/buttons/icon-button/index.tsx'
import Card from '../../../components/cards/card/index.tsx'
import { Modal } from '../../../components/modals/modal/index.tsx'
import { PageHeader } from '../../../components/layout/page-header/index.tsx'
import Select from '../../../components/inputs/select/index.tsx'
import TextField from '../../../components/inputs/text-field/index.tsx'
import DataTable, { type DataTableColumn } from '../../../components/tables/data-table/index.tsx'
import { PencilIcon } from '../../../components/icons/pencil-icon/index.tsx'
import { TrashIcon } from '../../../components/icons/trash-icon/index.tsx'
import { useTheme } from '../../../lib/use-theme.ts'
import { ActionBar } from '../../../components/layout/action-bar/index.tsx'
import ThemeToggle from '../../../components/toggles/theme-toggle/index.tsx'

type Financiador = {
  cnpj: string
  nome: string
}

const financiadoresDisponiveis: Financiador[] = [
  { cnpj: '11.111.111/0001-11', nome: 'Instituto Apoiar' },
  { cnpj: '22.222.222/0001-22', nome: 'Fundação Crescer' },
  { cnpj: '33.333.333/0001-33', nome: 'Amigos da Comunidade' },
]

function obterNomeFinanciador(cnpj?: string): string | undefined {
  if (!cnpj) return undefined
  return financiadoresDisponiveis.find((financiador) => financiador.cnpj === cnpj)?.nome
}

// Placeholder visual único para qualquer célula sem valor
function celulaOuPlaceholder(valor?: string) {
  return valor ? valor : <span className="text-base-content/40">—</span>
}

type Projeto = {
  id: number
  nome: string
  tipo: string
  dataInicio: string
  dataFim?: string
  financiadorCnpj?: string
  educandos: number
}

const tipoOptions = [
  { value: 'Projeto', label: 'Projeto' },
  { value: 'Programas', label: 'Programas' },
  { value: 'Serviços públicos', label: 'Serviços públicos' }
]

const financiadorOptions = financiadoresDisponiveis.map((financiador) => ({
  value: financiador.cnpj,
  label: financiador.nome,
}))

// Mock local só para a tela funcionar antes de existir
const projetosIniciais: Projeto[] = [
  {
    id: 1,
    nome: 'Reforço Escolar',
    tipo: 'Serviços públicos',
    dataInicio: '10/03/2026',
    dataFim: '20/12/2026',
    financiadorCnpj: '11.111.111/0001-11',
    educandos: 3,
  },
  {
    id: 2,
    nome: 'Futsal Comunitário',
    tipo: 'Projeto',
    dataInicio: '15/01/2026',
    dataFim: '15/12/2026',
    financiadorCnpj: '22.222.222/0001-22',
    educandos: 2,
  },
  {
    id: 3,
    nome: 'Oficina de Teatro',
    tipo: 'Projeto',
    dataInicio: '01/09/2026',
    dataFim: '01/03/2027',
    financiadorCnpj: '33.333.333/0001-33',
    educandos: 0,
  },
  {
    id: 4,
    nome: 'Inclusão Digital',
    tipo: 'Serviços públicos',
    dataInicio: '02/02/2026',
    dataFim: '02/02/2027',
    financiadorCnpj: '11.111.111/0001-11',
    educandos: 1,
  },
  {
    id: 5,
    nome: 'Saúde em Movimento',
    tipo: 'Programas',
    dataInicio: '05/01/2026',
    dataFim: '05/07/2026',
    financiadorCnpj: '22.222.222/0001-22',
    educandos: 0,
  },
]

type ProjetoFormState = {
  nome: string
  tipo: string
  dataInicio: string
  dataFim: string
  financiadorCnpj: string
}

const formVazio: ProjetoFormState = {
  nome: '',
  tipo: '',
  dataInicio: '',
  dataFim: '',
  financiadorCnpj: '',
}

function obterMesAnoAtual(): string {
  const formatado = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date())
  return formatado.charAt(0).toUpperCase() + formatado.slice(1)
}

function GestaoProjetos() {
  const [theme, setTheme] = useTheme()
  const [projetos, setProjetos] = useState<Projeto[]>(projetosIniciais)
  const [modalAberto, setModalAberto] = useState(false)
  const [projetoEmEdicaoId, setProjetoEmEdicaoId] = useState<number | null>(null)
  const [form, setForm] = useState<ProjetoFormState>(formVazio)
  const [erros, setErros] = useState<Partial<Record<keyof ProjetoFormState, string>>>({})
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
      tipo: projeto.tipo,
      dataInicio: projeto.dataInicio,
      dataFim: projeto.dataFim ?? '',
      financiadorCnpj: projeto.financiadorCnpj ?? '',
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
    if (!form.nome.trim()) novosErros.nome = 'Informe o nome do projeto.'
    if (!form.dataInicio) novosErros.dataInicio = 'Informe a data de início.'
    setErros(novosErros)
    return Object.keys(novosErros).length === 0
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!validar()) return

    const dadosDoFormulario = {
      nome: form.nome.trim(),
      tipo: form.tipo,
      dataInicio: form.dataInicio,
      dataFim: form.dataFim || undefined,
      financiadorCnpj: form.financiadorCnpj || undefined,
    }

    if (projetoEmEdicaoId !== null) {
      //trocar pelo PUT/PATCH de api/services/gestao/projetos quando existir.
      setProjetos((atual) =>
        atual.map((projeto) => (projeto.id === projetoEmEdicaoId ? { ...projeto, ...dadosDoFormulario } : projeto)),
      )
    } else {
      //trocar pelo POST de api/services/gestao/projetos quando existir.
      const novoProjeto: Projeto = {
        id: Math.max(0, ...projetos.map((projeto) => projeto.id)) + 1,
        educandos: 0,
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
    { key: 'tipo', header: 'Tipo', render: (row) => celulaOuPlaceholder(row.tipo) },
    {
      key: 'financiador',
      header: 'Financiador',
      render: (row) => celulaOuPlaceholder(obterNomeFinanciador(row.financiadorCnpj)),
    },
    { key: 'dataInicio', header: 'Início' },
    {
      key: 'dataFim',
      header: 'Fim',
      render: (row) => celulaOuPlaceholder(row.dataFim),
    },
    { key: 'educandos', header: 'Educ.', align: 'center' },
    {
      key: 'acoes',
      header: '',
      align: 'right',
      render: (row) => (
        <div className="flex justify-end gap-1">
          <IconButton
            icon={<PencilIcon className="h-4 w-4" />}
            label={`Editar ${row.nome}`}
            onClick={() => abrirModalEdicao(row)}
          />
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
    <main className="min-h-screen space-y-5 bg-base-100 px-4 py-6 sm:px-6">
      {/* <header className="flex items-start justify-between"> */}
      <header>
        <PageHeader title="Projetos" subtitle={obterMesAnoAtual()} />
        <ActionBar leftContent={
          <></>
        }
        rightContent={
          <>
          <ThemeToggle theme={theme} onChange={setTheme} />
          <Button color="primary" onClick={abrirModalCriacao} className="self-start sm:self-auto">
            + Novo Projeto
          </Button>
          </>

        }/>
      </header>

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
            label="Nome do projeto *"
            placeholder="Nome do projeto"
            value={form.nome}
            onChange={atualizarCampo('nome')}
            error={erros.nome}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select label="Tipo" placeholder="Selecione" options={tipoOptions} value={form.tipo} onChange={atualizarCampo('tipo')} />
            <Select
              label="Financiador"
              placeholder="Nenhum"
              options={financiadorOptions}
              value={form.financiadorCnpj}
              onChange={atualizarCampo('financiadorCnpj')}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="Data de início *"
              placeholder="DD/MM/AAAA"
              value={form.dataInicio}
              onChange={atualizarCampo('dataInicio')}
              error={erros.dataInicio}
            />
            <TextField
              label="Data de fim"
              placeholder="DD/MM/AAAA"
              value={form.dataFim}
              onChange={atualizarCampo('dataFim')}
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