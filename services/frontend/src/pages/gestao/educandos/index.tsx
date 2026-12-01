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
import Textarea from '../../../components/inputs/textarea/index.tsx'
import CurrencyField from '../../../components/inputs/currency-field/index.tsx'
import FormSection from '../../../components/forms/form-section/index.tsx'
import DetailList, { type DetailSection } from '../../../components/data-display/detail-list/index.tsx'
import DataTable, { type DataTableColumn } from '../../../components/tables/data-table/index.tsx'
import StatusBadge, { type StatusBadgeColor } from '../../../components/badges/status-badge/index.tsx'
import ErrorState from '../../../components/feedback/error-state/index.tsx'
import { PencilIcon } from '../../../components/icons/pencil-icon/index.tsx'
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
  Responsavel,
  ResponsavelInput,
  StatusEducando,
} from '../../../api/services/gestao/educandos/types.ts'
import { projetosQueryOptions } from '../../../api/services/gestao/projetos/listar-projetos.ts'
import { invalidarGestao } from '../../../api/services/gestao/invalidar.ts'
import { formatarCpf, formatarMoeda } from '../../../lib/format.ts'
import { CamposPessoa } from '../comum/campos-pessoa.tsx'
import {
  ESCOLARIDADES,
  camposPessoaDe,
  camposPessoaParaEntrada,
  camposPessoaVazios,
  textoOuNulo,
  type CampoPessoa,
  type CamposPessoaForm,
} from '../comum/pessoa-formulario.ts'
import { dataOuVazio, secoesPessoa } from '../comum/detalhes-pessoa.ts'
import { BotaoExpandir } from '../comum/botao-expandir.tsx'
import { alternarNoConjunto } from '../comum/linhas-abertas.ts'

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

// Sugestões para campos que são texto livre no backend.
const situacoesSocioeconomicas = ['Baixa renda', 'Vulnerabilidade social', 'Extrema pobreza']
const programasTransferencia = ['Bolsa Família', 'BPC', 'Auxílio Gás', 'Pé-de-Meia']
const tiposMoradia = ['Própria', 'Alugada', 'Cedida', 'Financiada', 'Ocupação']
const tiposTrabalho = ['Assalariado(a)', 'Autônomo(a)', 'Informal', 'Desempregado(a)', 'Aposentado(a)']

const RENDA_MAXIMA = 99_999_999.99

type ResponsavelFormState = {
  cpf: string
  nome: string
  vinculo: string
  rg: string
  profissao: string
  tipoTrabalho: string
  localTrabalho: string
  telefoneTrabalho: string
  escolaridade: string
}

/** Campos de texto do próprio educando (os de `pessoa` ficam em `pessoa`, os do responsável em `responsavel`). */
type CampoTexto =
  | 'cpf'
  | 'nome'
  | 'nascimento'
  | 'celular'
  | 'email'
  | 'dataIngresso'
  | 'status'
  | 'observacoes'
  | 'situacaoSocioeconomica'
  | 'programaTransferencia'
  | 'tipoMoradia'
  | 'motivoIngresso'

type EducandoFormState = Record<Exclude<CampoTexto, 'status'>, string> & {
  status: StatusEducando
  projetoIds: string[]
  /** Só dígitos. */
  numPessoasFamilia: string
  /** String decimal (`"1850.50"`), vazia sem valor. */
  rendaFamiliar: string
  responsavel: ResponsavelFormState
  pessoa: CamposPessoaForm
}

type CampoComErro = 'cpf' | 'nome' | 'nascimento' | 'projetoIds' | 'responsavelNome' | 'responsavelCpf'

function responsavelVazio(): ResponsavelFormState {
  return {
    cpf: '',
    nome: '',
    vinculo: 'Mãe',
    rg: '',
    profissao: '',
    tipoTrabalho: '',
    localTrabalho: '',
    telefoneTrabalho: '',
    escolaridade: '',
  }
}

function responsavelFormDe(responsavel: Responsavel): ResponsavelFormState {
  return {
    cpf: formatarCpf(responsavel.cpf),
    nome: responsavel.nome,
    vinculo: responsavel.vinculo ?? 'Mãe',
    rg: responsavel.rg ?? '',
    profissao: responsavel.profissao ?? '',
    tipoTrabalho: responsavel.tipoTrabalho ?? '',
    localTrabalho: responsavel.localTrabalho ?? '',
    telefoneTrabalho: responsavel.telefoneTrabalho ?? '',
    escolaridade: responsavel.escolaridade ?? '',
  }
}

