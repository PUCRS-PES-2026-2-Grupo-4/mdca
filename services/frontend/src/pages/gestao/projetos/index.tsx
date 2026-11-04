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
import { PencilIcon } from '../../../components/icons/pencil-icon/index.tsx'
import { TrashIcon } from '../../../components/icons/trash-icon/index.tsx'
import { useTheme } from '../../../lib/use-theme.ts'
import { ActionBar } from '../../../components/layout/action-bar/index.tsx'
import ThemeToggle from '../../../components/toggles/theme-toggle/index.tsx'
import FilterMenu from '../../../components/filters/filter-menu/index.tsx'
import PeriodStepper from '../../../components/filters/period-stepper/index.tsx'
import { useToast } from '../../../components/feedback/toast/toast-context.ts'
import { projetosQueryOptions } from '../../../api/services/gestao/projetos/listar-projetos.ts'
import { criarProjeto } from '../../../api/services/gestao/projetos/criar-projetos.ts'
import { removerProjeto } from '../../../api/services/gestao/projetos/remover-projetos.ts'
import { atualizarProjeto } from '../../../api/services/gestao/projetos/atualizar-projetos.ts'
import type { Projeto, NovoProjeto } from '../../../api/services/gestao/projetos/types.ts'
import { financiadoresQueryOptions } from '../../../api/services/gestao/projetos/listar-financiadores.ts'
//import type { Financiador } from '../../../api/services/gestao/projetos/types.ts'


// const financiadoresDisponiveis: Financiador[] = [
//   { cnpj: '11.111.111/0001-11', nome: 'Instituto Apoiar' },
//   { cnpj: '22.222.222/0001-22', nome: 'Fundação Crescer' },
//   { cnpj: '33.333.333/0001-33', nome: 'Amigos da Comunidade' },
// ]

// function obterNomeFinanciador(cnpj?: string): string | undefined {
//   if (!cnpj) return undefined
//   return financiadoresDisponiveis.find((financiador) => financiador.cnpj === cnpj)?.nome
// }

// Placeholder visual único para qualquer célula sem valor
function celulaOuPlaceholder(valor?: string) {
  return valor ? valor : <span className="text-base-content/40">—</span>
}

const tipoOptions = [
  { value: 'Projeto', label: 'Projeto' },
  { value: 'Programas', label: 'Programas' },
  { value: 'Serviços públicos', label: 'Serviços públicos' },
]

// const financiadorOptions = financiadoresDisponiveis.map((financiador) => ({
//   value: financiador.cnpj,
//   label: financiador.nome,
// }))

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

function formatarMesAno(data: Date): string {
  const formatado = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(data)
  return formatado.charAt(0).toUpperCase() + formatado.slice(1)
}

function obterMesAnoAtual(): string {
  return formatarMesAno(new Date())
}

// Espera datas no formato DD/MM/AAAA.
function converterData(valor?: string): Date | null {
  if (!valor) return null
  const [dia, mes, ano] = valor.split('/').map(Number)
  if (!dia || !mes || !ano) return null
  return new Date(ano, mes - 1, dia)
}

