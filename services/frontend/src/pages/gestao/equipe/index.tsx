import { useState, type ChangeEvent, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '../../../components/buttons/button/index.tsx'
import IconButton from '../../../components/buttons/icon-button/index.tsx'
import Card from '../../../components/cards/card/index.tsx'
import { Modal } from '../../../components/modals/modal/index.tsx'
import ConfirmDialog from '../../../components/modals/confirm-dialog/index.tsx'
import { PageHeader } from '../../../components/layout/page-header/index.tsx'
import ChipGroup from '../../../components/filters/chip-group'
import Select from '../../../components/inputs/select/index.tsx'
import TextField from '../../../components/inputs/text-field/index.tsx'
import FormSection from '../../../components/forms/form-section/index.tsx'
import DetailList, { type DetailSection } from '../../../components/data-display/detail-list/index.tsx'
import DataTable, { type DataTableColumn } from '../../../components/tables/data-table/index.tsx'
import StatusBadge, { type StatusBadgeColor } from '../../../components/badges/status-badge/index.tsx'
import ErrorState from '../../../components/feedback/error-state/index.tsx'
import { PencilIcon } from '../../../components/icons/pencil-icon/index.tsx'
import { TrashIcon } from '../../../components/icons/trash-icon/index.tsx'
import { ActionBar } from '../../../components/layout/action-bar/index.tsx'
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
import { formatarCnpj, formatarCpf } from '../../../lib/format.ts'
import { CamposPessoa } from '../comum/campos-pessoa.tsx'
import {
  camposPessoaDe,
  camposPessoaParaEntrada,
  camposPessoaVazios,
  textoOuNulo,
  type CampoPessoa,
  type CamposPessoaForm,
} from '../comum/pessoa-formulario.ts'
import { secoesPessoa } from '../comum/detalhes-pessoa.ts'
import { BotaoExpandir } from '../comum/botao-expandir.tsx'
import { alternarNoConjunto } from '../comum/linhas-abertas.ts'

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
  nascimento: string
  email: string
  celular: string
  tipo: TipoFuncionario
  cnpj: string
  ctps: string
  projetoIds: string[]
  pessoa: CamposPessoaForm
}

type CampoTexto = Exclude<keyof MembroFormState, 'projetoIds' | 'pessoa'>

const formVazio: MembroFormState = {
  cpf: '',
  nome: '',
  nascimento: '',
  email: '',
  celular: '',
  tipo: 'clt',
  cnpj: '',
  ctps: '',
  projetoIds: [],
  pessoa: camposPessoaVazios(),
}

function secoesMembro(membro: Funcionario): DetailSection[] {
  return [
    {
      title: 'Vínculo',
      items: [
        { label: 'Tipo', value: membro.tipo ? tipoConfig[membro.tipo].label : null },
        { label: 'CNPJ', value: membro.cnpj ? formatarCnpj(membro.cnpj) : null },
        { label: 'CTPS', value: membro.ctps },
        { label: 'Projetos', value: membro.projetos.map((projeto) => projeto.nome).join(', ') },
      ],
    },
    ...secoesPessoa(membro),
  ]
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
  const [modalAberto, setModalAberto] = useState(false)
  // O membro em edição inteiro: o PUT substitui tudo, então os campos fora do formulário saem dele.
  const [membroEmEdicao, setMembroEmEdicao] = useState<Funcionario | null>(null)
  const [form, setForm] = useState<MembroFormState>(formVazio)
  // Muda a cada abertura do modal: remonta o formulário e fecha de novo as seções opcionais.
  const [aberturaDoModal, setAberturaDoModal] = useState(0)
  const [erros, setErros] = useState<Partial<Record<'nome' | 'cpf', string>>>({})
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set())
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
    mutationFn: ({ cpf, motivo }: { cpf: string; motivo: string }) => removerFuncionario(cpf, motivo),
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
    setAberturaDoModal((atual) => atual + 1)
    setModalAberto(true)
  }

  const abrirModalEdicao = (membro: Funcionario) => {
    setMembroEmEdicao(membro)
    setForm({
      cpf: formatarCpf(membro.cpf),
      nome: membro.nome,
      nascimento: membro.nascimento ?? '',
      email: membro.email ?? '',
      celular: membro.celular ?? '',
      tipo: membro.tipo ?? 'clt',
      cnpj: membro.cnpj ?? '',
      ctps: membro.ctps ?? '',
      projetoIds: membro.projetos.map((projeto) => String(projeto.id)),
      pessoa: camposPessoaDe(membro),
    })
    setErros({})
    setAberturaDoModal((atual) => atual + 1)
    setModalAberto(true)
  }

  const abrirModalExclusao = (membro: Funcionario) => setMembroParaExcluir(membro)
  const fecharModalExclusao = () => setMembroParaExcluir(null)

  const confirmarExclusao = (motivo: string) => {
    if (!membroParaExcluir) return
    remover.mutate({ cpf: membroParaExcluir.cpf, motivo }, { onSettled: () => setMembroParaExcluir(null) })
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

  const atualizarPessoa = (campo: CampoPessoa, valor: string) =>
    setForm((atual) => ({ ...atual, pessoa: { ...atual.pessoa, [campo]: valor } }))

  function atualizarCampo<K extends CampoTexto>(campo: K) {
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
    const novosErros: Partial<Record<'nome' | 'cpf', string>> = {}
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
      ...camposPessoaParaEntrada(form.pessoa),
      nome: form.nome.trim(),
      nascimento: form.nascimento || null,
      email: textoOuNulo(form.email),
      celular: textoOuNulo(form.celular),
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
            renderExpandedRow={(row) =>
              abertos.has(row.cpf) ? <DetailList className="p-4" sections={secoesMembro(row)} /> : null
            }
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
        size="lg"
        title={membroEmEdicao === null ? 'Cadastrar Membro' : 'Editar Membro'}
      >
        <form key={aberturaDoModal} className="flex flex-col gap-5" onSubmit={handleSubmit}>
          <FormSection title="Identificação e vínculo">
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
                disabled={membroEmEdicao !== null}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <TextField
                label="Data de nascimento"
                type="date"
                value={form.nascimento}
                onChange={atualizarCampo('nascimento')}
              />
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
                maxLength={20}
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
                  maxLength={30}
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

      <ConfirmDialog
        isOpen={membroParaExcluir !== null}
        title="Excluir Membro"
        message={
          <>
            Tem certeza que deseja excluir <strong className="text-base-content">{membroParaExcluir?.nome}</strong>{' '}
            da equipe? Essa ação não pode ser desfeita. O motivo fica registrado na auditoria.
          </>
        }
        cancelLabel="Cancelar"
        confirmLabel="Sim, excluir"
        tone="danger"
        requireReason
        reasonPlaceholder="Ex: desligamento"
        loading={remover.isPending}
        onConfirm={confirmarExclusao}
        onCancel={fecharModalExclusao}
      />
    </main>
  )
}

export default GestaoEquipe
