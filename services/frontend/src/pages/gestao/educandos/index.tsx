import './styles.css'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '../../../components/buttons/button/index.tsx'
import IconButton from '../../../components/buttons/icon-button/index.tsx'
import Card from '../../../components/cards/card/index.tsx'
import { Modal } from '../../../components/modals/modal/index.tsx'
import { PageHeader } from '../../../components/layout/page-header/index.tsx'
import ChipGroup from '../../../components/filters/chip-group'
import Select from '../../../components/inputs/select/index.tsx'
import TextField from '../../../components/inputs/text-field/index.tsx'
import DataTable, { type DataTableColumn } from '../../../components/tables/data-table/index.tsx'
import StatusBadge, { type StatusBadgeColor } from '../../../components/badges/status-badge/index.tsx'
import ErrorState from '../../../components/feedback/error-state/index.tsx'
import { PencilIcon } from '../../../components/icons/pencil-icon/index.tsx'
import ThemeToggle from '../../../components/toggles/theme-toggle/index.tsx'
import { useTheme } from '../../../lib/use-theme.ts'
import { ActionBar } from '../../../components/layout/action-bar/index.tsx'
import FilterMenu from '../../../components/filters/filter-menu/index.tsx'
import { useToast } from '../../../components/feedback/toast/toast-context.ts'
import { mensagemDeErro } from '../../../api/client/index.ts'
import { educandosQueryOptions } from '../../../api/services/gestao/educandos/listar-educandos.ts'
import { criarEducando } from '../../../api/services/gestao/educandos/criar-educandos.ts'
import { atualizarEducando, paraEntrada } from '../../../api/services/gestao/educandos/atualizar-educandos.ts'
import type {
  AtualizarEducando,
  Educando,
  ResponsavelInput,
  StatusEducando,
} from '../../../api/services/gestao/educandos/types.ts'
import { projetosQueryOptions } from '../../../api/services/gestao/projetos/listar-projetos.ts'
import { invalidarGestao } from '../../../api/services/gestao/invalidar.ts'
import { formatarCpf } from '../../../lib/format.ts'

const statusConfig: Record<StatusEducando, { label: string; color: StatusBadgeColor }> = {
  ativo: { label: 'Ativo', color: 'info' },
  inativo: { label: 'Inativo', color: 'error' },
}

const statusOptions = Object.entries(statusConfig).map(([value, { label }]) => ({ value, label }))

const faixasEtarias = [
  { value: '0-8', label: 'Até 8 anos', min: 0, max: 8 },
  { value: '9-12', label: '9 a 12 anos', min: 9, max: 12 },
  { value: '13-15', label: '13 a 15 anos', min: 13, max: 15 },
  { value: '16+', label: '16 anos ou mais', min: 16, max: Infinity },
]

const faixaEtariaOptions = faixasEtarias.map(({ value, label }) => ({ value, label }))

// Busca sem diferenciar maiúsculas nem acentos.
function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}

const parentescos = ['Mãe', 'Pai', 'Avó', 'Avô', 'Tia', 'Tio', 'Outro']

// O vínculo é texto livre no backend: um valor fora da lista entra como opção para não sumir do select.
function parentescoOptions(atual: string) {
  const valores = atual && !parentescos.includes(atual) ? [...parentescos, atual] : parentescos
  return valores.map((valor) => ({ value: valor, label: valor }))
}

// Placeholder visual único pra célula sem valor (mesmo padrão de Projetos).
function celulaOuPlaceholder(valor?: string | null) {
  return valor ? valor : <span className="text-base-content/40">—</span>
}

function soDigitos(texto: string): string {
  return texto.replace(/\D/g, '')
}

type EducandoFormState = {
  cpf: string
  nome: string
  nascimento: string
  projetoIds: string[]
  responsavelCpf: string
  responsavelNome: string
  parentesco: string
  celular: string
  dataIngresso: string
  status: StatusEducando
  observacoes: string
}

