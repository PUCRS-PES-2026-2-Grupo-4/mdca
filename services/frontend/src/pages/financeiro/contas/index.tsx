import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { mensagemDeErro } from '../../../api/client/index.ts'
import { atualizarConta, criarConta, removerConta } from '../../../api/services/financeiro/contas/escrever-conta.ts'
import { contasDoProjetoQueryOptions } from '../../../api/services/financeiro/contas/listar-contas-do-projeto.ts'
import {
  contaNaoExisteMais,
  mensagemDeErroDaConta,
} from '../../../api/services/financeiro/contas/mensagem-de-erro.ts'
import type { Conta, DadosDaConta, NovaConta } from '../../../api/services/financeiro/contas/types.ts'
import { invalidarFinanceiro } from '../../../api/services/financeiro/invalidar.ts'
import { projetosQueryOptions } from '../../../api/services/financeiro/referencias/listar-projetos.ts'
import Button from '../../../components/buttons/button/index.tsx'
import IconButton from '../../../components/buttons/icon-button/index.tsx'
import Card from '../../../components/cards/card/index.tsx'
import ErrorState from '../../../components/feedback/error-state/index.tsx'
import { useToast } from '../../../components/feedback/toast/toast-context.ts'
import { PencilIcon } from '../../../components/icons/pencil-icon/index.tsx'
import { TrashIcon } from '../../../components/icons/trash-icon/index.tsx'
import Select from '../../../components/inputs/select/index.tsx'
import { PageHeader } from '../../../components/layout/page-header'
import { Modal } from '../../../components/modals/modal'
import DataTable, { type DataTableColumn } from '../../../components/tables/data-table/index.tsx'
import { FormularioConta } from './formulario-conta.tsx'

type LinhaDeConta = Conta & { projeto: string }

/** Valor do filtro sem projeto escolhido. */
const TODOS_OS_PROJETOS = ''

const iniciais = (nome: string) => nome.trim().slice(0, 2).toUpperCase()

const porProjetoENome = (a: LinhaDeConta, b: LinhaDeConta) =>
  a.projeto.localeCompare(b.projeto, 'pt-BR') || a.nome.localeCompare(b.nome, 'pt-BR')

