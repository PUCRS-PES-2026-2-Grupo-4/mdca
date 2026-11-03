import './styles.css'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import Button from '../../../components/buttons/button/index.tsx'
import IconButton from '../../../components/buttons/icon-button/index.tsx'
import Card from '../../../components/cards/card/index.tsx'
import { Modal } from '../../../components/modals/modal/index.tsx'
import { PageHeader } from '../../../components/layout/page-header/index.tsx'
import Select from '../../../components/inputs/select/index.tsx'
import TextField from '../../../components/inputs/text-field/index.tsx'
import DataTable, { type DataTableColumn } from '../../../components/tables/data-table/index.tsx'
import StatusBadge, { type StatusBadgeColor } from '../../../components/badges/status-badge/index.tsx'
import { PencilIcon } from '../../../components/icons/pencil-icon/index.tsx'
import ThemeToggle from '../../../components/toggles/theme-toggle/index.tsx'
import { useTheme } from '../../../lib/use-theme.ts'
import { ActionBar } from '../../../components/layout/action-bar/index.tsx'
import FilterMenu from '../../../components/filters/filter-menu/index.tsx'
// import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
// import { educandosQueryOptions } from '../../../api/services/gestao/educandos/listar-educandos.ts'
// import { criarEducando } from '../../../api/services/gestao/educandos/criar-educandos.ts'
// import { atualizarEducando } from '../../../api/services/gestao/educandos/atualizar-educandos.ts'
// import type { /*Educando*/ NovoEducando, AtualizarEducando } from '../../../api/services/gestao/educandos/types.ts'
// import { useToast } from '../../../components/feedback/toast/toast-context.ts'


type StatusEducandos = 'ativo' | 'inativo'

type Educando = {
  id: number
  nome: string
  dataNascimento: string // AAAA-MM-DD
  projeto: string
  responsavelNome: string
  parentesco: string
  contato: string
  ingresso: string // AAAA-MM-DD
  status: StatusEducandos
  observacoes?: string
}

