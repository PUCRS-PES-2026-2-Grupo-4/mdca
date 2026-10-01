import { useState, type ChangeEvent, type FormEvent } from 'react'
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
import { PencilIcon } from '../../../components/icons/pencil-icon/index.tsx'
import { TrashIcon } from '../../../components/icons/trash-icon/index.tsx'
import { useTheme } from '../../../lib/use-theme.ts'
import { ActionBar } from '../../../components/layout/action-bar/index.tsx'
import ThemeToggle from '../../../components/toggles/theme-toggle/index.tsx'
import FilterMenu from '../../../components/filters/filter-menu/index.tsx'

type TipoMembro = 'funcionario' | 'voluntario'

type Membro = {
  cpf: string
  nome: string
  email: string
  telefone: string
  tipo: TipoMembro
  cnpj?: string
  ctps?: string
  projetosVinculados: string[]
}

const tipoConfig: Record<TipoMembro, { label: string; color: StatusBadgeColor }> = {
  funcionario: { label: 'Funcionário', color: 'info' },
  voluntario: { label: 'Voluntário', color: 'warning' },
}

const tipoOptions = Object.entries(tipoConfig).map(([value, { label }]) => ({ value, label }))

// Mock local dos projetos existentes, só para preencher "Projetos vinculados".
const projetosDisponiveis = [
  { value: 'Reforço Escolar', label: 'Reforço Escolar' },
  { value: 'Futsal Comunitário', label: 'Futsal Comunitário' },
  { value: 'Oficina de Teatro', label: 'Oficina de Teatro' },
  { value: 'Inclusão Digital', label: 'Inclusão Digital' },
  { value: 'Saúde em Movimento', label: 'Saúde em Movimento' },
]

// Mock local só para a tela funcionar antes de existir
const membrosIniciais: Membro[] = [
  {
    cpf: '111.111.111-11',
    nome: 'Ana Ferreira',
    email: 'ana@ong.org',
    telefone: '(11) 91111-0001',
    tipo: 'funcionario',
    cnpj: '11.111.111/0001-11',
    ctps: '1111111',
    projetosVinculados: ['Reforço Escolar', 'Inclusão Digital'],
  },
  {
    cpf: '222.222.222-22',
    nome: 'Diana Souza',
    email: 'diana@email.com',
    telefone: '(11) 91111-0002',
    tipo: 'voluntario',
    projetosVinculados: ['Oficina de Teatro', 'Saúde em Movimento'],
  },
  {
    cpf: '333.333.333-33',
    nome: 'Carlos Mendes',
    email: 'carlos@ong.org',
    telefone: '(11) 91111-0003',
    tipo: 'funcionario',
    cnpj: '33.333.333/0001-33',
    ctps: '3333333',
    projetosVinculados: ['Futsal Comunitário'],
  },
  {
    cpf: '444.444.444-44',
    nome: 'Fernanda Costa',
    email: 'fer@email.com',
    telefone: '(11) 91111-0004',
    tipo: 'voluntario',
    projetosVinculados: ['Saúde em Movimento', 'Reforço Escolar'],
  },
  {
    cpf: '555.555.555-55',
    nome: 'Eduardo Lima',
    email: 'edu@ong.org',
    telefone: '(11) 91111-0005',
    tipo: 'funcionario',
    cnpj: '55.555.555/0001-55',
    ctps: '5555555',
    projetosVinculados: ['Inclusão Digital'],
  },
  {
    cpf: '666.666.666-66',
    nome: 'Gabriel Nunes',
    email: 'gab@email.com',
    telefone: '(11) 91111-0006',
    tipo: 'voluntario',
    projetosVinculados: ['Reforço Escolar'],
  },
]

type MembroFormState = {
  cpf: string
  nome: string
  email: string
  telefone: string
  tipo: TipoMembro
  cnpj: string
  ctps: string
  projetosVinculados: string[]
}

const formVazio: MembroFormState = {
  cpf: '',
  nome: '',
  email: '',
  telefone: '',
  tipo: 'funcionario',
  cnpj: '',
  ctps: '',
  projetosVinculados: [],
}

function obterMesAnoAtual(): string {
  const formatado = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date())
  return formatado.charAt(0).toUpperCase() + formatado.slice(1)
}

function obterIniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/)
  const primeira = partes[0]?.[0] ?? ''
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : ''
  return (primeira + ultima).toUpperCase()
}

