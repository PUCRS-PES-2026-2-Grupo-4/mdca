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
import { TrashIcon } from '../../../components/icons/trash-icon/index.tsx'

// `funcao`, `status`, `data_ingresso` e a distinção "voluntário" não existem
// no create_tables.sql: `pessoa` cobre nome/email/telefone, `funcionario`
// só diferencia quem é funcionário formal (cnpj/ctps) e não modela
// voluntário nenhum, e os projetos vinculados viriam de
// `participacao_pessoa_projeto` (join com `projeto`). Mantido assim para
// bater com o layout aprovado; alinhar com o backend quando o endpoint
// de equipe existir.
type TipoMembro = 'funcionario' | 'voluntario'
type StatusMembro = 'ativo' | 'inativo'

type Membro = {
  id: number
  nome: string
  funcao: string
  tipo: TipoMembro
  status: StatusMembro
  email: string
  telefone: string
  dataIngresso: string
  projetosVinculados: string[]
}

const tipoLabel: Record<TipoMembro, { label: string; color: StatusBadgeColor }> = {
  funcionario: { label: 'Funcionário', color: 'info' },
  voluntario: { label: 'Voluntário', color: 'warning' },
}

const tipoOptions = Object.entries(tipoLabel).map(([value, { label }]) => ({value, label,}))

const statusConfig: Record<StatusMembro, { label: string; color: StatusBadgeColor }> = {
  ativo: { label: 'Ativo', color: 'success' },
  inativo: { label: 'Inativo', color: 'error' },
}

const statusOptions = Object.entries(statusConfig).map(([value, { label }]) => ({ value, label }))

// Mock local dos projetos existentes, só para preencher o seletor de "Projetos vinculados".
const projetosDisponiveis = [
  'Reforço Escolar',
  'Futsal Comunitário',
  'Oficina de Teatro',
  'Inclusão Digital',
  'Saúde em Movimento',
]

// Mock local só para a tela funcionar antes de existir
const membrosIniciais: Membro[] = [
  {
    id: 1,
    nome: 'Ana Ferreira',
    funcao: 'Coordenadora Pedagógica',
    tipo: 'funcionario',
    status: 'ativo',
    email: 'ana@ong.org',
    telefone: '(11) 91111-0001',
    dataIngresso: '01/01/2025',
    projetosVinculados: ['Reforço Escolar', 'Inclusão Digital'],
  },
  {
    id: 2,
    nome: 'Diana Souza',
    funcao: 'Professora de Teatro',
    tipo: 'voluntario',
    status: 'ativo',
    email: 'diana@email.com',
    telefone: '(11) 91111-0002',
    dataIngresso: '01/06/2025',
    projetosVinculados: ['Oficina de Teatro', 'Saúde em Movimento'],
  },
  {
    id: 3,
    nome: 'Carlos Mendes',
    funcao: 'Técnico de Futsal',
    tipo: 'funcionario',
    status: 'ativo',
    email: 'carlos@ong.org',
    telefone: '(11) 91111-0003',
    dataIngresso: '15/01/2026',
    projetosVinculados: ['Futsal Comunitário'],
  },
  {
    id: 4,
    nome: 'Fernanda Costa',
    funcao: 'Enfermeira Voluntária',
    tipo: 'voluntario',
    status: 'ativo',
    email: 'fer@email.com',
    telefone: '(11) 91111-0004',
    dataIngresso: '05/01/2026',
    projetosVinculados: ['Saúde em Movimento', 'Reforço Escolar'],
  },
  {
    id: 5,
    nome: 'Eduardo Lima',
    funcao: 'Instrutor de Informática',
    tipo: 'funcionario',
    status: 'ativo',
    email: 'edu@ong.org',
    telefone: '(11) 91111-0005',
    dataIngresso: '28/01/2026',
    projetosVinculados: ['Inclusão Digital'],
  },
  {
    id: 6,
    nome: 'Gabriel Nunes',
    funcao: 'Monitor',
    tipo: 'voluntario',
    status: 'inativo',
    email: 'gab@email.com',
    telefone: '(11) 91111-0006',
    dataIngresso: '02/02/2026',
    projetosVinculados: ['Reforço Escolar'],
  },
]

type MembroFormState = {
  nome: string
  funcao: string
  tipo: TipoMembro
  status: StatusMembro
  email: string
  telefone: string
  dataIngresso: string
  projetosVinculados: string[]
}