export default function FinanceiroContas() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [filtro, setFiltro] = useState(TODOS_OS_PROJETOS)
  const [criando, setCriando] = useState(false)
  // Cada abertura da criação remonta o formulário: ele não volta com o que foi digitado antes.
  const [aberturasDaCriacao, setAberturasDaCriacao] = useState(0)
  const [editando, setEditando] = useState<LinhaDeConta | null>(null)
  const [excluindo, setExcluindo] = useState<LinhaDeConta | null>(null)

  // As contas são por projeto no backend: uma busca por projeto, juntas numa lista só.
  const projetosQuery = useQuery(projetosQueryOptions())
  const projetos = projetosQuery.data
  const contasQueries = useQueries({
    queries: (projetos ?? []).map((projeto) => contasDoProjetoQueryOptions(projeto.id)),
  })

  const nomeDoProjeto = new Map((projetos ?? []).map((projeto) => [projeto.id, projeto.nome]))
  const todas: LinhaDeConta[] = contasQueries
    .flatMap((query) => query.data ?? [])
    .map((conta) => ({ ...conta, projeto: nomeDoProjeto.get(conta.projetoId) ?? '—' }))
    .sort(porProjetoENome)
  const filtrando = filtro !== TODOS_OS_PROJETOS
  const linhas = filtrando ? todas.filter((conta) => String(conta.projetoId) === filtro) : todas

  // Um projeto que falhou não esconde os outros: as contas que vieram aparecem, com um aviso.
  const falhas = contasQueries.flatMap((query, indice) =>
    query.isError && projetos ? [{ query, projeto: projetos[indice] }] : [],
  )
  const falhaDoFiltro = falhas.find((falha) => String(falha.projeto.id) === filtro)
  const tentandoDeNovo = falhas.some((falha) => falha.query.isFetching)
  const tentarDeNovo = () => {
    for (const falha of falhas) void falha.query.refetch()
  }
  const carregando = projetosQuery.isPending || contasQueries.some((query) => query.isPending)

  // O nome da conta aparece nos lançamentos e o lookup alimenta o select do formulário de lançamento.
  const invalidar = () =>
    Promise.all([
      invalidarFinanceiro(queryClient),
      queryClient.invalidateQueries({ queryKey: ['financeiro', 'referencias', 'contas'] }),
    ])

  const criar = useMutation({
    mutationFn: (dados: NovaConta) => criarConta(dados),
    onSuccess: async () => {
      await invalidar()
      setCriando(false)
      showToast('Conta criada.')
    },
  })

  // Conta excluída por outra pessoa: a lista recarrega para a linha sumir.
  const seNaoExisteMais = (erro: Error) => {
    if (contaNaoExisteMais(erro)) void invalidar()
  }

  // Só os dados: na edição, o projeto da conta não muda.
  const atualizar = useMutation({
    mutationFn: ({ conta, dados }: { conta: LinhaDeConta; dados: DadosDaConta }) => atualizarConta(conta, dados),
    onError: seNaoExisteMais,
    onSuccess: async () => {
      await invalidar()
      setEditando(null)
      showToast('Conta atualizada.')
    },
  })

  const remover = useMutation({
    mutationFn: (conta: LinhaDeConta) => removerConta(conta),
    onError: seNaoExisteMais,
    onSuccess: async () => {
      await invalidar()
      setExcluindo(null)
      showToast('Conta excluída.')
    },
  })

  // Ao abrir um formulário, o erro da tentativa anterior não pode reaparecer.
  const abrirCriacao = () => {
    criar.reset()
    setAberturasDaCriacao((total) => total + 1)
    setCriando(true)
  }
  const abrirEdicao = (conta: LinhaDeConta) => {
    atualizar.reset()
    setEditando(conta)
  }
  const abrirExclusao = (conta: LinhaDeConta) => {
    remover.reset()
    setExcluindo(conta)
  }

  const colunas: DataTableColumn<LinhaDeConta>[] = [
    {
      key: 'nome',
      header: 'Conta',
      render: (conta) => (
        <div className="flex items-center gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary/10 text-xs font-bold text-secondary">
            {iniciais(conta.nome)}
          </span>
          <span className="font-medium">{conta.nome}</span>
        </div>
      ),
    },
    { key: 'projeto', header: 'Projeto' },
    { key: 'banco', header: 'Banco' },
    { key: 'agencia', header: 'Agência' },
    { key: 'numero', header: 'Número' },
    {
      key: 'acoes',
      header: '',
      align: 'right',
      render: (conta) => (
        <div className="flex justify-end gap-1">
          <IconButton
            icon={<PencilIcon className="h-4 w-4" />}
            label={`Editar ${conta.nome}`}
            onClick={() => abrirEdicao(conta)}
          />
          <IconButton
            icon={<TrashIcon className="h-4 w-4" />}
            label={`Excluir ${conta.nome}`}
            className="hover:text-error"
            onClick={() => abrirExclusao(conta)}
          />
        </div>
      ),
    },
  ]

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-10">
      <PageHeader title="Contas" subtitle="Contas bancárias e caixas de cada projeto" />

      {projetosQuery.isError ? (
        <ErrorState
          title="Não foi possível carregar os projetos"
          message={mensagemDeErro(projetosQuery.error)}
          retrying={projetosQuery.isFetching}
          onRetry={() => void projetosQuery.refetch()}
        />
      ) : (
        <Card
          title="Contas e caixas"
          actions={
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-56">
                <Select
                  label="Projeto"
                  name="filtroProjeto"
                  size="sm"
                  // Opção de verdade, e não placeholder: o placeholder do Select fica desabilitado
                  // e não daria para voltar a ver todos depois de filtrar.
                  options={[
                    { value: TODOS_OS_PROJETOS, label: 'Todos os projetos' },
                    ...(projetos ?? []).map((projeto) => ({ value: String(projeto.id), label: projeto.nome })),
                  ]}
                  value={filtro}
                  onChange={(evento) => setFiltro(evento.target.value)}
                />
              </div>
              <button
                onClick={abrirCriacao}
                disabled={!projetos}
                className="btn btn-secondary text-secondary-content rounded-xl px-6"
              >
                + Nova conta
              </button>
            </div>
          }
        >
          {falhaDoFiltro ? (
            <ErrorState
              title="Não foi possível carregar as contas"
              message={mensagemDeErro(falhaDoFiltro.query.error)}
              retrying={tentandoDeNovo}
              onRetry={tentarDeNovo}
            />
          ) : (
            <div className="space-y-4">
              {falhas.length > 0 && (
                <div role="alert" className="alert alert-warning alert-soft flex flex-wrap justify-between gap-3">
                  <span>
                    Não foi possível carregar as contas de{' '}
                    <strong>{falhas.map((falha) => falha.projeto.nome).join(', ')}</strong>. As demais aparecem abaixo.
                  </span>
                  <Button size="sm" variant="outline" loading={tentandoDeNovo} onClick={tentarDeNovo}>
                    Tentar de novo
                  </Button>
                </div>
              )}
              <DataTable
                columns={colunas}
                rows={linhas}
                loading={carregando}
                getRowId={(conta) => conta.id}
                emptyMessage={
                  filtrando
                    ? 'Nenhuma conta neste projeto.'
                    : 'Nenhuma conta cadastrada. Cadastre uma para poder registrar lançamentos.'
                }
                zebra
              />
            </div>
          )}
        </Card>
      )}

      {/* Os modais não fecham enquanto salvam: o fim de um salvamento antigo fecharia o próximo aberto. */}
      <Modal isOpen={criando} onClose={() => setCriando(false)} travado={criar.isPending} title="Nova Conta">
        {projetos && (
          <FormularioConta
            key={aberturasDaCriacao}
            projetos={projetos}
            projetoSugerido={filtrando ? Number(filtro) : undefined}
            salvando={criar.isPending}
            erro={criar.error ? mensagemDeErroDaConta(criar.error, 'salvar') : undefined}
            onSalvar={(dados) => criar.mutate(dados)}
            onCancelar={() => setCriando(false)}
          />
        )}
      </Modal>

      <Modal isOpen={!!editando} onClose={() => setEditando(null)} travado={atualizar.isPending} title="Editar Conta">
        {editando && projetos && (
          <FormularioConta
            key={editando.id}
            projetos={projetos}
            inicial={editando}
            salvando={atualizar.isPending}
            erro={atualizar.error ? mensagemDeErroDaConta(atualizar.error, 'salvar') : undefined}
            onSalvar={(dados) => atualizar.mutate({ conta: editando, dados })}
            onCancelar={() => setEditando(null)}
          />
        )}
      </Modal>

      <Modal isOpen={!!excluindo} onClose={() => setExcluindo(null)} travado={remover.isPending} title="Excluir Conta">
        <div className="mt-4 space-y-6">
          <p className="text-lg text-base-content/80">
            Tem certeza que deseja excluir a conta <strong className="text-base-content">{excluindo?.nome}</strong>{' '}
            do projeto <strong className="text-base-content">{excluindo?.projeto}</strong>? Esta ação não poderá ser
            desfeita.
          </p>
          <p className="text-sm text-base-content/60">
            Contas com lançamentos ou orçamentos vinculados não podem ser excluídas.
          </p>

          {/* O erro fica no diálogo, que continua aberto: um toast ficaria atrás do fundo escurecido. */}
          {remover.error && (
            <p role="alert" className="text-sm text-error">
              {mensagemDeErroDaConta(remover.error, 'excluir')}
            </p>
          )}

          <div className="mt-8 flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setExcluindo(null)} disabled={remover.isPending}>
              Cancelar
            </Button>
            <button
              className="btn btn-error text-error-content"
              onClick={() => excluindo && remover.mutate(excluindo)}
              disabled={remover.isPending}
            >
              {remover.isPending ? 'Excluindo...' : 'Sim, excluir'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
