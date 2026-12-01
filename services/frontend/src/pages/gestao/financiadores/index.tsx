import { useState, type ChangeEvent, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '../../../components/buttons/button/index.tsx'
import IconButton from '../../../components/buttons/icon-button/index.tsx'
import Card from '../../../components/cards/card/index.tsx'
import { Modal } from '../../../components/modals/modal/index.tsx'
import ConfirmDialog from '../../../components/modals/confirm-dialog/index.tsx'
import { PageHeader } from '../../../components/layout/page-header/index.tsx'
import { ActionBar } from '../../../components/layout/action-bar/index.tsx'
import TextField from '../../../components/inputs/text-field/index.tsx'
import DetailList from '../../../components/data-display/detail-list/index.tsx'
import DataTable, { type DataTableColumn } from '../../../components/tables/data-table/index.tsx'
import ErrorState from '../../../components/feedback/error-state/index.tsx'
import { PencilIcon } from '../../../components/icons/pencil-icon/index.tsx'
import { TrashIcon } from '../../../components/icons/trash-icon/index.tsx'
import { useToast } from '../../../components/feedback/toast/toast-context.ts'
import { mensagemDeErro } from '../../../api/client/index.ts'
import { financiadoresQueryOptions } from '../../../api/services/gestao/projetos/listar-financiadores.ts'
import { criarFinanciador } from '../../../api/services/gestao/projetos/criar-financiadores.ts'
import { atualizarFinanciador } from '../../../api/services/gestao/projetos/atualizar-financiadores.ts'
import { removerFinanciador } from '../../../api/services/gestao/projetos/remover-financiadores.ts'
import { projetosQueryOptions } from '../../../api/services/gestao/projetos/listar-projetos.ts'
import type { Financiador, NovoFinanciador } from '../../../api/services/gestao/projetos/types.ts'
import { invalidarGestao } from '../../../api/services/gestao/invalidar.ts'
import { formatarCnpj } from '../../../lib/format.ts'
import { BotaoExpandir } from '../comum/botao-expandir.tsx'
import { alternarNoConjunto } from '../comum/linhas-abertas.ts'

type FinanciadorFormState = {
  cnpj: string
  nome: string
  representante: string
  telefone: string
  enderecoCep: string
  enderecoBairro: string
  enderecoNumero: string
}

const formVazio: FinanciadorFormState = {
  cnpj: '',
  nome: '',
  representante: '',
  telefone: '',
  enderecoCep: '',
  enderecoBairro: '',
  enderecoNumero: '',
}

// Placeholder visual único pra célula sem valor (mesmo padrão de Projetos e Equipe).
function celulaOuPlaceholder(valor?: string | null) {
  return valor ? valor : <span className="text-base-content/40">—</span>
}

function GestaoFinanciadores() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [modalAberto, setModalAberto] = useState(false)
  const [financiadorEmEdicao, setFinanciadorEmEdicao] = useState<Financiador | null>(null)
  const [form, setForm] = useState<FinanciadorFormState>(formVazio)
  const [erros, setErros] = useState<Partial<Record<keyof FinanciadorFormState, string>>>({})
  const [financiadorParaExcluir, setFinanciadorParaExcluir] = useState<Financiador | null>(null)
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set())

  const financiadoresQuery = useQuery(financiadoresQueryOptions())
  const financiadores = financiadoresQuery.data ?? []
  const { data: projetos = [] } = useQuery(projetosQueryOptions())

  const projetosDoFinanciador = (cnpj: string) => projetos.filter((projeto) => projeto.financiadorCnpj === cnpj)

  const fecharModal = () => setModalAberto(false)
  const avisarErro = (padrao: string) => (erro: unknown) => showToast(mensagemDeErro(erro, padrao), 'error')

  const criar = useMutation({
    mutationFn: criarFinanciador,
    onSuccess: async () => {
      await invalidarGestao(queryClient)
      fecharModal()
      showToast('Financiador cadastrado.')
    },
    onError: avisarErro('Erro ao cadastrar financiador.'),
  })

  const atualizar = useMutation({
    mutationFn: ({ cnpj, dados }: { cnpj: string; dados: NovoFinanciador }) => atualizarFinanciador(cnpj, dados),
    onSuccess: async () => {
      await invalidarGestao(queryClient)
      fecharModal()
      showToast('Financiador atualizado.')
    },
    onError: avisarErro('Erro ao atualizar financiador.'),
  })

  const remover = useMutation({
    mutationFn: ({ cnpj, motivo }: { cnpj: string; motivo: string }) => removerFinanciador(cnpj, motivo),
    onSuccess: async () => {
      await invalidarGestao(queryClient)
      showToast('Financiador removido.')
    },
    onError: avisarErro('Erro ao remover financiador.'),
  })

  const abrirModalCriacao = () => {
    setFinanciadorEmEdicao(null)
    setForm(formVazio)
    setErros({})
    setModalAberto(true)
  }

  const abrirModalEdicao = (financiador: Financiador) => {
    setFinanciadorEmEdicao(financiador)
    setForm({
      cnpj: formatarCnpj(financiador.cnpj),
      nome: financiador.nome,
      representante: financiador.representante ?? '',
      telefone: financiador.telefone ?? '',
      enderecoCep: financiador.enderecoCep ?? '',
      enderecoBairro: financiador.enderecoBairro ?? '',
      enderecoNumero: financiador.enderecoNumero ?? '',
    })
    setErros({})
    setModalAberto(true)
  }

  // Com projetos vinculados o backend recusa (409): avisa antes de pedir o motivo.
  const abrirModalExclusao = (financiador: Financiador) => {
    const vinculados = projetosDoFinanciador(financiador.cnpj)
    if (vinculados.length > 0) {
      const lista = vinculados.map((projeto) => projeto.nome).join(', ')
      showToast(`${financiador.nome} financia ${lista}. Troque o financiador desses projetos antes de excluí-lo.`, 'error')
      return
    }
    setFinanciadorParaExcluir(financiador)
  }

  const confirmarExclusao = (motivo: string) => {
    if (!financiadorParaExcluir) return
    remover.mutate(
      { cnpj: financiadorParaExcluir.cnpj, motivo },
      { onSettled: () => setFinanciadorParaExcluir(null) },
    )
  }

  function atualizarCampo<K extends keyof FinanciadorFormState>(campo: K) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const valor = event.target.value as FinanciadorFormState[K]
      setForm((atual) => ({ ...atual, [campo]: valor }))
    }
  }

  const validar = (): boolean => {
    const novosErros: Partial<Record<keyof FinanciadorFormState, string>> = {}
    if (!form.nome.trim()) novosErros.nome = 'Informe o nome.'
    if (!form.cnpj.trim()) novosErros.cnpj = 'Informe o CNPJ.'
    else if (form.cnpj.replace(/\D/g, '').length !== 14) novosErros.cnpj = 'O CNPJ deve ter 14 dígitos.'
    setErros(novosErros)
    return Object.keys(novosErros).length === 0
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!validar()) return

    const dados: NovoFinanciador = {
      nome: form.nome.trim(),
      representante: form.representante.trim(),
      telefone: form.telefone.trim(),
      enderecoCep: form.enderecoCep.trim(),
      enderecoBairro: form.enderecoBairro.trim(),
      enderecoNumero: form.enderecoNumero.trim(),
    }

    if (financiadorEmEdicao !== null) {
      atualizar.mutate({ cnpj: financiadorEmEdicao.cnpj, dados })
    } else {
      criar.mutate({ ...dados, cnpj: form.cnpj.trim() })
    }
  }

  const secoesFinanciador = (financiador: Financiador) => [
    {
      title: 'Contato',
      items: [
        { label: 'CNPJ', value: formatarCnpj(financiador.cnpj) },
        { label: 'Representante', value: financiador.representante },
        { label: 'Telefone', value: financiador.telefone },
      ],
    },
    {
      title: 'Endereço',
      items: [
        { label: 'CEP', value: financiador.enderecoCep },
        { label: 'Bairro', value: financiador.enderecoBairro },
        { label: 'Número', value: financiador.enderecoNumero },
      ],
    },
    {
      title: 'Projetos financiados',
      items: [
        {
          label: 'Projetos',
          value: projetosDoFinanciador(financiador.cnpj)
            .map((projeto) => projeto.nome)
            .join(', '),
        },
      ],
    },
  ]

  const columns: DataTableColumn<Financiador>[] = [
    {
      key: 'expandir',
      header: '',
      width: '48px',
      render: (row) => (
        <BotaoExpandir
          aberto={abertos.has(row.cnpj)}
          nome={row.nome}
          onClick={() => setAbertos((atual) => alternarNoConjunto(atual, row.cnpj))}
        />
      ),
    },
    { key: 'nome', header: 'Nome', render: (row) => <span className="font-semibold">{row.nome}</span> },
    { key: 'cnpj', header: 'CNPJ', render: (row) => formatarCnpj(row.cnpj) },
    { key: 'representante', header: 'Representante', render: (row) => celulaOuPlaceholder(row.representante) },
    { key: 'telefone', header: 'Telefone', render: (row) => celulaOuPlaceholder(row.telefone) },
    {
      key: 'projetos',
      header: 'Projetos',
      align: 'center',
      render: (row) => projetosDoFinanciador(row.cnpj).length,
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
      <PageHeader title="Financiadores" subtitle="Quem financia os projetos" />
      <div className="mt-2 justify-end">
        <ActionBar
          rightContent={
            <Button color="primary" onClick={abrirModalCriacao} className="self-start sm:self-auto">
              + Cadastrar
            </Button>
          }
        />
      </div>

      {financiadoresQuery.isError ? (
        <ErrorState
          title="Não foi possível carregar os financiadores"
          message={mensagemDeErro(financiadoresQuery.error)}
          retrying={financiadoresQuery.isFetching}
          onRetry={() => void financiadoresQuery.refetch()}
        />
      ) : (
        <Card
          title={<span className="text-sm font-semibold uppercase tracking-wide">Financiadores</span>}
          actions={<span className="text-sm text-base-content/60">{financiadores.length} financiadores</span>}
        >
          <DataTable
            columns={columns}
            rows={financiadores}
            getRowId={(row) => row.cnpj}
            renderExpandedRow={(row) =>
              abertos.has(row.cnpj) ? <DetailList className="p-4" sections={secoesFinanciador(row)} /> : null
            }
            loading={financiadoresQuery.isPending}
            emptyMessage="Nenhum financiador cadastrado ainda."
            emptyAction={
              <Button color="primary" size="sm" onClick={abrirModalCriacao}>
                + Cadastrar
              </Button>
            }
          />
        </Card>
      )}

      <Modal
        isOpen={modalAberto}
        onClose={fecharModal}
        title={financiadorEmEdicao === null ? 'Cadastrar Financiador' : 'Editar Financiador'}
      >
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="Nome *"
              placeholder="Nome do financiador"
              maxLength={100}
              value={form.nome}
              onChange={atualizarCampo('nome')}
              error={erros.nome}
            />
            <TextField
              label="CNPJ *"
              placeholder="00.000.000/0000-00"
              value={form.cnpj}
              onChange={atualizarCampo('cnpj')}
              error={erros.cnpj}
              disabled={financiadorEmEdicao !== null}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="Representante"
              placeholder="Nome do representante"
              maxLength={100}
              value={form.representante}
              onChange={atualizarCampo('representante')}
            />
            <TextField
              label="Telefone"
              placeholder="(00) 0000-0000"
              maxLength={20}
              value={form.telefone}
              onChange={atualizarCampo('telefone')}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <TextField
              label="CEP"
              placeholder="00000-000"
              maxLength={10}
              value={form.enderecoCep}
              onChange={atualizarCampo('enderecoCep')}
            />
            <TextField
              label="Bairro"
              placeholder="Bairro"
              maxLength={100}
              value={form.enderecoBairro}
              onChange={atualizarCampo('enderecoBairro')}
            />
            <TextField
              label="Número"
              placeholder="Nº"
              maxLength={10}
              value={form.enderecoNumero}
              onChange={atualizarCampo('enderecoNumero')}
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

      <ConfirmDialog
        isOpen={financiadorParaExcluir !== null}
        title="Excluir Financiador"
        message={
          <>
            Tem certeza que deseja excluir{' '}
            <strong className="text-base-content">{financiadorParaExcluir?.nome}</strong>? Essa ação não pode ser
            desfeita. O motivo fica registrado na auditoria.
          </>
        }
        cancelLabel="Cancelar"
        confirmLabel="Sim, excluir"
        tone="danger"
        requireReason
        reasonPlaceholder="Ex: contrato encerrado"
        loading={remover.isPending}
        onConfirm={confirmarExclusao}
        onCancel={() => setFinanciadorParaExcluir(null)}
      />
    </main>
  )
}

export default GestaoFinanciadores