function criarFormVazio(): EducandoFormState {
  return {
    cpf: '',
    nome: '',
    nascimento: '',
    celular: '',
    email: '',
    dataIngresso: new Date().toLocaleDateString('sv-SE'), // AAAA-MM-DD no fuso local
    status: 'ativo',
    observacoes: '',
    projetoIds: [],
    situacaoSocioeconomica: '',
    numPessoasFamilia: '',
    rendaFamiliar: '',
    programaTransferencia: '',
    tipoMoradia: '',
    motivoIngresso: '',
    responsavel: responsavelVazio(),
    pessoa: camposPessoaVazios(),
  }
}

function formDe(educando: Educando): EducandoFormState {
  // Um responsável por educando: é o que o formulário edita.
  const [responsavel] = educando.responsaveis
  return {
    cpf: formatarCpf(educando.cpf),
    nome: educando.nome,
    nascimento: educando.nascimento ?? '',
    celular: educando.celular ?? '',
    email: educando.email ?? '',
    dataIngresso: educando.dataIngresso ?? '',
    status: educando.status,
    observacoes: educando.observacoes ?? '',
    projetoIds: educando.projetos.map((projeto) => String(projeto.id)),
    situacaoSocioeconomica: educando.situacaoSocioeconomica ?? '',
    numPessoasFamilia: educando.numPessoasFamilia === null ? '' : String(educando.numPessoasFamilia),
    rendaFamiliar: educando.rendaFamiliar ?? '',
    programaTransferencia: educando.programaTransferencia ?? '',
    tipoMoradia: educando.tipoMoradia ?? '',
    motivoIngresso: educando.motivoIngresso ?? '',
    responsavel: responsavel ? responsavelFormDe(responsavel) : responsavelVazio(),
    pessoa: camposPessoaDe(educando),
  }
}

function responsavelParaEntrada(responsavel: ResponsavelFormState): ResponsavelInput {
  return {
    cpf: soDigitos(responsavel.cpf),
    nome: responsavel.nome.trim(),
    vinculo: responsavel.vinculo,
    rg: textoOuNulo(responsavel.rg),
    profissao: textoOuNulo(responsavel.profissao),
    tipoTrabalho: textoOuNulo(responsavel.tipoTrabalho),
    localTrabalho: textoOuNulo(responsavel.localTrabalho),
    telefoneTrabalho: textoOuNulo(responsavel.telefoneTrabalho),
    escolaridade: textoOuNulo(responsavel.escolaridade),
  }
}