function GestaoEquipe() {
  const [filtroTipos, setFiltroTipos] = useState<TipoMembro[]>([])
  const [filtroProjetos, setFiltroProjetos] = useState<string[]>([])
  const [theme, setTheme] = useTheme()
  const [membros, setMembros] = useState<Membro[]>(membrosIniciais)
  const [modalAberto, setModalAberto] = useState(false)
  const [cpfEmEdicao, setCpfEmEdicao] = useState<string | null>(null)
  const [form, setForm] = useState<MembroFormState>(formVazio)
  const [erros, setErros] = useState<Partial<Record<keyof MembroFormState, string>>>({})
  const [membroParaExcluir, setMembroParaExcluir] = useState<Membro | null>(null)

  const abrirModalCriacao = () => {
    setCpfEmEdicao(null)
    setForm(formVazio)
    setErros({})
    setModalAberto(true)
  }

  const abrirModalEdicao = (membro: Membro) => {
    setCpfEmEdicao(membro.cpf)
    setForm({
      cpf: membro.cpf,
      nome: membro.nome,
      email: membro.email,
      telefone: membro.telefone,
      tipo: membro.tipo,
      cnpj: membro.cnpj ?? '',
      ctps: membro.ctps ?? '',
      projetosVinculados: membro.projetosVinculados,
    })
    setErros({})
    setModalAberto(true)
  }

  const fecharModal = () => setModalAberto(false)

  const abrirModalExclusao = (membro: Membro) => setMembroParaExcluir(membro)
  const fecharModalExclusao = () => setMembroParaExcluir(null)

  const confirmarExclusao = () => {
    if (!membroParaExcluir) return
    // trocar pelo DELETE de api/services/gestao/equipe quando existir.
    setMembros((atual) => atual.filter((item) => item.cpf !== membroParaExcluir.cpf))
    setMembroParaExcluir(null)
  }

  const alternarFiltroTipo = (valor: string) => {
    const tipo = valor as TipoMembro
    setFiltroTipos((atual) =>
      atual.includes(tipo) ? atual.filter((item) => item !== tipo) : [...atual, tipo],
    )
  }

  const alternarFiltroProjeto = (projeto: string) => {
    setFiltroProjetos((atual) =>
      atual.includes(projeto) ? atual.filter((item) => item !== projeto) : [...atual, projeto],
    )
  }

  const limparFiltros = () => {
    setFiltroTipos([])
    setFiltroProjetos([])
  }

  const temFiltroAtivo = filtroTipos.length > 0 || filtroProjetos.length > 0

  function atualizarCampo<K extends keyof MembroFormState>(campo: K) {
    return (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const valor = event.target.value as MembroFormState[K]
      setForm((atual) => ({ ...atual, [campo]: valor }))
    }
  }

  const alternarProjetoVinculado = (projeto: string) => {
  setForm((atual) => {
    const selecionado = atual.projetosVinculados.includes(projeto)

    return {
      ...atual,
      projetosVinculados: selecionado
        ? atual.projetosVinculados.filter((item) => item !== projeto)
        : [...atual.projetosVinculados, projeto],
    }
  })
}

  const validar = (): boolean => {
    const novosErros: Partial<Record<keyof MembroFormState, string>> = {}
    if (!form.nome.trim()) novosErros.nome = 'Informe o nome completo.'
    if (!form.cpf.trim()) novosErros.cpf = 'Informe o CPF.'
    setErros(novosErros)
    return Object.keys(novosErros).length === 0
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!validar()) return

    const dadosDoFormulario: Membro = {
      cpf: form.cpf.trim(),
      nome: form.nome.trim(),
      email: form.email.trim(),
      telefone: form.telefone.trim(),
      tipo: form.tipo,
      cnpj: form.tipo === 'funcionario' ? form.cnpj.trim() || undefined : undefined,
      ctps: form.tipo === 'funcionario' ? form.ctps.trim() || undefined : undefined,
      projetosVinculados: form.projetosVinculados,
    }

    if (cpfEmEdicao !== null) {
      // TODO: trocar pelo PUT/PATCH de api/services/gestao/equipe quando existir.
      setMembros((atual) => atual.map((membro) => (membro.cpf === cpfEmEdicao ? dadosDoFormulario : membro)))
    } else {
      // TODO: trocar pelo POST de api/services/gestao/equipe quando existir.
      setMembros((atual) => [dadosDoFormulario, ...atual])
    }

    setModalAberto(false)
  }
 
  const membrosFiltrados = membros.filter((membro) => {
    const passaTipo = filtroTipos.length === 0 || filtroTipos.includes(membro.tipo)
    const passaProjeto =
      filtroProjetos.length === 0 ||
      membro.projetosVinculados.some((projeto) => filtroProjetos.includes(projeto))
    return passaTipo && passaProjeto
  })

  const columns: DataTableColumn<Membro>[] = [
    {
      key: 'nome',
      header: 'Nome',
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-semibold text-primary">
            {obterIniciais(row.nome)}
          </span>
          <span className="font-semibold">{row.nome}</span>
        </div>
      ),
    },
    { key: 'cpf', header: 'CPF' },
    {
      key: 'tipo',
      header: 'Tipo',
      render: (row) => <StatusBadge label={tipoConfig[row.tipo].label} color={tipoConfig[row.tipo].color} />,
    },
    { key: 'email', header: 'E-mail' },
    { key: 'telefone', header: 'Telefone' },
    {
      key: 'projetos',
      header: 'Projetos',
      align: 'center',
      render: (row) => row.projetosVinculados.length,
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
      <PageHeader title="Equipe" subtitle={obterMesAnoAtual()} />
      <div className="mt-2 justify-end">
        <ActionBar leftContent={
          <>
            <Card title={'Filtros'}>
              <div className="flex flex-wrap items-center gap-2">
                <FilterMenu
                  label="Tipo"
                  options={tipoOptions}
                  selected={filtroTipos}
                  onToggle={alternarFiltroTipo}
                />
                <FilterMenu
                  label="Projetos"
                  options={projetosDisponiveis}
                  selected={filtroProjetos}
                  onToggle={alternarFiltroProjeto}
                />
                <Button type="button" size="sm" onClick={limparFiltros}>
                  Limpar filtros
                </Button>
              </div>
            </Card>
          </>
        }
        rightContent={
          <>
          <ThemeToggle theme={theme} onChange={setTheme} />
          <Button color="primary" onClick={abrirModalCriacao} className="self-start sm:self-auto">
            + Cadastrar
          </Button>
          </>
        }/>
      </div>


      <Card
        title={<span className="text-sm font-semibold uppercase tracking-wide">Funcionários e voluntários</span>}
        actions={<span className="text-sm text-base-content/60">{membrosFiltrados.length} membros</span>}
      >
        <DataTable
          columns={columns}
          rows={membrosFiltrados}
          getRowId={(row) => row.cpf}
          emptyMessage={
            temFiltroAtivo
              ? 'Nenhum membro encontrado com esses filtros.'
              : 'Nenhum membro cadastrado ainda.'
          }
          emptyAction={
            temFiltroAtivo ? (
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
        title={cpfEmEdicao === null ? 'Cadastrar Membro' : 'Editar Membro'}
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
              disabled={cpfEmEdicao !== null}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="E-mail"
              type="email"
              placeholder="email@exemplo.com"
              value={form.email}
              onChange={atualizarCampo('email')}
            />
            <TextField
              label="Telefone"
              placeholder="(00) 00000-0000"
              value={form.telefone}
              onChange={atualizarCampo('telefone')}
            />
          </div>

          <Select label="Tipo" options={tipoOptions} value={form.tipo} onChange={atualizarCampo('tipo')} />

          {form.tipo === 'funcionario' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField
                label="CNPJ"
                placeholder="00.000.000/0000-00"
                value={form.cnpj}
                onChange={atualizarCampo('cnpj')}
              />
              <TextField
                label="CTPS"
                placeholder="Número da CTPS"
                value={form.ctps}
                onChange={atualizarCampo('ctps')}
              />
            </div>
          )}

          <ChipGroup
            label="Projetos vinculados"
            options={projetosDisponiveis}
            selected={form.projetosVinculados}
            onToggle={alternarProjetoVinculado}
          />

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

      <Modal isOpen={membroParaExcluir !== null} onClose={fecharModalExclusao} title="Excluir Membro">
        <div className="mt-4 space-y-6">
          <p className="text-base-content/80">
            Tem certeza que deseja excluir <strong className="text-base-content">{membroParaExcluir?.nome}</strong>{' '}
            da equipe? Essa ação não pode ser desfeita.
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

export default GestaoEquipe