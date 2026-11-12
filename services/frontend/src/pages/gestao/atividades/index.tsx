import { useState, type ChangeEvent, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '../../../components/buttons/button/index.tsx'
import IconButton from '../../../components/buttons/icon-button/index.tsx'
import Card from '../../../components/cards/card/index.tsx'
import { Modal } from '../../../components/modals/modal/index.tsx'
import { PageHeader } from '../../../components/layout/page-header/index.tsx'
import Select from '../../../components/inputs/select/index.tsx'
import TextField from '../../../components/inputs/text-field/index.tsx'
import DataTable, { type DataTableColumn } from '../../../components/tables/data-table/index.tsx'
import ErrorState from '../../../components/feedback/error-state/index.tsx'
import { PencilIcon } from '../../../components/icons/pencil-icon/index.tsx'
import { TrashIcon } from '../../../components/icons/trash-icon/index.tsx'
import { ChevronIcon } from '../../../components/icons/chevron-icon/index.tsx'
import ThemeToggle from '../../../components/toggles/theme-toggle/index.tsx'
import { useTheme } from '../../../lib/use-theme.ts'
import { ActionBar } from '../../../components/layout/action-bar/index.tsx'
import SearchField from '../../../components/inputs/search-field/index.tsx'
import { useToast } from '../../../components/feedback/toast/toast-context.ts'
import { mensagemDeErro } from '../../../api/client/index.ts'
import { atividadesQueryOptions } from '../../../api/services/gestao/atividades/listar-atividades.ts'
import { criarAtividade } from '../../../api/services/gestao/atividades/criar-atividades.ts'
import { atualizarAtividade } from '../../../api/services/gestao/atividades/atualizar-atividades.ts'
import { removerAtividade } from '../../../api/services/gestao/atividades/remover-atividades.ts'
import type { Atividade, NovaAtividade } from '../../../api/services/gestao/atividades/types.ts'
import { projetosQueryOptions } from '../../../api/services/gestao/projetos/listar-projetos.ts'
import { invalidarGestao } from '../../../api/services/gestao/invalidar.ts'
import { dataHoraBrParaIso, isoParaDataHoraBr } from '../../../lib/format.ts'
import ParticipantesDaAtividade from './components/participantes/index.tsx'

// Placeholder visual único pra célula sem valor (mesmo padrão de Projetos).
function celulaOuPlaceholder(valor?: string | null) {
  return valor ? valor : <span className="text-base-content/40">—</span>
}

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
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
}

function obterMesAnoAtual(): string {
  const formatado = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date())
  return formatado.charAt(0).toUpperCase() + formatado.slice(1)
}