// Busca sem diferenciar maiúsculas nem acentos.
function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function GestaoProjetos() {
  // GS: vou ser sincero, isso é cópia do deles e não sei 100% pra que serve
  const queryClient = useQueryClient()
  const { showToast } = useToast()

  const [busca, setBusca] = useState('')
  const [filtroTipos, setFiltroTipos] = useState<string[]>([])
  const [filtroFinanciadores, setFiltroFinanciadores] = useState<string[]>([])
  // Primeiro dia do mês selecionado; null significa "todos os períodos".
  const [periodo, setPeriodo] = useState<Date | null>(null)
  const [theme, setTheme] = useTheme()
  const [modalAberto, setModalAberto] = useState(false)
  const [projetoEmEdicaoId, setProjetoEmEdicaoId] = useState<number | null>(null)
  const [form, setForm] = useState<ProjetoFormState>(formVazio)
  const [erros, setErros] = useState<Partial<Record<keyof ProjetoFormState, string>>>({})
  const [projetoParaExcluir, setProjetoParaExcluir] = useState<Projeto | null>(null)

  // GS: usando chamdas do back
  const { data: projetos = [] } = useQuery(projetosQueryOptions())
  const { data: financiadoresDisponiveis = [] } = useQuery(financiadoresQueryOptions())
  const financiadorOptions = financiadoresDisponiveis.map((financiador) => ({
    value: financiador.cnpj,
    label: financiador.nome,
  }))
  // GS: ACHO que isso serve para forçar um novo request com dados atualizados
  //GF: pelo que entendi isso faz uma busca e diz se as queries da tela estao desatualizadas, mas ainda precisa usar o mutation pra fazer o request em si
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['gerencia', 'projetos'] })

  const fecharModal = () => setModalAberto(false)

  const criarProj = useMutation({
    mutationFn: (dados: NovoProjeto) => criarProjeto(dados),
    onSuccess: async () => {
      await refresh()
      fecharModal()
      showToast('Projeto criado.')
    },
    onError: () => showToast('Erro ao criar projeto'),
  })

  const atualizarProj = useMutation({
    mutationFn: ({ id, dados }: { id: number; dados: NovoProjeto }) => atualizarProjeto(id, dados),
    onSuccess: async () => {
      await refresh()
      fecharModal()
      showToast('Projeto atualizado.')
    },
    onError: () => showToast('Erro ao atualizar projeto'),
  })

  const removeProj = useMutation({
    mutationFn: (id: number) => removerProjeto(id),
    onSuccess: async () => {
      await refresh()
      showToast('Projeto removido.')
    },
    onError: () => showToast('Erro ao remover projeto'),
  })

  const alternarItem = (valor: string, setLista: (fn: (atual: string[]) => string[]) => void) =>
    setLista((atual) => (atual.includes(valor) ? atual.filter((item) => item !== valor) : [...atual, valor]))

  const alternarFiltroTipo = (valor: string) => alternarItem(valor, setFiltroTipos)
  const alternarFiltroFinanciador = (valor: string) => alternarItem(valor, setFiltroFinanciadores)

  const deslocarPeriodo = (passo: number) => {
    setPeriodo((atual) => {
      const hoje = new Date()
      // A primeira interação parte do mês atual.
      if (atual === null) return new Date(hoje.getFullYear(), hoje.getMonth(), 1)
      return new Date(atual.getFullYear(), atual.getMonth() + passo, 1)
    })
  }

  const limparFiltros = () => {
    setBusca('')
    setFiltroTipos([])
    setFiltroFinanciadores([])
    setPeriodo(null)
  }

  const totalFiltrosAtivos =
    (busca.trim() ? 1 : 0) + filtroTipos.length + filtroFinanciadores.length + (periodo ? 1 : 0)

  const projetosFiltrados = projetos.filter((projeto) => {
    const passaBusca =
      !busca.trim() || normalizarTexto(projeto.nome).includes(normalizarTexto(busca.trim()))

    const passaTipo = filtroTipos.length === 0 || filtroTipos.includes(projeto.tipo)

    const passaFinanciador =
      filtroFinanciadores.length === 0 ||
      (projeto.financiadorCnpj !== undefined && filtroFinanciadores.includes(projeto.financiadorCnpj))

    let passaPeriodo = true
    if (periodo) {
      const inicioDoMes = periodo
      const fimDoMes = new Date(periodo.getFullYear(), periodo.getMonth() + 1, 0)
      const inicio = converterData(projeto.dataInicio)
      const fim = converterData(projeto.dataFim)
      // O projeto aparece se estiver ativo em algum dia do mês.
      passaPeriodo = (inicio === null || inicio <= fimDoMes) && (fim === null || fim >= inicioDoMes)
    }

    return passaBusca && passaTipo && passaFinanciador && passaPeriodo
  })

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

  const abrirModalExclusao = (projeto: Projeto) => setProjetoParaExcluir(projeto)
  const fecharModalExclusao = () => setProjetoParaExcluir(null)

  const confirmarExclusao = () => {
    if (!projetoParaExcluir) return
    // GS: isso retorna um boolean se quiserem usar para mensagens de erro/sucesso
    // var b = removerProjeto(projetoParaExcluir.id)
    // console.log(b)
    // refresh()
    // setProjetoParaExcluir(null)
    removeProj.mutate(projetoParaExcluir.id, { onSettled: () => setProjetoParaExcluir(null) })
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

    const dadosDoFormulario: NovoProjeto = {
      nome: form.nome.trim(),
      tipo: form.tipo,
      dataInicio: form.dataInicio,
      dataFim: form.dataFim || undefined,
      financiadorCnpj: form.financiadorCnpj || undefined,
    }

    // refresh e fechamento do modal acontecem no onSuccess de cada mutation
    if (projetoEmEdicaoId !== null) {
      // const projetoAtualizado: Projeto = {
      //   id: projetoEmEdicaoId,
      //   educandos: 0, // GS: IMPORTANTE, o correto seria pegar o do projeto atual, só não sei onde isso está
      //   ...dadosDoFormulario
      // }
      atualizarProj.mutate({ id: projetoEmEdicaoId, dados: dadosDoFormulario })
    } else {
      criarProj.mutate(dadosDoFormulario)
    }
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
      render: (row) => celulaOuPlaceholder(financiadoresDisponiveis.find((financiador) => financiador.cnpj === row.financiadorCnpj)?.nome),
    },
    { key: 'dataInicio', header: 'Início' },
    {
      key: 'dataFim',
      header: 'Fim',
      render: (row) => celulaOuPlaceholder(row.dataFim),
    },
    { key: 'educandos', header: 'Educ.', align: 'center', render: (row) => celulaOuPlaceholder(row.totalParticipantes.toString()) },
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
      <PageHeader title="Projetos" subtitle={obterMesAnoAtual()} />

      <ActionBar
        leftContent={
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-start gap-2">
            <div className="w-56 max-w-full">
              <TextField
                label=""
                size="sm"
                placeholder="Buscar por título"
                value={busca}
                onChange={(event) => setBusca(event.target.value)}
              />
            </div>

            <FilterMenu
              label="Tipo"
              options={tipoOptions}
              selected={filtroTipos}
              onToggle={alternarFiltroTipo}
            />
            <FilterMenu
              label="Financiador"
              options={financiadorOptions}
              selected={filtroFinanciadores}
              onToggle={alternarFiltroFinanciador}
            />

            <PeriodStepper
              label={periodo ? formatarMesAno(periodo) : 'Todos os períodos'}
              onPrevious={() => deslocarPeriodo(-1)}
              onNext={() => deslocarPeriodo(1)}
              previousLabel="Mês anterior"
              nextLabel="Próximo mês"
            />

            {totalFiltrosAtivos > 0 && (
              <Button type="button" size="sm" onClick={limparFiltros}>
                Limpar filtros
              </Button>
            )}
          </div>
        }
        rightContent={
          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle theme={theme} onChange={setTheme} />
            <Button color="primary" onClick={abrirModalCriacao} className="self-start sm:self-auto">
              + Novo Projeto
            </Button>
          </div>
        }
      />

      <Card
        title={<span className="text-sm font-semibold uppercase tracking-wide">Todos os projetos</span>}
        actions={
          <span className="text-sm text-base-content/60">
            {projetosFiltrados.length} de {projetos.length} projetos
          </span>
        }
      >
        <DataTable
          columns={columns}
          rows={projetosFiltrados}
          getRowId={(row) => row.id}
          emptyMessage={
            totalFiltrosAtivos > 0
              ? 'Nenhum projeto encontrado com esses filtros.'
              : 'Nenhum projeto cadastrado ainda.'
          }
          emptyAction={
            totalFiltrosAtivos > 0 ? (
              <Button size="sm" variant="outline" onClick={limparFiltros}>
                Limpar filtros
              </Button>
            ) : (
              <Button color="primary" size="sm" onClick={abrirModalCriacao}>
                + Novo Projeto
              </Button>
            )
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