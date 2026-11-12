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
import { TrashIcon } from '../../../components/icons/trash-icon/index.tsx'
import { useTheme } from '../../../lib/use-theme.ts'
import { ActionBar } from '../../../components/layout/action-bar/index.tsx'
import ThemeToggle from '../../../components/toggles/theme-toggle/index.tsx'
import FilterMenu from '../../../components/filters/filter-menu/index.tsx'
import { useToast } from '../../../components/feedback/toast/toast-context.ts'
import { mensagemDeErro } from '../../../api/client/index.ts'
import { equipeQueryOptions } from '../../../api/services/gestao/equipe/listar-equipe.ts'
import { criarFuncionario } from '../../../api/services/gestao/equipe/criar-equipe.ts'
import { atualizarFuncionario, paraEntrada } from '../../../api/services/gestao/equipe/atualizar-equipe.ts'
import { removerFuncionario } from '../../../api/services/gestao/equipe/remover-equipe.ts'
import type {
  AtualizarFuncionario,
  Funcionario,
  TipoFuncionario,
} from '../../../api/services/gestao/equipe/types.ts'
import { projetosQueryOptions } from '../../../api/services/gestao/projetos/listar-projetos.ts'
import { invalidarGestao } from '../../../api/services/gestao/invalidar.ts'
import { formatarCpf } from '../../../lib/format.ts'

const tipoConfig: Record<TipoFuncionario, { label: string; color: StatusBadgeColor }> = {
  clt: { label: 'CLT', color: 'info' },
  pj: { label: 'PJ', color: 'info' },
  voluntario: { label: 'Voluntário', color: 'warning' },
}

const tipoOptions = Object.entries(tipoConfig).map(([value, { label }]) => ({ value, label }))

// Placeholder visual único pra célula sem valor (mesmo padrão de Projetos).
function celulaOuPlaceholder(valor?: string | null) {
  return valor ? valor : <span className="text-base-content/40">—</span>
}

type MembroFormState = {
  cpf: string
  nome: string
  email: string
  celular: string
  tipo: TipoFuncionario
  cnpj: string
  ctps: string
  projetoIds: string[]
}