function criarFormVazio(): EducandoFormState {
  return {
    cpf: '',
    observacoes: '',
    nome: '',
    nascimento: '',
    projetoIds: [],
    responsavelCpf: '',
    responsavelNome: '',
    parentesco: 'Mãe',
    celular: '',
    dataIngresso: new Date().toLocaleDateString('sv-SE'), // AAAA-MM-DD no fuso local
    status: 'ativo',
  }
}

function obterMesAnoAtual(): string {
  const formatado = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date())
  return formatado.charAt(0).toUpperCase() + formatado.slice(1)
}

function calcularIdade(dataNascimento: string): number {
  const nascimento = new Date(`${dataNascimento}T00:00:00`)
  const hoje = new Date()
  const jaFezAniversario =
    hoje.getMonth() > nascimento.getMonth() ||
    (hoje.getMonth() === nascimento.getMonth() && hoje.getDate() >= nascimento.getDate())
  return hoje.getFullYear() - nascimento.getFullYear() - (jaFezAniversario ? 0 : 1)
}

function formatarIdade(dataNascimento: string): string {
  const idade = calcularIdade(dataNascimento)
  return `${idade} ${idade === 1 ? 'ano' : 'anos'}`
}

function formatarData(dataIso: string): string {
  return dataIso.split('-').reverse().join('/')
}

function esmaecer(educando: Educando): string {
  return educando.status === 'inativo' ? 'opacity-50' : ''
}