const formVazio: MembroFormState = {
  nome: '',
  funcao: '',
  tipo: 'funcionario',
  status: 'ativo',
  email: '',
  telefone: '',
  dataIngresso: '',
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
  const [membros, setMembros] = useState<Membro[]>(membrosIniciais)
  const [modalAberto, setModalAberto] = useState(false)
  const [membroEmEdicaoId, setMembroEmEdicaoId] = useState<number | null>(null)
  const [form, setForm] = useState<MembroFormState>(formVazio)
  const [erros, setErros] = useState<Partial<Record<keyof MembroFormState, string>>>({})
  const [membroParaExcluir, setMembroParaExcluir] = useState<Membro | null>(null)

  const abrirModalCriacao = () => {
    setMembroEmEdicaoId(null)
    setForm(formVazio)
    setErros({})
    setModalAberto(true)
  }

  const abrirModalEdicao = (membro: Membro) => {
    setMembroEmEdicaoId(membro.id)
    setForm({
      nome: membro.nome,
      funcao: membro.funcao,
      tipo: membro.tipo,
      status: membro.status,
      email: membro.email,
      telefone: membro.telefone,
      dataIngresso: membro.dataIngresso,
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
    //trocar pelo DELETE de api/services/gestao/equipe quando existir.
    setMembros((atual) => atual.filter((item) => item.id !== membroParaExcluir.id))
    setMembroParaExcluir(null)
  }

  function atualizarCampo<K extends keyof MembroFormState>(campo: K) {
    return (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const valor = event.target.value as MembroFormState[K]
      setForm((atual) => ({ ...atual, [campo]: valor }))
    }
  }

  const alternarProjetoVinculado = (projeto: string) => {
    setForm((atual) => {
      const jaSelecionado = atual.projetosVinculados.includes(projeto)
      return {
        ...atual,
        projetosVinculados: jaSelecionado
          ? atual.projetosVinculados.filter((item) => item !== projeto)
          : [...atual.projetosVinculados, projeto],
      }
    })
  }

  const validar = (): boolean => {
    const novosErros: Partial<Record<keyof MembroFormState, string>> = {}
    if (!form.nome.trim()) novosErros.nome = 'Informe o nome completo.'
    if (!form.funcao.trim()) novosErros.funcao = 'Informe a função.'
    setErros(novosErros)
    return Object.keys(novosErros).length === 0
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!validar()) return

    const dadosDoFormulario = {
      nome: form.nome.trim(),
      funcao: form.funcao.trim(),
      tipo: form.tipo,
      status: form.status,
      email: form.email.trim(),
      telefone: form.telefone.trim(),
      dataIngresso: form.dataIngresso,
      projetosVinculados: form.projetosVinculados,
    }

    if (membroEmEdicaoId !== null) {
      //trocar pelo PUT/PATCH de api/services/gestao/equipe quando existir.
      setMembros((atual) =>
        atual.map((membro) => (membro.id === membroEmEdicaoId ? { ...membro, ...dadosDoFormulario } : membro)),
      )
    } else {
      //trocar pelo POST de api/services/gestao/equipe quando existir.
      const novoMembro: Membro = {
        id: Math.max(0, ...membros.map((membro) => membro.id)) + 1,
        ...dadosDoFormulario,
      }
      setMembros((atual) => [novoMembro, ...atual])
    }

    setModalAberto(false)
  }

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
    { key: 'funcao', header: 'Função' },
    {
      key: 'tipo',
      header: 'Tipo',
      render: (row) => <StatusBadge label={tipoLabel[row.tipo].label} color={tipoLabel[row.tipo].color} />,
    },
    { key: 'email', header: 'E-mail' },
    { key: 'telefone', header: 'Telefone' },
    { key: 'dataIngresso', header: 'Ingresso' },
    {
      key: 'projetos',
      header: 'Projetos',
      align: 'center',
      render: (row) => row.projetosVinculados.length,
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
    <main className="flex flex-col gap-6">
      <div className="px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <PageHeader title="Equipe" subtitle={obterMesAnoAtual()} />

          <Button color="primary" onClick={abrirModalCriacao} className="self-start sm:self-auto">
            + Cadastrar
          </Button>
        </div>
      </div>

      <Card
        title={<span className="text-sm font-semibold uppercase tracking-wide">Funcionários e voluntários</span>}
        actions={
          <span className="text-sm text-base-content/60">
            {membros.filter((membro) => membro.status === 'ativo').length} ativos
          </span>
        }
      >
        <DataTable
          columns={columns}
          rows={membros}
          getRowId={(row) => row.id}
          emptyMessage="Nenhum membro cadastrado ainda."
          emptyAction={
            <Button color="primary" size="sm" onClick={abrirModalCriacao}>
              + Cadastrar
            </Button>
          }
        />
      </Card>

      <Modal
        isOpen={modalAberto}
        onClose={fecharModal}
        title={membroEmEdicaoId === null ? 'Cadastrar Membro' : 'Editar Membro'}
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
              label="Função *"
              placeholder="Ex: Monitor, Instrutor..."
              value={form.funcao}
              onChange={atualizarCampo('funcao')}
              error={erros.funcao}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select label="Tipo" options={tipoOptions} value={form.tipo} onChange={atualizarCampo('tipo')} />
            <Select label="Status" options={statusOptions} value={form.status} onChange={atualizarCampo('status')} />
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

          <TextField
            label="Data de ingresso"
            placeholder="DD/MM/AAAA"
            value={form.dataIngresso}
            onChange={atualizarCampo('dataIngresso')}
          />

          <fieldset className="fieldset">
            <legend className="fieldset-label">Projetos vinculados</legend>
            <div className="flex flex-wrap gap-2">
              {projetosDisponiveis.map((projeto) => {
                const selecionado = form.projetosVinculados.includes(projeto)
                return (
                  <button
                    key={projeto}
                    type="button"
                    aria-pressed={selecionado}
                    onClick={() => alternarProjetoVinculado(projeto)}
                    className={`btn btn-sm rounded-full ${selecionado ? 'btn-primary' : 'btn-outline'}`}
                  >
                    {projeto}
                  </button>
                )
              })}
            </div>
          </fieldset>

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