function secoesEducando(educando: Educando): DetailSection[] {
  const secoesResponsaveis = educando.responsaveis.map((responsavel) => ({
    title: educando.responsaveis.length > 1 ? `Responsável · ${responsavel.vinculo ?? responsavel.nome}` : 'Responsável',
    items: [
      { label: 'Nome', value: responsavel.nome },
      { label: 'CPF', value: formatarCpf(responsavel.cpf) },
      { label: 'Parentesco', value: responsavel.vinculo },
      { label: 'RG', value: responsavel.rg },
      { label: 'Telefone (trabalho)', value: responsavel.telefoneTrabalho },
      { label: 'Profissão', value: responsavel.profissao },
      { label: 'Tipo de trabalho', value: responsavel.tipoTrabalho },
      { label: 'Local de trabalho', value: responsavel.localTrabalho },
      { label: 'Escolaridade', value: responsavel.escolaridade },
    ],
  }))

  return [
    {
      title: 'Cadastro',
      items: [
        { label: 'Status', value: statusConfig[educando.status].label },
        { label: 'Ingresso', value: dataOuVazio(educando.dataIngresso) },
        { label: 'Projetos', value: educando.projetos.map((projeto) => projeto.nome).join(', ') },
        { label: 'Motivo do ingresso', value: educando.motivoIngresso },
        { label: 'Observações', value: educando.observacoes },
      ],
    },
    ...secoesResponsaveis,
    {
      title: 'Situação socioeconômica',
      items: [
        { label: 'Situação', value: educando.situacaoSocioeconomica },
        { label: 'Pessoas na família', value: educando.numPessoasFamilia },
        {
          label: 'Renda familiar',
          value: educando.rendaFamiliar === null ? null : formatarMoeda(Number(educando.rendaFamiliar)),
        },
        { label: 'Programa de transferência', value: educando.programaTransferencia },
        { label: 'Moradia', value: educando.tipoMoradia },
      ],
    },
    ...secoesPessoa(educando),
  ]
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
  const [modalAberto, setModalAberto] = useState(false)
  // O educando em edição inteiro: o PUT substitui tudo, então os campos fora do formulário saem dele.
  const [educandoEmEdicao, setEducandoEmEdicao] = useState<Educando | null>(null)
  const [form, setForm] = useState<EducandoFormState>(criarFormVazio)
  // Muda a cada abertura do modal: remonta o formulário e fecha de novo as seções opcionais.
  const [aberturaDoModal, setAberturaDoModal] = useState(0)
  const [erros, setErros] = useState<Partial<Record<CampoComErro, string>>>({})
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set())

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
   * O backend substitui o responsável inteiro com o que vai no corpo, e o mesmo responsável pode
   * ser de mais de um educando (irmãos). Ao digitar o CPF de um já cadastrado, o formulário
   * puxa os dados dele, para salvar não apagar o que já existe.
   */
  const responsavelConhecido = (cpf: string) =>
    educandos.flatMap((educando) => educando.responsaveis).find((responsavel) => responsavel.cpf === cpf)

  const abrirModal = (educando: Educando | null) => {
    setEducandoEmEdicao(educando)
    setForm(educando ? formDe(educando) : criarFormVazio())
    setErros({})
    setAberturaDoModal((atual) => atual + 1)
    setModalAberto(true)
  }

  const abrirModalCriacao = () => abrirModal(null)
  const abrirModalEdicao = (educando: Educando) => abrirModal(educando)

  function atualizarCampo<K extends CampoTexto>(campo: K) {
    return (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const valor = event.target.value as EducandoFormState[K]
      setForm((atual) => ({ ...atual, [campo]: valor }))
    }
  }

  function atualizarResponsavel<K extends keyof ResponsavelFormState>(campo: K) {
    return (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const valor = event.target.value
      setForm((atual) => ({ ...atual, responsavel: { ...atual.responsavel, [campo]: valor } }))
    }
  }

  const atualizarCpfResponsavel = (event: ChangeEvent<HTMLInputElement>) => {
    const valor = event.target.value
    setForm((atual) => {
      const cpf = soDigitos(valor)
      const conhecido = cpf.length === 11 ? responsavelConhecido(cpf) : undefined
      if (conhecido && cpf !== soDigitos(atual.responsavel.cpf)) {
        // O parentesco é com este educando: fica o do formulário.
        return {
          ...atual,
          responsavel: { ...responsavelFormDe(conhecido), cpf: valor, vinculo: atual.responsavel.vinculo },
        }
      }
      return { ...atual, responsavel: { ...atual.responsavel, cpf: valor } }
    })
  }

  const atualizarPessoa = (campo: CampoPessoa, valor: string) =>
    setForm((atual) => ({ ...atual, pessoa: { ...atual.pessoa, [campo]: valor } }))

  const validar = (): boolean => {
    const novosErros: Partial<Record<CampoComErro, string>> = {}
    if (!form.nome.trim()) novosErros.nome = 'Informe o nome completo.'
    if (!form.cpf.trim()) novosErros.cpf = 'Informe o CPF.'
    else if (soDigitos(form.cpf).length !== 11) novosErros.cpf = 'O CPF deve ter 11 dígitos.'
    if (!form.nascimento) novosErros.nascimento = 'Informe a data de nascimento.'
    if (form.projetoIds.length === 0) novosErros.projetoIds = 'Selecione ao menos um projeto.'
    if (!form.responsavel.nome.trim()) novosErros.responsavelNome = 'Informe o responsável.'
    if (!form.responsavel.cpf.trim()) novosErros.responsavelCpf = 'Informe o CPF do responsável.'
    else if (soDigitos(form.responsavel.cpf).length !== 11)
      novosErros.responsavelCpf = 'O CPF deve ter 11 dígitos.'
    setErros(novosErros)
    return Object.keys(novosErros).length === 0
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!validar()) return

    const base = educandoEmEdicao ? paraEntrada(educandoEmEdicao) : undefined
    const dadosDoFormulario: AtualizarEducando = {
      ...base,
      ...camposPessoaParaEntrada(form.pessoa),
      nome: form.nome.trim(),
      nascimento: form.nascimento,
      celular: textoOuNulo(form.celular),
      email: textoOuNulo(form.email),
      dataIngresso: form.dataIngresso || null,
      status: form.status,
      observacoes: textoOuNulo(form.observacoes),
      situacaoSocioeconomica: textoOuNulo(form.situacaoSocioeconomica),
      numPessoasFamilia: form.numPessoasFamilia === '' ? null : Number(form.numPessoasFamilia),
      rendaFamiliar: form.rendaFamiliar || null,
      programaTransferencia: textoOuNulo(form.programaTransferencia),
      tipoMoradia: textoOuNulo(form.tipoMoradia),
      motivoIngresso: textoOuNulo(form.motivoIngresso),
      // Um responsável por educando: salvar deixa só este vínculo.
      responsaveis: [responsavelParaEntrada(form.responsavel)],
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
      key: 'expandir',
      header: '',
      width: '48px',
      render: (row) => (
        <BotaoExpandir
          aberto={abertos.has(row.cpf)}
          nome={row.nome}
          onClick={() => setAbertos((atual) => alternarNoConjunto(atual, row.cpf))}
        />
      ),
    },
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
            renderExpandedRow={(row) =>
              abertos.has(row.cpf) ? <DetailList className="p-4" sections={secoesEducando(row)} /> : null
            }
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
        size="lg"
        title={educandoEmEdicao === null ? 'Cadastrar Educando' : 'Editar Educando'}
      >
        <form key={aberturaDoModal} className="flex flex-col gap-5" onSubmit={handleSubmit}>
          <FormSection title="Identificação">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField
                label="Nome completo *"
                placeholder="Nome completo"
                maxLength={100}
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
                maxLength={20}
                value={form.celular}
                onChange={atualizarCampo('celular')}
              />
              <TextField
                label="E-mail"
                type="email"
                placeholder="email@exemplo.com"
                value={form.email}
                onChange={atualizarCampo('email')}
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

            <Textarea
              label="Observações"
              rows={3}
              placeholder="Alergias, necessidades especiais, informações relevantes..."
              value={form.observacoes}
              onChange={atualizarCampo('observacoes')}
            />
          </FormSection>

          <FormSection title="Responsável">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <TextField
                label="Nome *"
                placeholder="Nome do responsável"
                maxLength={100}
                value={form.responsavel.nome}
                onChange={atualizarResponsavel('nome')}
                error={erros.responsavelNome}
              />
              <TextField
                label="CPF *"
                placeholder="000.000.000-00"
                hint="Se já cadastrado, os dados dele são preenchidos."
                value={form.responsavel.cpf}
                onChange={atualizarCpfResponsavel}
                error={erros.responsavelCpf}
              />
              <Select
                label="Parentesco"
                options={parentescoOptions(form.responsavel.vinculo)}
                value={form.responsavel.vinculo}
                onChange={atualizarResponsavel('vinculo')}
              />
            </div>
          </FormSection>

          <FormSection title="Mais dados do responsável" description="Documento, trabalho e escolaridade" collapsible>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField label="RG" maxLength={20} value={form.responsavel.rg} onChange={atualizarResponsavel('rg')} />
              <TextField
                label="Telefone do trabalho"
                placeholder="(00) 0000-0000"
                maxLength={20}
                value={form.responsavel.telefoneTrabalho}
                onChange={atualizarResponsavel('telefoneTrabalho')}
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <TextField
                label="Profissão"
                maxLength={100}
                value={form.responsavel.profissao}
                onChange={atualizarResponsavel('profissao')}
              />
              <TextField
                label="Tipo de trabalho"
                suggestions={tiposTrabalho}
                maxLength={100}
                value={form.responsavel.tipoTrabalho}
                onChange={atualizarResponsavel('tipoTrabalho')}
              />
              <TextField
                label="Local de trabalho"
                maxLength={100}
                value={form.responsavel.localTrabalho}
                onChange={atualizarResponsavel('localTrabalho')}
              />
            </div>
            <TextField
              label="Escolaridade"
              suggestions={ESCOLARIDADES}
              maxLength={100}
              value={form.responsavel.escolaridade}
              onChange={atualizarResponsavel('escolaridade')}
            />
          </FormSection>

          <FormSection title="Situação socioeconômica" description="Família, renda, moradia e ingresso" collapsible>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <TextField
                label="Situação"
                suggestions={situacoesSocioeconomicas}
                maxLength={40}
                value={form.situacaoSocioeconomica}
                onChange={atualizarCampo('situacaoSocioeconomica')}
              />
              <TextField
                label="Pessoas na família"
                inputMode="numeric"
                maxLength={3}
                value={form.numPessoasFamilia}
                onChange={(event) => setForm((atual) => ({ ...atual, numPessoasFamilia: soDigitos(event.target.value) }))}
              />
              <CurrencyField
                label="Renda familiar"
                value={Number(form.rendaFamiliar) || 0}
                onChange={(valor) => {
                  // DECIMAL(10,2) no banco: acima disso o backend recusa.
                  if (valor > RENDA_MAXIMA) return
                  setForm((atual) => ({ ...atual, rendaFamiliar: valor ? valor.toFixed(2) : '' }))
                }}
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField
                label="Programa de transferência de renda"
                suggestions={programasTransferencia}
                maxLength={100}
                value={form.programaTransferencia}
                onChange={atualizarCampo('programaTransferencia')}
              />
              <TextField
                label="Moradia"
                suggestions={tiposMoradia}
                maxLength={50}
                value={form.tipoMoradia}
                onChange={atualizarCampo('tipoMoradia')}
              />
            </div>
            <TextField
              label="Motivo do ingresso"
              maxLength={255}
              value={form.motivoIngresso}
              onChange={atualizarCampo('motivoIngresso')}
            />
          </FormSection>

          <CamposPessoa valores={form.pessoa} onChange={atualizarPessoa} />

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