const statusConfig: Record<StatusEducandos, { label: string; color: StatusBadgeColor }> = {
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
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

const parentescoOptions = ['Mãe', 'Pai', 'Avó', 'Avô', 'Tia', 'Tio', 'Outro'].map((valor) => ({
  value: valor,
  label: valor,
}))

// Mock local dos projetos existentes, só para preencher o campo "Projeto".
const projetosDisponiveis = [
  { value: '', label: 'Selecione um projeto' },
  { value: 'Reforço Escolar', label: 'Reforço Escolar' },
  { value: 'Futsal Comunitário', label: 'Futsal Comunitário' },
  { value: 'Oficina de Teatro', label: 'Oficina de Teatro' },
  { value: 'Inclusão Digital', label: 'Inclusão Digital' },
  { value: 'Saúde em Movimento', label: 'Saúde em Movimento' },
]

// Mock local só para a tela funcionar antes de existir a API.
const educandosIniciais: Educando[] = [
  { id: 1, nome: 'Lucas Oliveira', dataNascimento: '2014-11-05', projeto: 'Reforço Escolar', responsavelNome: 'Maria Oliveira', parentesco: 'Mãe', contato: '(11) 98765-4321', ingresso: '2026-03-10', status: 'ativo', observacoes: 'Dificuldade em matemática' },
  { id: 2, nome: 'Sofia Ramos', dataNascimento: '2013-11-12', projeto: 'Reforço Escolar', responsavelNome: 'João Ramos', parentesco: 'Pai', contato: '(11) 91234-5678', ingresso: '2026-03-10', status: 'ativo' },
  { id: 3, nome: 'Pedro Lima', dataNascimento: '2013-11-20', projeto: 'Reforço Escolar', responsavelNome: 'Claudia Lima', parentesco: 'Mãe', contato: '(11) 99988-7766', ingresso: '2026-03-15', status: 'ativo' },
  { id: 4, nome: 'Beatriz Santos', dataNascimento: '2011-11-03', projeto: 'Futsal Comunitário', responsavelNome: 'Roberto Santos', parentesco: 'Pai', contato: '(11) 97654-3210', ingresso: '2026-01-15', status: 'ativo' },
  { id: 5, nome: 'Gabriel Ferreira', dataNascimento: '2010-11-18', projeto: 'Futsal Comunitário', responsavelNome: 'Ana Ferreira', parentesco: 'Tia', contato: '(11) 95555-6666', ingresso: '2026-01-20', status: 'ativo' },
  { id: 6, nome: 'Laura Mendes', dataNascimento: '2012-11-25', projeto: 'Inclusão Digital', responsavelNome: 'Paulo Mendes', parentesco: 'Pai', contato: '(11) 93333-4444', ingresso: '2026-02-02', status: 'ativo' },
  { id: 7, nome: 'Matheus Costa', dataNascimento: '2013-11-08', projeto: 'Inclusão Digital', responsavelNome: 'Silvia Costa', parentesco: 'Mãe', contato: '(11) 92222-1111', ingresso: '2026-02-10', status: 'inativo' },
]

type EducandoFormState = {
  nome: string
  dataNascimento: string
  projeto: string
  responsavelNome: string
  parentesco: string
  contato: string
  ingresso: string
  status: StatusEducandos
  observacoes: string
}

function criarFormVazio(): EducandoFormState {
  return {
    observacoes: '',
    nome: '',
    dataNascimento: '',
    projeto: '',
    responsavelNome: '',
    parentesco: 'Mãe',
    contato: '',
    ingresso: new Date().toLocaleDateString('sv-SE'), // AAAA-MM-DD no fuso local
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
  const [busca, setBusca] = useState('')
  const [filtroFaixas, setFiltroFaixas] = useState<string[]>([])
  const [filtroStatus, setFiltroStatus] = useState<string[]>([])
  const [theme, setTheme] = useTheme()
  const [educandos, setEducandos] = useState<Educando[]>(educandosIniciais)
  const [modalAberto, setModalAberto] = useState(false)
  const [idEmEdicao, setIdEmEdicao] = useState<number | null>(null)
  const [form, setForm] = useState<EducandoFormState>(criarFormVazio)
  const [erros, setErros] = useState<Partial<Record<keyof EducandoFormState, string>>>({})

  const alternarItem = (valor: string, setLista: (fn: (atual: string[]) => string[]) => void) =>
    setLista((atual) => (atual.includes(valor) ? atual.filter((item) => item !== valor) : [...atual, valor]))

  const alternarFiltroFaixa = (valor: string) => alternarItem(valor, setFiltroFaixas)
  const alternarFiltroStatus = (valor: string) => alternarItem(valor, setFiltroStatus)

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

    const idade = calcularIdade(educando.dataNascimento)
    const passaFaixa =
      filtroFaixas.length === 0 ||
      faixasEtarias.some(
        (faixa) => filtroFaixas.includes(faixa.value) && idade >= faixa.min && idade <= faixa.max,
      )

    return passaBusca && passaStatus && passaFaixa
  })

  const totalAtivos = educandos.filter((item) => item.status === 'ativo').length

  const abrirModalCriacao = () => {
    setIdEmEdicao(null)
    setForm(criarFormVazio())
    setErros({})
    setModalAberto(true)
  }

  const abrirModalEdicao = (educando: Educando) => {
    setIdEmEdicao(educando.id)
    setForm({
      nome: educando.nome,
      dataNascimento: educando.dataNascimento,
      projeto: educando.projeto,
      responsavelNome: educando.responsavelNome,
      parentesco: educando.parentesco,
      contato: educando.contato,
      ingresso: educando.ingresso,
      status: educando.status,
      observacoes: educando.observacoes ?? '',
    })
    setErros({})
    setModalAberto(true)
  }

  const fecharModal = () => setModalAberto(false)

  function atualizarCampo<K extends keyof EducandoFormState>(campo: K) {
    return (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const valor = event.target.value as EducandoFormState[K]
      setForm((atual) => ({ ...atual, [campo]: valor }))
    }
  }

  const validar = (): boolean => {
    const novosErros: Partial<Record<keyof EducandoFormState, string>> = {}
    if (!form.nome.trim()) novosErros.nome = 'Informe o nome completo.'
    if (!form.dataNascimento) novosErros.dataNascimento = 'Informe a data de nascimento.'
    if (!form.projeto) novosErros.projeto = 'Selecione o projeto.'
    if (!form.responsavelNome.trim()) novosErros.responsavelNome = 'Informe o responsável.'
    setErros(novosErros)
    return Object.keys(novosErros).length === 0
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!validar()) return

    const dadosDoFormulario = {
      nome: form.nome.trim(),
      dataNascimento: form.dataNascimento,
      projeto: form.projeto,
      responsavelNome: form.responsavelNome.trim(),
      parentesco: form.parentesco,
      contato: form.contato.trim(),
      ingresso: form.ingresso,
      status: form.status,
      observacoes: form.observacoes.trim() || undefined,
    }

    if (idEmEdicao !== null) {
      // TODO: trocar pelo PUT/PATCH de api/services/gestao/educandos quando existir.
      setEducandos((atual) =>
        atual.map((item) => (item.id === idEmEdicao ? { ...dadosDoFormulario, id: idEmEdicao } : item)),
      )
    } else {
      // TODO: trocar pelo POST de api/services/gestao/educandos quando existir.
      setEducandos((atual) => {
        const proximoId = Math.max(0, ...atual.map((item) => item.id)) + 1
        return [{ ...dadosDoFormulario, id: proximoId }, ...atual]
      })
    }

    setModalAberto(false)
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
        <span className={`text-base-content/70 ${esmaecer(row)}`}>{formatarIdade(row.dataNascimento)}</span>
      ),
    },
    {
      key: 'projeto',
      header: 'Projeto',
      render: (row) => <span className={`text-sm text-base-content/60 ${esmaecer(row)}`}>{row.projeto}</span>,
    },
    {
      key: 'responsavel',
      header: 'Responsável',
      render: (row) => (
        <div className={esmaecer(row)}>
          <p className="text-xs font-semibold">{row.responsavelNome}</p>
          <p className="text-xs text-base-content/50">{row.parentesco}</p>
        </div>
      ),
    },
    {
      key: 'contato',
      header: 'Contato',
      render: (row) => <span className={`text-sm text-base-content/60 ${esmaecer(row)}`}>{row.contato}</span>,
    },
    {
      key: 'ingresso',
      header: 'Ingresso',
      render: (row) => (
        <span className={`text-sm text-base-content/80 ${esmaecer(row)}`}>{formatarData(row.ingresso)}</span>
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
          getRowId={(row) => String(row.id)}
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

      <Modal
        isOpen={modalAberto}
        onClose={fecharModal}
        title={idEmEdicao === null ? 'Cadastrar Educando' : 'Editar Educando'}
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
              label="Data de nascimento *"
              type="date"
              value={form.dataNascimento}
              onChange={atualizarCampo('dataNascimento')}
              error={erros.dataNascimento}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Projeto *"
              options={projetosDisponiveis}
              value={form.projeto}
              onChange={atualizarCampo('projeto')}
              error={erros.projeto}
            />
            <Select label="Status" options={statusOptions} value={form.status} onChange={atualizarCampo('status')} />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="Responsável *"
              placeholder="Nome do responsável"
              value={form.responsavelNome}
              onChange={atualizarCampo('responsavelNome')}
              error={erros.responsavelNome}
            />
            <Select
              label="Parentesco"
              options={parentescoOptions}
              value={form.parentesco}
              onChange={atualizarCampo('parentesco')}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="Contato"
              placeholder="(00) 00000-0000"
              value={form.contato}
              onChange={atualizarCampo('contato')}
            />
            <TextField
              label="Data de ingresso"
              type="date"
              value={form.ingresso}
              onChange={atualizarCampo('ingresso')}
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
            <Button type="submit" color="primary" className="flex-1">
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