function GestaoEducandos() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [busca, setBusca] = useState('')
  const [filtroFaixas, setFiltroFaixas] = useState<string[]>([])
  const [filtroStatus, setFiltroStatus] = useState<string[]>([])
  const [theme, setTheme] = useTheme()
  const [modalAberto, setModalAberto] = useState(false)
  // O educando em edição inteiro: o PUT substitui tudo, então os campos fora do formulário saem dele.
  const [educandoEmEdicao, setEducandoEmEdicao] = useState<Educando | null>(null)
  const [form, setForm] = useState<EducandoFormState>(criarFormVazio)
  const [erros, setErros] = useState<Partial<Record<keyof EducandoFormState, string>>>({})

  const educandosQuery = useQuery(educandosQueryOptions())
  const educandos = educandosQuery.data ?? []
  const { data: projetos = [] } = useQuery(projetosQueryOptions())
  const projetoOptions = projetos.map((projeto) => ({ value: String(projeto.id), label: projeto.nome }))

  const fecharModal = () => setModalAberto(false)
  const avisarErro = (padrao: string) => (erro: unknown) => showToast(mensagemDeErro(erro, padrao), 'error')

  const criar = useMutation({
    mutationFn: criarEducando,
    onSuccess: async () => {
      await invalidarGestao(queryClient)
      fecharModal()
      showToast('Educando cadastrado.')
    },
    onError: avisarErro('Erro ao cadastrar educando.'),
  })

  const atualizar = useMutation({
    mutationFn: ({ cpf, dados }: { cpf: string; dados: AtualizarEducando }) => atualizarEducando(cpf, dados),
    onSuccess: async () => {
      await invalidarGestao(queryClient)
      fecharModal()
      showToast('Educando atualizado.')
    },
    onError: avisarErro('Erro ao atualizar educando.'),
  })

  const alternarItem = (valor: string, setLista: (fn: (atual: string[]) => string[]) => void) =>
    setLista((atual) => (atual.includes(valor) ? atual.filter((item) => item !== valor) : [...atual, valor]))

  const alternarFiltroFaixa = (valor: string) => alternarItem(valor, setFiltroFaixas)
  const alternarFiltroStatus = (valor: string) => alternarItem(valor, setFiltroStatus)
  const alternarProjeto = (valor: string) =>
    setForm((atual) => ({
      ...atual,
      projetoIds: atual.projetoIds.includes(valor)
        ? atual.projetoIds.filter((item) => item !== valor)
        : [...atual.projetoIds, valor],
    }))

  const limparFiltros = () => {
    setBusca('')
    setFiltroFaixas([])
    setFiltroStatus([])
  }

  const totalFiltrosAtivos = (busca.trim() ? 1 : 0) + filtroFaixas.length + filtroStatus.length

  const educandosFiltrados = educandos.filter((educando) => {
    const passaBusca =
      !busca.trim() || normalizarTexto(educando.nome).includes(normalizarTexto(busca.trim()))

    const passaStatus = filtroStatus.length === 0 || filtroStatus.includes(educando.status)

    const idade = educando.nascimento ? calcularIdade(educando.nascimento) : null
    const passaFaixa =
      filtroFaixas.length === 0 ||
      (idade !== null &&
        faixasEtarias.some(
          (faixa) => filtroFaixas.includes(faixa.value) && idade >= faixa.min && idade <= faixa.max,
        ))

    return passaBusca && passaStatus && passaFaixa
  })

  const totalAtivos = educandos.filter((item) => item.status === 'ativo').length

  /**
   * O backend substitui o responsável inteiro com o que vai no corpo. Se o CPF já é de um
   * responsável conhecido (deste ou de outro educando), parte dos dados dele para não apagar
   * RG, profissão etc., que a tela não mostra.
   */
  const responsavelConhecido = (cpf: string) =>
    educandos.flatMap((educando) => educando.responsaveis).find((responsavel) => responsavel.cpf === cpf)

  const abrirModalCriacao = () => {
    setEducandoEmEdicao(null)
    setForm(criarFormVazio())
    setErros({})
    setModalAberto(true)
  }

  const abrirModalEdicao = (educando: Educando) => {
    const responsavel = educando.responsaveis[0]
    setEducandoEmEdicao(educando)
    setForm({
      cpf: formatarCpf(educando.cpf),
      nome: educando.nome,
      nascimento: educando.nascimento ?? '',
      projetoIds: educando.projetos.map((projeto) => String(projeto.id)),
      responsavelCpf: responsavel ? formatarCpf(responsavel.cpf) : '',
      responsavelNome: responsavel?.nome ?? '',
      parentesco: responsavel?.vinculo ?? 'Mãe',
      celular: educando.celular ?? '',
      dataIngresso: educando.dataIngresso ?? '',
      status: educando.status,
      observacoes: educando.observacoes ?? '',
    })
    setErros({})
    setModalAberto(true)
  }

  function atualizarCampo<K extends keyof EducandoFormState>(campo: K) {
    return (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const valor = event.target.value as EducandoFormState[K]
      setForm((atual) => ({ ...atual, [campo]: valor }))
    }
  }

  const validar = (): boolean => {
    const novosErros: Partial<Record<keyof EducandoFormState, string>> = {}
    if (!form.nome.trim()) novosErros.nome = 'Informe o nome completo.'
    if (!form.cpf.trim()) novosErros.cpf = 'Informe o CPF.'
    else if (soDigitos(form.cpf).length !== 11) novosErros.cpf = 'O CPF deve ter 11 dígitos.'
    if (!form.nascimento) novosErros.nascimento = 'Informe a data de nascimento.'
    if (form.projetoIds.length === 0) novosErros.projetoIds = 'Selecione ao menos um projeto.'
    if (!form.responsavelNome.trim()) novosErros.responsavelNome = 'Informe o responsável.'
    if (!form.responsavelCpf.trim()) novosErros.responsavelCpf = 'Informe o CPF do responsável.'
    else if (soDigitos(form.responsavelCpf).length !== 11)
      novosErros.responsavelCpf = 'O CPF deve ter 11 dígitos.'
    setErros(novosErros)
    return Object.keys(novosErros).length === 0
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!validar()) return

    const base = educandoEmEdicao ? paraEntrada(educandoEmEdicao) : undefined
    const responsavelCpf = soDigitos(form.responsavelCpf)
    const responsavel: ResponsavelInput = {
      ...responsavelConhecido(responsavelCpf),
      cpf: responsavelCpf,
      nome: form.responsavelNome.trim(),
      vinculo: form.parentesco,
    }
    const dadosDoFormulario: AtualizarEducando = {
      ...base,
      nome: form.nome.trim(),
      nascimento: form.nascimento,
      celular: form.celular.trim() || null,
      dataIngresso: form.dataIngresso || null,
      status: form.status,
      observacoes: form.observacoes.trim() || null,
      // Um responsável por educando: salvar deixa só este vínculo.
      responsaveis: [responsavel],
      projetoIds: form.projetoIds.map(Number),
    }

    if (educandoEmEdicao !== null) {
      atualizar.mutate({ cpf: educandoEmEdicao.cpf, dados: dadosDoFormulario })
    } else {
      criar.mutate({ ...dadosDoFormulario, cpf: form.cpf.trim() })
    }
  }

  const columns: DataTableColumn<Educando>[] = [
    {
      key: 'nome',
      header: 'Nome',
      render: (row) => <span className={`font-semibold ${esmaecer(row)}`}>{row.nome}</span>,
    },
    {
      key: 'idade',
      header: 'Idade',
      render: (row) => (
        <span className={`text-base-content/70 ${esmaecer(row)}`}>
          {row.nascimento ? formatarIdade(row.nascimento) : '—'}
        </span>
      ),
    },
    {
      key: 'projeto',
      header: 'Projeto',
      render: (row) => (
        <span className={`text-sm text-base-content/60 ${esmaecer(row)}`}>
          {celulaOuPlaceholder(row.projetos.map((projeto) => projeto.nome).join(', '))}
        </span>
      ),
    },
    {
      key: 'responsavel',
      header: 'Responsável',
      render: (row) => {
        // Um responsável por educando: é o que o formulário edita.
        const [responsavel] = row.responsaveis
        if (!responsavel) return celulaOuPlaceholder(null)

        return (
          <div className={esmaecer(row)}>
            <p className="text-xs font-semibold">{responsavel.nome}</p>
            <p className="text-xs text-base-content/50">{responsavel.vinculo}</p>
          </div>
        )
      },
    },
    {
      key: 'contato',
      header: 'Contato',
      render: (row) => (
        <span className={`text-sm text-base-content/60 ${esmaecer(row)}`}>{celulaOuPlaceholder(row.celular)}</span>
      ),
    },
    {
      key: 'ingresso',
      header: 'Ingresso',
      render: (row) => (
        <span className={`text-sm text-base-content/80 ${esmaecer(row)}`}>
          {celulaOuPlaceholder(row.dataIngresso && formatarData(row.dataIngresso))}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge label={statusConfig[row.status].label} color={statusConfig[row.status].color} />,
    },
    {
      key: 'acoes',
      header: '',
      align: 'right',
      render: (row) => (
        <div className="flex justify-end gap-1">
          <IconButton
            icon={<PencilIcon className="h-4 w-4" />}
            label={`Editar ${row.nome}`}
            className={esmaecer(row)}
            onClick={() => abrirModalEdicao(row)}
          />
        </div>
      ),
    },
  ]

  return (
    <main className="min-h-screen space-y-5 bg-base-100 px-4 py-6 sm:px-6">
      <PageHeader title="Educandos" subtitle={obterMesAnoAtual()} />
      <ActionBar
        leftContent={
          <div className="flex min-w-0 flex-1 flex-nowrap items-center justify-start gap-2">
            <div className="w-56 shrink-0">
              <TextField
                label=""
                size="sm"
                placeholder="Buscar por nome"
                value={busca}
                onChange={(event) => setBusca(event.target.value)}
              />
            </div>

            <FilterMenu
              label="Idade"
              options={faixaEtariaOptions}
              selected={filtroFaixas}
              onToggle={alternarFiltroFaixa}
            />
            <FilterMenu
              label="Status"
              options={statusOptions}
              selected={filtroStatus}
              onToggle={alternarFiltroStatus}
            />

            {totalFiltrosAtivos > 0 && (
              <Button type="button" size="sm" className="shrink-0" onClick={limparFiltros}>
                Limpar filtros
              </Button>
            )}
          </div>
        }
        rightContent={
          <>
            <ThemeToggle theme={theme} onChange={setTheme} />
            <Button color="primary" onClick={abrirModalCriacao} className="self-start sm:self-auto">
              + Cadastrar
            </Button>
          </>
        }
      />

      {educandosQuery.isError ? (
        <ErrorState
          title="Não foi possível carregar os educandos"
          message={mensagemDeErro(educandosQuery.error)}
          retrying={educandosQuery.isFetching}
          onRetry={() => void educandosQuery.refetch()}
        />
      ) : (
        <Card
          title={<span className="text-sm font-semibold uppercase tracking-wide">Crianças e jovens cadastrados</span>}
          actions={
            <span className="text-sm text-info">
              {educandosFiltrados.length} de {educandos.length}{' '}
              {educandos.length === 1 ? 'registro' : 'registros'} · {totalAtivos}{' '}
              {totalAtivos === 1 ? 'ativo' : 'ativos'}
            </span>
          }
        >
          <DataTable
            columns={columns}
            rows={educandosFiltrados}
            getRowId={(row) => row.cpf}
            loading={educandosQuery.isPending}
            emptyMessage={
              totalFiltrosAtivos > 0
                ? 'Nenhum educando encontrado com esses filtros.'
                : 'Nenhum educando cadastrado ainda.'
            }
            emptyAction={
              totalFiltrosAtivos > 0 ? (
                <Button size="sm" variant="outline" onClick={limparFiltros}>
                  Limpar filtros
                </Button>
              ) : (
                <Button color="primary" size="sm" onClick={abrirModalCriacao}>
                  + Cadastrar
                </Button>
              )
            }
          />
        </Card>
      )}

      <Modal
        isOpen={modalAberto}
        onClose={fecharModal}
        title={educandoEmEdicao === null ? 'Cadastrar Educando' : 'Editar Educando'}
      >
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="Nome completo *"
              placeholder="Nome completo"
              value={form.nome}
              onChange={atualizarCampo('nome')}
              error={erros.nome}
            />
            <TextField
              label="CPF *"
              placeholder="000.000.000-00"
              value={form.cpf}
              onChange={atualizarCampo('cpf')}
              error={erros.cpf}
              disabled={educandoEmEdicao !== null}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="Data de nascimento *"
              type="date"
              value={form.nascimento}
              onChange={atualizarCampo('nascimento')}
              error={erros.nascimento}
            />
            <TextField
              label="Contato"
              placeholder="(00) 00000-0000"
              value={form.celular}
              onChange={atualizarCampo('celular')}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select label="Status" options={statusOptions} value={form.status} onChange={atualizarCampo('status')} />
            <TextField
              label="Data de ingresso"
              type="date"
              value={form.dataIngresso}
              onChange={atualizarCampo('dataIngresso')}
            />
          </div>

          <div>
            <ChipGroup
              label="Projetos *"
              options={projetoOptions}
              selected={form.projetoIds}
              onToggle={alternarProjeto}
            />
            {erros.projetoIds && <p className="mt-1 text-xs text-error">{erros.projetoIds}</p>}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <TextField
              label="Responsável *"
              placeholder="Nome do responsável"
              value={form.responsavelNome}
              onChange={atualizarCampo('responsavelNome')}
              error={erros.responsavelNome}
            />
            <TextField
              label="CPF do responsável *"
              placeholder="000.000.000-00"
              value={form.responsavelCpf}
              onChange={atualizarCampo('responsavelCpf')}
              error={erros.responsavelCpf}
            />
            <Select
              label="Parentesco"
              options={parentescoOptions(form.parentesco)}
              value={form.parentesco}
              onChange={atualizarCampo('parentesco')}
            />
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Observações</span>
            <textarea
              className="textarea textarea-bordered min-h-28 w-full"
              placeholder="Alergias, necessidades especiais, informações relevantes..."
              value={form.observacoes}
              onChange={atualizarCampo('observacoes')}
            />
          </label>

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
    </main>
  )
}

export default GestaoEducandos
