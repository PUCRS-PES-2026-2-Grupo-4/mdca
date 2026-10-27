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
import ThemeToggle from '../../../components/toggles/theme-toggle/index.tsx'
import { useTheme } from '../../../lib/use-theme.ts'
import { ActionBar } from '../../../components/layout/action-bar/index.tsx'
import SearchField from '../../../components/inputs/search-field/index.tsx'

// Modelagem pelo create_tables.sql:
// - `atividade` tem `id`, `titulo`, `data_hora` e `projeto_id` — o vínculo
//   com `projeto` NÃO é obrigatório (FK pode ser nula), então uma atividade
//   pode existir sem projeto (avulsa). `projetoId` é opcional aqui.
// - `participantes` é uma contagem derivada de
//   `participacao_pessoa_atividade` (não é coluna de `atividade`), por isso
//   só aparece na tabela, não é editável no formulário — mesmo padrão usado
//   para `educandos` em Projetos e `projetos vinculados` em Equipe.
type Atividade = {
  id: number
  titulo: string
  dataHora: string
  projetoId?: number
  participantes: number
}

type ProjetoOpcao = { id: number; nome: string }

// Mock local dos projetos existentes, só para o seletor "Projeto".
const projetosDisponiveis: ProjetoOpcao[] = [
  { id: 1, nome: 'Reforço Escolar' },
  { id: 2, nome: 'Futsal Comunitário' },
  { id: 3, nome: 'Oficina de Teatro' },
  { id: 4, nome: 'Inclusão Digital' },
  { id: 5, nome: 'Saúde em Movimento' },
]

const projetoOptions = projetosDisponiveis.map((projeto) => ({ value: String(projeto.id), label: projeto.nome }))

function obterNomeProjeto(projetoId?: number): string | undefined {
  if (projetoId === undefined) return undefined
  return projetosDisponiveis.find((projeto) => projeto.id === projetoId)?.nome
}

// Placeholder visual único pra célula sem valor (mesmo padrão de Projetos).
function celulaOuPlaceholder(valor?: string) {
  return valor ? valor : <span className="text-base-content/40">—</span>
}

// Mock local só para a tela funcionar antes de existir
const atividadesIniciais: Atividade[] = [
  { id: 1, titulo: 'Aula de reforço - Matemática', dataHora: '10/03/2026 14:00', projetoId: 1, participantes: 12 },
  { id: 2, titulo: 'Treino de futsal', dataHora: '15/01/2026 16:00', projetoId: 2, participantes: 18 },
  { id: 3, titulo: 'Ensaio da peça', dataHora: '05/09/2026 10:00', projetoId: 3, participantes: 8 },
  { id: 4, titulo: 'Reunião geral da equipe', dataHora: '20/02/2026 09:00', participantes: 6 },
  { id: 5, titulo: 'Aula de informática básica', dataHora: '10/02/2026 15:00', projetoId: 4, participantes: 5 },
]

type AtividadeFormState = {
  titulo: string
  dataHora: string
  projetoId: string
}

const formVazio: AtividadeFormState = {
  titulo: '',
  dataHora: '',
  projetoId: '',
}

// Normaliza para comparar sem diferenciar maiúsculas/minúsculas nem acentos
// (ex.: "reuniao" encontra "Reunião").
function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function obterMesAnoAtual(): string {
  const formatado = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date())
  return formatado.charAt(0).toUpperCase() + formatado.slice(1)
}