function GestaoAtividades() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [theme, setTheme] = useTheme()
  const [modalAberto, setModalAberto] = useState(false)
  const [atividadeEmEdicaoId, setAtividadeEmEdicaoId] = useState<number | null>(null)
  const [form, setForm] = useState<AtividadeFormState>(formVazio)
  const [erros, setErros] = useState<Partial<Record<keyof AtividadeFormState, string>>>({})
  const [atividadeParaExcluir, setAtividadeParaExcluir] = useState<Atividade | null>(null)
  const [busca, setBusca] = useState('')
  // Atividades com a lista de participantes aberta.
  const [abertas, setAbertas] = useState<Set<number>>(() => new Set())

  const atividadesQuery = useQuery(atividadesQueryOptions())
  const atividades = atividadesQuery.data ?? []
  const { data: projetos = [] } = useQuery(projetosQueryOptions())
  const projetoOptions = projetos.map((projeto) => ({ value: String(projeto.id), label: projeto.nome }))

  const fecharModal = () => setModalAberto(false)
  const avisarErro = (padrao: string) => (erro: unknown) => showToast(mensagemDeErro(erro, padrao), 'error')

  const criar = useMutation({
    mutationFn: (dados: NovaAtividade) => criarAtividade(dados),
    onSuccess: async () => {
      await invalidarGestao(queryClient)
      fecharModal()
      showToast('Atividade criada.')
    },
    onError: avisarErro('Erro ao criar atividade.'),
  })

  const atualizar = useMutation({
    mutationFn: ({ id, dados }: { id: number; dados: NovaAtividade }) => atualizarAtividade(id, dados),
    onSuccess: async () => {
      await invalidarGestao(queryClient)
      fecharModal()
      showToast('Atividade atualizada.')
    },
    onError: avisarErro('Erro ao atualizar atividade.'),
  })

  const remover = useMutation({
    mutationFn: (id: number) => removerAtividade(id),
    onSuccess: async () => {
      await invalidarGestao(queryClient)
      showToast('Atividade removida.')
    },
    onError: avisarErro('Erro ao remover atividade.'),
  })

  const termoBusca = normalizarTexto(busca)
  const atividadesFiltradas = termoBusca
    ? atividades.filter((atividade) => normalizarTexto(atividade.titulo).includes(termoBusca))
    : atividades

  const alternarAberta = (id: number) =>
    setAbertas((atual) => {
      const proximas = new Set(atual)
      if (proximas.has(id)) proximas.delete(id)
      else proximas.add(id)
      return proximas
    })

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
      dataHora: isoParaDataHoraBr(atividade.dataHora),
      projetoId: atividade.projetoId !== null ? String(atividade.projetoId) : '',
    })
    setErros({})
    setModalAberto(true)
  }

  const abrirModalExclusao = (atividade: Atividade) => setAtividadeParaExcluir(atividade)
  const fecharModalExclusao = () => setAtividadeParaExcluir(null)

  const confirmarExclusao = () => {
    if (!atividadeParaExcluir) return
    remover.mutate(atividadeParaExcluir.id, { onSettled: () => setAtividadeParaExcluir(null) })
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
    else if (!dataHoraBrParaIso(form.dataHora)) novosErros.dataHora = 'Use o formato DD/MM/AAAA HH:MM.'
    setErros(novosErros)
    return Object.keys(novosErros).length === 0
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!validar()) return

    const dadosDoFormulario: NovaAtividade = {
      titulo: form.titulo.trim(),
      dataHora: dataHoraBrParaIso(form.dataHora),
      projetoId: form.projetoId ? Number(form.projetoId) : null,
    }

    if (atividadeEmEdicaoId !== null) {
      atualizar.mutate({ id: atividadeEmEdicaoId, dados: dadosDoFormulario })
    } else {
      criar.mutate(dadosDoFormulario)
    }
  }

  const columns: DataTableColumn<Atividade>[] = [
    {
      key: 'expandir',
      header: '',
      width: '48px',
      render: (row) => {
        const aberta = abertas.has(row.id)

        return (
          <IconButton
            icon={<ChevronIcon className={`h-4 w-4 transition-transform ${aberta ? 'rotate-90' : ''}`} />}
            label={`${aberta ? 'Ocultar' : 'Mostrar'} participantes de ${row.titulo}`}
            size="sm"
            aria-expanded={aberta}
            onClick={() => alternarAberta(row.id)}
          />
        )
      },
    },
    {
      key: 'titulo',
      header: 'Título',
      render: (row) => <span className="font-semibold">{row.titulo}</span>,
    },
    { key: 'dataHora', header: 'Data e hora', render: (row) => isoParaDataHoraBr(row.dataHora) },
    {
      key: 'projeto',
      header: 'Projeto',
      render: (row) => celulaOuPlaceholder(row.projetoNome),
    },
    {
      key: 'presenca',
      header: 'Presença',
      align: 'center',
      render: (row) => `${row.totalPresentes}/${row.totalParticipantes}`,
    },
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

      {atividadesQuery.isError ? (
        <ErrorState
          title="Não foi possível carregar as atividades"
          message={mensagemDeErro(atividadesQuery.error)}
          retrying={atividadesQuery.isFetching}
          onRetry={() => void atividadesQuery.refetch()}
        />
      ) : (
        <Card
          title={<span className="text-sm font-semibold uppercase tracking-wide">Todas as atividades</span>}
          actions={<span className="text-sm text-base-content/60">{atividadesFiltradas.length} atividades</span>}
        >
          <DataTable
            columns={columns}
            rows={atividadesFiltradas}
            getRowId={(row) => row.id}
            renderExpandedRow={(row) => (abertas.has(row.id) ? <ParticipantesDaAtividade atividadeId={row.id} projetoId={row.projetoId} /> : null)}
            loading={atividadesQuery.isPending}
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
      )}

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
              options={[{ value: '', label: 'Nenhum (atividade avulsa)' }, ...projetoOptions]}
              value={form.projetoId}
              onChange={atualizarCampo('projetoId')}
            />
          </div>

          <div className="mt-2 flex gap-3">
            <Button
              type="submit"
              color="primary"
              className="flex-1"
              loading={criar.isPending || atualizar.isPending}
            >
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
            <Button
              type="button"
              className="btn-error text-error-content"
              loading={remover.isPending}
              onClick={confirmarExclusao}
            >
              Sim, excluir
            </Button>
          </div>
        </div>
      </Modal>
    </main>
  )
}

export default GestaoAtividades