const formVazio: MembroFormState = {
  cpf: '',
  nome: '',
  email: '',
  celular: '',
  tipo: 'clt',
  cnpj: '',
  ctps: '',
  projetoIds: [],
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
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [filtroTipos, setFiltroTipos] = useState<TipoFuncionario[]>([])
  const [filtroProjetos, setFiltroProjetos] = useState<string[]>([])
  const [theme, setTheme] = useTheme()
  const [modalAberto, setModalAberto] = useState(false)
  // O membro em edição inteiro: o PUT substitui tudo, então os campos fora do formulário saem dele.
  const [membroEmEdicao, setMembroEmEdicao] = useState<Funcionario | null>(null)
  const [form, setForm] = useState<MembroFormState>(formVazio)
  const [erros, setErros] = useState<Partial<Record<keyof MembroFormState, string>>>({})
  const [membroParaExcluir, setMembroParaExcluir] = useState<Funcionario | null>(null)

  const equipeQuery = useQuery(equipeQueryOptions())
  const membros = equipeQuery.data ?? []
  const { data: projetos = [] } = useQuery(projetosQueryOptions())
  const projetoOptions = projetos.map((projeto) => ({ value: String(projeto.id), label: projeto.nome }))

  const fecharModal = () => setModalAberto(false)
  const avisarErro = (padrao: string) => (erro: unknown) => showToast(mensagemDeErro(erro, padrao), 'error')

  const criar = useMutation({
    mutationFn: criarFuncionario,
    onSuccess: async () => {
      await invalidarGestao(queryClient)
      fecharModal()
      showToast('Membro cadastrado.')
    },
    onError: avisarErro('Erro ao cadastrar membro.'),
  })

  const atualizar = useMutation({
    mutationFn: ({ cpf, dados }: { cpf: string; dados: AtualizarFuncionario }) => atualizarFuncionario(cpf, dados),
    onSuccess: async () => {
      await invalidarGestao(queryClient)
      fecharModal()
      showToast('Membro atualizado.')
    },
    onError: avisarErro('Erro ao atualizar membro.'),
  })

  const remover = useMutation({
    mutationFn: removerFuncionario,
    onSuccess: async () => {
      await invalidarGestao(queryClient)
      showToast('Membro removido.')
    },
    onError: avisarErro('Erro ao remover membro.'),
  })

  const abrirModalCriacao = () => {
    setMembroEmEdicao(null)
    setForm(formVazio)
    setErros({})
    setModalAberto(true)
  }

  const abrirModalEdicao = (membro: Funcionario) => {
    setMembroEmEdicao(membro)
    setForm({
      cpf: formatarCpf(membro.cpf),
      nome: membro.nome,
      email: membro.email ?? '',
      celular: membro.celular ?? '',
      tipo: membro.tipo ?? 'clt',
      cnpj: membro.cnpj ?? '',
      ctps: membro.ctps ?? '',
      projetoIds: membro.projetos.map((projeto) => String(projeto.id)),
    })
    setErros({})
    setModalAberto(true)
  }

  const abrirModalExclusao = (membro: Funcionario) => setMembroParaExcluir(membro)
  const fecharModalExclusao = () => setMembroParaExcluir(null)

  const confirmarExclusao = () => {
    if (!membroParaExcluir) return
    remover.mutate(membroParaExcluir.cpf, { onSettled: () => setMembroParaExcluir(null) })
  }

  const alternarFiltroTipo = (valor: string) => {
    const tipo = valor as TipoFuncionario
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
    const selecionado = atual.projetoIds.includes(projeto)

    return {
      ...atual,
      projetoIds: selecionado
        ? atual.projetoIds.filter((item) => item !== projeto)
        : [...atual.projetoIds, projeto],
    }
  })
}

  const validar = (): boolean => {
    const novosErros: Partial<Record<keyof MembroFormState, string>> = {}
    if (!form.nome.trim()) novosErros.nome = 'Informe o nome completo.'
    if (!form.cpf.trim()) novosErros.cpf = 'Informe o CPF.'
    else if (form.cpf.replace(/\D/g, '').length !== 11) novosErros.cpf = 'O CPF deve ter 11 dígitos.'
    setErros(novosErros)
    return Object.keys(novosErros).length === 0
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!validar()) return

    const remunerado = form.tipo !== 'voluntario'
    const dadosDoFormulario: AtualizarFuncionario = {
      ...(membroEmEdicao ? paraEntrada(membroEmEdicao) : {}),
      nome: form.nome.trim(),
      email: form.email.trim() || null,
      celular: form.celular.trim() || null,
      tipo: form.tipo,
      cnpj: remunerado ? form.cnpj.trim() || null : null,
      ctps: remunerado ? form.ctps.trim() || null : null,
      projetoIds: form.projetoIds.map(Number),
    }

    if (membroEmEdicao !== null) {
      atualizar.mutate({ cpf: membroEmEdicao.cpf, dados: dadosDoFormulario })
    } else {
      criar.mutate({ ...dadosDoFormulario, cpf: form.cpf.trim() })
    }
  }

  const membrosFiltrados = membros.filter((membro) => {
    const passaTipo = filtroTipos.length === 0 || (membro.tipo !== null && filtroTipos.includes(membro.tipo))
    const passaProjeto =
      filtroProjetos.length === 0 ||
      membro.projetos.some((projeto) => filtroProjetos.includes(String(projeto.id)))
    return passaTipo && passaProjeto
  })

  const columns: DataTableColumn<Funcionario>[] = [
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
    { key: 'cpf', header: 'CPF', render: (row) => formatarCpf(row.cpf) },
    {
      key: 'tipo',
      header: 'Tipo',
      render: (row) =>
        row.tipo ? (
          <StatusBadge label={tipoConfig[row.tipo].label} color={tipoConfig[row.tipo].color} />
        ) : (
          celulaOuPlaceholder(null)
        ),
    },
    { key: 'email', header: 'E-mail', render: (row) => celulaOuPlaceholder(row.email) },
    { key: 'celular', header: 'Telefone', render: (row) => celulaOuPlaceholder(row.celular) },
    {
      key: 'projetos',
      header: 'Projetos',
      align: 'center',
      render: (row) => row.projetos.length,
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
            <div className="flex flex-wrap items-center gap-2">
              <FilterMenu
                label="Tipo"
                options={tipoOptions}
                selected={filtroTipos}
                onToggle={alternarFiltroTipo}
              />
              <FilterMenu
                label="Projetos"
                options={projetoOptions}
                selected={filtroProjetos}
                onToggle={alternarFiltroProjeto}
              />
              {temFiltroAtivo && (
                <Button type="button" size="sm" onClick={limparFiltros}>
                  Limpar filtros
                </Button>
              )}
            </div>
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

      {equipeQuery.isError ? (
        <ErrorState
          title="Não foi possível carregar a equipe"
          message={mensagemDeErro(equipeQuery.error)}
          retrying={equipeQuery.isFetching}
          onRetry={() => void equipeQuery.refetch()}
        />
      ) : (
        <Card
          title={<span className="text-sm font-semibold uppercase tracking-wide">Funcionários e voluntários</span>}
          actions={<span className="text-sm text-base-content/60">{membrosFiltrados.length} membros</span>}
        >
          <DataTable
            columns={columns}
            rows={membrosFiltrados}
            getRowId={(row) => row.cpf}
            loading={equipeQuery.isPending}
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
      )}

      <Modal
        isOpen={modalAberto}
        onClose={fecharModal}
        title={membroEmEdicao === null ? 'Cadastrar Membro' : 'Editar Membro'}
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
              disabled={membroEmEdicao !== null}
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
              value={form.celular}
              onChange={atualizarCampo('celular')}
            />
          </div>

          <Select label="Tipo" options={tipoOptions} value={form.tipo} onChange={atualizarCampo('tipo')} />

          {form.tipo !== 'voluntario' && (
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
            options={projetoOptions}
            selected={form.projetoIds}
            onToggle={alternarProjetoVinculado}
          />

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

export default GestaoEquipe