function GestaoAtividades() {
  const [theme, setTheme] = useTheme()
  const [atividades, setAtividades] = useState<Atividade[]>(atividadesIniciais)
  const [modalAberto, setModalAberto] = useState(false)
  const [atividadeEmEdicaoId, setAtividadeEmEdicaoId] = useState<number | null>(null)
  const [form, setForm] = useState<AtividadeFormState>(formVazio)
  const [erros, setErros] = useState<Partial<Record<keyof AtividadeFormState, string>>>({})
  const [atividadeParaExcluir, setAtividadeParaExcluir] = useState<Atividade | null>(null)
  const [busca, setBusca] = useState('')

  const termoBusca = normalizarTexto(busca)
  const atividadesFiltradas = termoBusca
    ? atividades.filter((atividade) => normalizarTexto(atividade.titulo).includes(termoBusca))
    : atividades

  const abrirModalCriacao = () => {
    setAtividadeEmEdicaoId(null)
    setForm(formVazio)
    setErros({})
    setModalAberto(true)
  }

  const abrirModalEdicao = (atividade: Atividade) => {
    setAtividadeEmEdicaoId(atividade.id)
    setForm({
      titulo: atividade.titulo,
      dataHora: atividade.dataHora,
      projetoId: atividade.projetoId !== undefined ? String(atividade.projetoId) : '',
    })
    setErros({})
    setModalAberto(true)
  }

  const fecharModal = () => setModalAberto(false)

  const abrirModalExclusao = (atividade: Atividade) => setAtividadeParaExcluir(atividade)
  const fecharModalExclusao = () => setAtividadeParaExcluir(null)

  const confirmarExclusao = () => {
    if (!atividadeParaExcluir) return
    //trocar pelo DELETE de api/services/gestao/atividades quando existir.
    setAtividades((atual) => atual.filter((item) => item.id !== atividadeParaExcluir.id))
    setAtividadeParaExcluir(null)
  }

  function atualizarCampo<K extends keyof AtividadeFormState>(campo: K) {
    return (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const valor = event.target.value as AtividadeFormState[K]
      setForm((atual) => ({ ...atual, [campo]: valor }))
    }
  }

  const validar = (): boolean => {
    const novosErros: Partial<Record<keyof AtividadeFormState, string>> = {}
    if (!form.titulo.trim()) novosErros.titulo = 'Informe o título da atividade.'
    if (!form.dataHora.trim()) novosErros.dataHora = 'Informe a data e hora.'
    setErros(novosErros)
    return Object.keys(novosErros).length === 0
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!validar()) return

    const dadosDoFormulario = {
      titulo: form.titulo.trim(),
      dataHora: form.dataHora.trim(),
      projetoId: form.projetoId ? Number(form.projetoId) : undefined,
    }

    if (atividadeEmEdicaoId !== null) {
      //trocar pelo PUT/PATCH de api/services/gestao/atividades quando existir.
      setAtividades((atual) =>
        atual.map((atividade) =>
          atividade.id === atividadeEmEdicaoId ? { ...atividade, ...dadosDoFormulario } : atividade,
        ),
      )
    } else {
      //trocar pelo POST de api/services/gestao/atividades quando existir.
      const novaAtividade: Atividade = {
        id: Math.max(0, ...atividades.map((atividade) => atividade.id)) + 1,
        participantes: 0,
        ...dadosDoFormulario,
      }
      setAtividades((atual) => [novaAtividade, ...atual])
    }

    setModalAberto(false)
  }

  const columns: DataTableColumn<Atividade>[] = [
    {
      key: 'titulo',
      header: 'Título',
      render: (row) => <span className="font-semibold">{row.titulo}</span>,
    },
    { key: 'dataHora', header: 'Data e hora' },
    {
      key: 'projeto',
      header: 'Projeto',
      render: (row) => celulaOuPlaceholder(obterNomeProjeto(row.projetoId)),
    },
    { key: 'participantes', header: 'Participantes', align: 'center' },
    {
      key: 'acoes',
      header: '',
      align: 'right',
      render: (row) => (
        <div className="flex justify-end gap-1">
          <IconButton
            icon={<PencilIcon className="h-4 w-4" />}
            label={`Editar ${row.titulo}`}
            onClick={() => abrirModalEdicao(row)}
          />
          <IconButton
            icon={<TrashIcon className="h-4 w-4" />}
            label={`Excluir ${row.titulo}`}
            className="hover:text-error"
            onClick={() => abrirModalExclusao(row)}
          />
        </div>
      ),
    },
  ]

  return (
    <main className="min-h-screen space-y-5 bg-base-100 px-4 py-6 sm:px-6">
      <header>
        <PageHeader title="Atividades" subtitle={obterMesAnoAtual()} />     
        <ActionBar leftContent={ // Inserir os filtros no leftContent dessa ActionBar
            <SearchField
              value={busca}
              onChange={setBusca}
              ariaLabel="Buscar atividade pelo nome"
              placeholder="Buscar atividade"
            />
          }
          rightContent={
            <>
              <ThemeToggle theme={theme} onChange={setTheme} />
              <Button color="primary" onClick={abrirModalCriacao} className="self-start sm:self-auto">
                + Nova Atividade
              </Button>
            </>
          }/>
      </header>

      <Card
        title={<span className="text-sm font-semibold uppercase tracking-wide">Todas as atividades</span>}
        actions={<span className="text-sm text-base-content/60">{atividadesFiltradas.length} atividades</span>}
      >
        <DataTable
          columns={columns}
          rows={atividadesFiltradas}
          getRowId={(row) => row.id}
          emptyMessage={
            termoBusca ? 'Nenhuma atividade encontrada para essa busca.' : 'Nenhuma atividade cadastrada ainda.'
          }
          emptyAction={
            termoBusca ? (
              <Button variant="outline" size="sm" onClick={() => setBusca('')}>
                Limpar busca
              </Button>
            ) : (
              <Button color="primary" size="sm" onClick={abrirModalCriacao}>
                + Nova Atividade
              </Button>
            )
          }
        />
      </Card>

      <Modal
        isOpen={modalAberto}
        onClose={fecharModal}
        title={atividadeEmEdicaoId === null ? 'Nova Atividade' : 'Editar Atividade'}
      >
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <TextField
            label="Título *"
            placeholder="Nome da atividade"
            value={form.titulo}
            onChange={atualizarCampo('titulo')}
            error={erros.titulo}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="Data e hora *"
              placeholder="DD/MM/AAAA HH:MM"
              value={form.dataHora}
              onChange={atualizarCampo('dataHora')}
              error={erros.dataHora}
            />
            <Select
              label="Projeto"
              placeholder="Nenhum (atividade avulsa)"
              options={projetoOptions}
              value={form.projetoId}
              onChange={atualizarCampo('projetoId')}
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

      <Modal isOpen={atividadeParaExcluir !== null} onClose={fecharModalExclusao} title="Excluir Atividade">
        <div className="mt-4 space-y-6">
          <p className="text-base-content/80">
            Tem certeza que deseja excluir{' '}
            <strong className="text-base-content">{atividadeParaExcluir?.titulo}</strong>? Essa ação não pode ser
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

export default GestaoAtividades