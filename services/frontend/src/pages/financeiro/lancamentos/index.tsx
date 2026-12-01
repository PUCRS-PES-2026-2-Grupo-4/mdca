import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { invalidarFinanceiro } from '../../../api/services/financeiro/invalidar.ts'
import { atualizarLancamento } from '../../../api/services/financeiro/lancamentos/atualizar-lancamento.ts'
import { cancelarLancamento } from '../../../api/services/financeiro/lancamentos/cancelar-lancamento.ts'
import { criarLancamento } from '../../../api/services/financeiro/lancamentos/criar-lancamento.ts'
import { excluirLancamento } from '../../../api/services/financeiro/lancamentos/excluir-lancamento.ts'
import { lancamentosQueryOptions } from '../../../api/services/financeiro/lancamentos/listar-lancamentos.ts'
import { reativarLancamento } from '../../../api/services/financeiro/lancamentos/reativar-lancamento.ts'
import { RESTAURACAO_DISPONIVEL } from '../../../api/services/financeiro/lancamentos/restaurar-lancamento.ts'
import { mensagemDeErro } from '../../../api/client/index.ts'
import {
  type FiltrosLancamentos,
  type Lancamento,
  type NovoLancamento,
  type StatusLancamento,
  type TipoLancamento,
} from '../../../api/services/financeiro/lancamentos/types.ts'
import StatusBadge from '../../../components/badges/status-badge/index.tsx'
import Button from '../../../components/buttons/button/index.tsx'
import IconButton from '../../../components/buttons/icon-button/index.tsx'
import StatCard from '../../../components/cards/stat-card/index.tsx'
import ErrorState from '../../../components/feedback/error-state/index.tsx'
import { useToast } from '../../../components/feedback/toast/toast-context.ts'
import FilterBar from '../../../components/filters/filter-bar/index.tsx'
import FilterChip from '../../../components/filters/filter-chip/index.tsx'
import FilterMenu from '../../../components/filters/filter-menu/index.tsx'
import PeriodStepper from '../../../components/filters/period-stepper/index.tsx'
import { PencilIcon } from '../../../components/icons/pencil-icon/index.tsx'
import { TrashIcon } from '../../../components/icons/trash-icon/index.tsx'
import SearchField from '../../../components/inputs/search-field/index.tsx'
import { ActionBar } from '../../../components/layout/action-bar/index.tsx'
import { PageHeader } from '../../../components/layout/page-header/index.tsx'
import List from '../../../components/lists/list/index.tsx'
import ListRow from '../../../components/lists/list-row/index.tsx'
import ConfirmDialog from '../../../components/modals/confirm-dialog/index.tsx'
import { Modal } from '../../../components/modals/modal/index.tsx'
import { formatarMoeda, isoParaBR, mesDaData, mesPorExtensoDoMes, somarMeses } from '../../../lib/format.ts'
import { ComHoje } from '../com-hoje.tsx'
import { useDebouncedValue } from '../../../lib/use-debounced-value.ts'
import { descreverAnexosComFalha, enviarAnexos } from './components/lancamento-form/enviar-anexos.ts'
import LancamentoForm from './components/lancamento-form/index.tsx'
import { CORES_POR_STATUS, ROTULOS_POR_STATUS, ROTULOS_POR_TIPO, VARIANTES_POR_STATUS } from './apresentacao.ts'
import DetalheDoLancamento from './detalhe.tsx'
import type { LancamentosSearch } from '../route.tsx'
import { nomeDaReferencia, useReferencias } from '../use-referencias.ts'
import './styles.css'

const TIPOS: { value: TipoLancamento; label: string }[] = [
  { value: 'entrada', label: 'Entrada' },
  { value: 'saida', label: 'Saída' },
  { value: 'planejado', label: 'Planejado' },
]

const STATUS: { value: StatusLancamento; label: string }[] = [
  { value: 'pago', label: 'Pago' },
  { value: 'pendente', label: 'Pendente' },
  { value: 'cancelado', label: 'Cancelado' },
]

const ICONES_POR_TIPO: Record<TipoLancamento, string> = {
  entrada: '↑',
  saida: '↓',
  planejado: '⏳',
}

type AcaoComMotivo = { lancamento: Lancamento; tipo: 'cancelar' | 'excluir' }

const rota = getRouteApi('/financeiro/lancamentos')

type FinanceiroLancamentosProps = {
  /** Filtros vindos da URL (ex.: um clique na Visão Geral); valem como estado inicial. */
  inicial: LancamentosSearch
  /** Data de hoje (ISO) segundo o backend: define o mês em que a tela abre. */
  hoje: string
}

export function FinanceiroLancamentos({ inicial, hoje }: FinanceiroLancamentosProps) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()

  const mesDeHoje = mesDaData(hoje)
  const [mes, setMes] = useState(inicial.mes ?? mesDeHoje)
  const [busca, setBusca] = useState('')
  const buscaAtrasada = useDebouncedValue(busca)
  const [tipos, setTipos] = useState<TipoLancamento[]>([])
  const [status, setStatus] = useState<StatusLancamento[]>(inicial.status ? [inicial.status] : [])
  const [categoriaIds, setCategoriaIds] = useState<number[]>(inicial.categoriaId ? [inicial.categoriaId] : [])
  const [projetoIds, setProjetoIds] = useState<number[]>(inicial.projetoId ? [inicial.projetoId] : [])

  const { referencias, categorias, projetos, erro: erroDasReferencias, tentandoDeNovo, tentarDeNovo } =
    useReferencias()

  const [formAberto, setFormAberto] = useState(false)
  const [emEdicao, setEmEdicao] = useState<Lancamento | null>(null)
  // O <dialog> nunca sai da tela, e o formulário dentro dele também não: cada abertura muda
  // a `key` para ele montar do zero, sem o texto, os anexos na fila e os erros da vez anterior.
  const [aberturasDoForm, setAberturasDoForm] = useState(0)
  // Anexo subindo ou saindo na edição (valem na hora): o formulário não fecha no meio.
  const [anexosOcupados, setAnexosOcupados] = useState(false)
  const [acao, setAcao] = useState<AcaoComMotivo | null>(null)
  const [detalhe, setDetalhe] = useState<Lancamento | null>(null)

  const filtros: FiltrosLancamentos = useMemo(
    () => ({ mes, busca: buscaAtrasada, tipos, status, categoriaIds, projetoIds }),
    [mes, buscaAtrasada, tipos, status, categoriaIds, projetoIds],
  )

  const {
    data: resultado,
    isPending,
    isError,
    error: erroDaBusca,
    isFetching,
    refetch,
    dataUpdatedAt,
  } = useQuery(lancamentosQueryOptions(filtros))
  const lancamentos = resultado?.lancamentos ?? []
  // As métricas vêm do backend, calculadas sobre os mesmos lançamentos da lista.
  const totais = resultado?.metricas
  const total = resultado?.total ?? 0

  const invalidar = () => invalidarFinanceiro(queryClient)

  const criar = useMutation({
    // O anexo só pode subir depois que o lançamento existe: são duas etapas, e a segunda pode falhar sozinha.
    mutationFn: async ({ dados, arquivos }: { dados: NovoLancamento; arquivos: File[] }) => {
      const lancamento = await criarLancamento(dados)

      return { anexosComFalha: await enviarAnexos(lancamento.id, arquivos) }
    },
    onSuccess: async ({ anexosComFalha }) => {
      await invalidar()
      fecharForm()
      if (anexosComFalha.length > 0) {
        showToast(
          `Lançamento criado, mas ${descreverAnexosComFalha(anexosComFalha)} Edite o lançamento para anexar de novo.`,
          'warning',
        )
        return
      }
      showToast('Lançamento criado.')
    },
  })

  const atualizar = useMutation({
    mutationFn: ({ id, dados }: { id: number; dados: NovoLancamento }) => atualizarLancamento(id, dados),
    onSuccess: async () => {
      await invalidar()
      fecharForm()
      showToast('Lançamento atualizado.')
    },
  })

  // Criar e editar mostram o erro dentro do formulário, que fica aberto para corrigir.
  // As demais ações avisam por toast e deixam tudo como estava.
  const avisarErro = (erro: unknown) => showToast(mensagemDeErro(erro), 'error')

  const cancelar = useMutation({
    mutationFn: ({ id, motivo }: { id: number; motivo: string }) => cancelarLancamento(id, motivo),
    onSuccess: async () => {
      await invalidar()
      setAcao(null)
      showToast('Lançamento cancelado.')
    },
    onError: avisarErro,
  })

  const excluir = useMutation({
    mutationFn: ({ id, motivo }: { id: number; motivo: string }) => excluirLancamento(id, motivo),
    onSuccess: async () => {
      await invalidar()
      setAcao(null)
      showToast('Lançamento excluído.')
    },
    onError: avisarErro,
  })

  const reativar = useMutation({
    mutationFn: (id: number) => reativarLancamento(id),
    onSuccess: async () => {
      await invalidar()
      showToast('Lançamento reativado.')
    },
    onError: avisarErro,
  })

  const erroAoSalvar = criar.error ?? atualizar.error
  // Fechar no meio de um salvamento deixaria o resultado dele sem tela: o sucesso fecharia o
  // próximo formulário aberto, e a falha de um anexo passaria sem aviso.
  const formOcupado = criar.isPending || atualizar.isPending || anexosOcupados

  // Com um tipo só no filtro, sobram as categorias que fazem sentido para ele.
  const categoriasDisponiveis = useMemo(() => {
    if (!categorias || tipos.length !== 1) return categorias ?? []
    const tipoDaCategoria = tipos[0] === 'entrada' ? 'receita' : 'despesa'

    return categorias.filter((categoria) => categoria.tipo === tipoDaCategoria)
  }, [categorias, tipos])

  const filtrosAtivos =
    tipos.length + status.length + categoriaIds.length + projetoIds.length + (busca ? 1 : 0)

  function alternar<T extends string | number>(valor: T, lista: T[], definir: (lista: T[]) => void) {
    definir(lista.includes(valor) ? lista.filter((item) => item !== valor) : [...lista, valor])
  }

  function limparFiltros() {
    setBusca('')
    setTipos([])
    setStatus([])
    setCategoriaIds([])
    setProjetoIds([])
  }

  // O erro de uma tentativa anterior não pode aparecer num formulário recém-aberto.
  function esquecerErroAoSalvar() {
    criar.reset()
    atualizar.reset()
  }

  function abrirNovo() {
    esquecerErroAoSalvar()
    setEmEdicao(null)
    setAberturasDoForm((total) => total + 1)
    setFormAberto(true)
  }

  function abrirEdicao(lancamento: Lancamento) {
    esquecerErroAoSalvar()
    setEmEdicao(lancamento)
    setAberturasDoForm((total) => total + 1)
    setFormAberto(true)
  }

  // `emEdicao` fica até a próxima abertura: o título e os campos não mudam enquanto o modal fecha.
  function fecharForm() {
    setFormAberto(false)
  }

  function salvar(dados: NovoLancamento, arquivos: File[]) {
    if (emEdicao) {
      atualizar.mutate({ id: emEdicao.id, dados })
      return
    }

    criar.mutate({ dados, arquivos })
  }

  function confirmarAcao(motivo: string) {
    if (!acao) return

    if (acao.tipo === 'cancelar') {
      cancelar.mutate({ id: acao.lancamento.id, motivo })
      return
    }

    excluir.mutate({ id: acao.lancamento.id, motivo })
  }

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-10">
      <PageHeader title="Lançamentos" />

      <ActionBar
        leftContent={
          <>
            <PeriodStepper
              label={mesPorExtensoDoMes(mes)}
              previousLabel="Mês anterior"
              nextLabel="Próximo mês"
              onPrevious={() => setMes(somarMeses(mes, -1))}
              onNext={() => setMes(somarMeses(mes, 1))}
            />
            <span>
              {total} lançamento{total === 1 ? '' : 's'}
              {filtrosAtivos > 0 ? ' no filtro atual' : ' no mês'}
            </span>
          </>
        }
        rightContent={
          <Button color="secondary" disabled={!referencias} onClick={abrirNovo}>
            + Novo lançamento
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={filtrosAtivos > 0 ? 'Saldo filtrado' : 'Saldo do mês'}
          value={totais ? formatarMoeda(totais.saldo) : '—'}
          sub="entradas menos saídas pagas"
          tone={totais && totais.saldo < 0 ? 'error' : 'secondary'}
        />
        <StatCard label="Entradas pagas" value={totais ? formatarMoeda(totais.entradas) : '—'} tone="success" />
        <StatCard label="Saídas pagas" value={totais ? formatarMoeda(totais.saidas) : '—'} tone="error" />
        {/* A receber e a pagar não se somam: o card mostra o a pagar e o a receber à parte. */}
        <StatCard
          label="A pagar"
          value={totais ? formatarMoeda(totais.aPagar) : '—'}
          sub={totais ? `pendentes · a receber ${formatarMoeda(totais.aReceber)}` : 'pendentes'}
          tone="warning"
        />
      </div>

      <FilterBar
        activeCount={filtrosAtivos}
        onClear={limparFiltros}
        chips={
          <>
            {busca && (
              <FilterChip label={`"${busca}"`} color="secondary" onRemove={() => setBusca('')} />
            )}
            {tipos.map((valor) => (
              <FilterChip
                key={valor}
                label={ROTULOS_POR_TIPO[valor]}
                color="secondary"
                onRemove={() => alternar(valor, tipos, setTipos)}
              />
            ))}
            {status.map((valor) => (
              <FilterChip
                key={valor}
                label={ROTULOS_POR_STATUS[valor]}
                color="secondary"
                onRemove={() => alternar(valor, status, setStatus)}
              />
            ))}
            {categoriaIds.map((id) => (
              <FilterChip
                key={`categoria-${id}`}
                label={nomeDaReferencia(categorias, id)}
                color="secondary"
                onRemove={() => alternar(id, categoriaIds, setCategoriaIds)}
              />
            ))}
            {projetoIds.map((id) => (
              <FilterChip
                key={`projeto-${id}`}
                label={nomeDaReferencia(projetos, id)}
                color="secondary"
                onRemove={() => alternar(id, projetoIds, setProjetoIds)}
              />
            ))}
          </>
        }
      >
        <SearchField
          value={busca}
          onChange={setBusca}
          placeholder="Buscar por descrição"
          ariaLabel="Buscar lançamento pela descrição"
          className="w-full sm:w-64"
        />
        <FilterMenu
          label="Tipo"
          color="secondary"
          options={TIPOS}
          selected={tipos}
          onToggle={(valor) => alternar(valor as TipoLancamento, tipos, setTipos)}
        />
        <FilterMenu
          label="Status"
          color="secondary"
          options={STATUS}
          selected={status}
          onToggle={(valor) => alternar(valor as StatusLancamento, status, setStatus)}
        />
        <FilterMenu
          label="Categoria"
          color="secondary"
          disabled={!categorias}
          options={categoriasDisponiveis.map((categoria) => ({ value: String(categoria.id), label: categoria.nome }))}
          selected={categoriaIds.map(String)}
          onToggle={(valor) => alternar(Number(valor), categoriaIds, setCategoriaIds)}
        />
        <FilterMenu
          label="Projeto"
          color="secondary"
          disabled={!projetos}
          options={(projetos ?? []).map((projeto) => ({ value: String(projeto.id), label: projeto.nome }))}
          selected={projetoIds.map(String)}
          onToggle={(valor) => alternar(Number(valor), projetoIds, setProjetoIds)}
        />
      </FilterBar>

      {erroDasReferencias && (
        <p role="alert" className="-mt-6 flex flex-wrap items-center gap-2 text-sm text-error">
          Não foi possível carregar as opções de filtro e do formulário: {mensagemDeErro(erroDasReferencias)}
          <Button size="sm" variant="ghost" loading={tentandoDeNovo} onClick={tentarDeNovo}>
            Tentar de novo
          </Button>
        </p>
      )}

      {isError ? (
        <ErrorState
          title="Não foi possível carregar os lançamentos"
          message={mensagemDeErro(erroDaBusca)}
          retrying={isFetching}
          onRetry={() => void refetch()}
        />
      ) : isPending ? (
        <div className="flex flex-col gap-3">
          {[1, 2, 3, 4].map((linha) => (
            <div key={linha} className="skeleton h-16 w-full" />
          ))}
        </div>
      ) : lancamentos.length === 0 ? (
        <div className="rounded-box border border-dashed border-base-300 bg-base-200 py-12 text-center">
          <p className="text-sm text-base-content/70">
            {filtrosAtivos > 0
              ? 'Nenhum lançamento para o filtro selecionado.'
              : `Nenhum lançamento em ${mesPorExtensoDoMes(mes)}.`}
          </p>
          {filtrosAtivos > 0 && (
            <button type="button" className="btn btn-sm btn-ghost mt-3" onClick={limparFiltros}>
              Limpar filtros
            </button>
          )}
        </div>
      ) : (
        <List ariaLabel="Lançamentos do mês">
          {lancamentos.map((lancamento) => {
            const cancelado = lancamento.status === 'cancelado'
            const sinal = lancamento.tipo === 'entrada' ? '+' : '−'

            return (
              <ListRow
                key={lancamento.id}
                muted={cancelado}
                icon={ICONES_POR_TIPO[lancamento.tipo]}
                title={lancamento.descricao}
                badge={
                  <StatusBadge
                    label={ROTULOS_POR_STATUS[lancamento.status]}
                    color={CORES_POR_STATUS[lancamento.status]}
                    variant={VARIANTES_POR_STATUS[lancamento.status]}
                  />
                }
                meta={
                  <span>
                    {isoParaBR(lancamento.data)} · {lancamento.categoria} · {lancamento.projeto} ·{' '}
                    {lancamento.conta}
                    {lancamento.recorrente && ' · ↻ recorrente'}
                    {lancamento.motivo && ` · ${lancamento.motivo}`}
                  </span>
                }
                value={`${sinal}${formatarMoeda(lancamento.valor)}`}
                valueTone={lancamento.tipo === 'entrada' ? 'success' : 'error'}
                onClick={() => setDetalhe(lancamento)}
                opensDialog
                actions={
                  <>
                    {cancelado ? (
                      <Button
                        size="sm"
                        variant="outline"
                        color="secondary"
                        loading={reativar.isPending && reativar.variables === lancamento.id}
                        onClick={() => reativar.mutate(lancamento.id)}
                      >
                        Reativar
                      </Button>
                    ) : (
                      <>
                        <IconButton
                          icon={<PencilIcon className="size-4" />}
                          label="Editar lançamento"
                          disabled={!referencias}
                          onClick={() => abrirEdicao(lancamento)}
                        />
                        <IconButton
                          icon={<span aria-hidden="true">⊘</span>}
                          label="Cancelar lançamento"
                          onClick={() => setAcao({ lancamento, tipo: 'cancelar' })}
                        />
                      </>
                    )}
                    <IconButton
                      icon={<TrashIcon className="size-4" />}
                      label="Excluir lançamento"
                      onClick={() => setAcao({ lancamento, tipo: 'excluir' })}
                    />
                  </>
                }
              />
            )
          })}
        </List>
      )}

      <Modal
        isOpen={formAberto}
        onClose={fecharForm}
        travado={formOcupado}
        title={emEdicao ? 'Editar lançamento' : 'Novo lançamento'}
      >
        {referencias && (
          <LancamentoForm
            key={aberturasDoForm}
            initial={emEdicao ?? undefined}
            referencias={referencias}
            dataPadrao={mes === mesDeHoje ? hoje : `${mes}-01`}
            loading={criar.isPending || atualizar.isPending}
            error={erroAoSalvar ? mensagemDeErro(erroAoSalvar) : undefined}
            onSubmit={salvar}
            onCancel={fecharForm}
            onOcupadoChange={setAnexosOcupados}
          />
        )}
      </Modal>

      <DetalheDoLancamento lancamento={detalhe} atualizadoEm={dataUpdatedAt} onClose={() => setDetalhe(null)} />

      <ConfirmDialog
        isOpen={acao !== null}
        title={acao?.tipo === 'excluir' ? 'Excluir lançamento' : 'Cancelar lançamento'}
        message={
          acao && (
            <>
              <strong>{acao.lancamento.descricao}</strong> — {formatarMoeda(acao.lancamento.valor)}.
              <br />
              {acao.tipo === 'excluir'
                ? RESTAURACAO_DISPONIVEL
                  ? 'O registro sai da lista, mas fica guardado na auditoria, de onde pode ser restaurado.'
                  : 'O registro sai da lista. A exclusão e o motivo ficam registrados na auditoria.'
                : 'O motivo fica registrado na auditoria.'}
            </>
          )
        }
        confirmLabel={acao?.tipo === 'excluir' ? 'Excluir' : 'Cancelar lançamento'}
        tone={acao?.tipo === 'excluir' ? 'danger' : 'primary'}
        requireReason
        reasonPlaceholder="Ex: duplicidade"
        loading={cancelar.isPending || excluir.isPending}
        onConfirm={confirmarAcao}
        onCancel={() => setAcao(null)}
      />
    </div>
  )
}

/** Remonta a tela quando a URL traz outros filtros, para eles valerem de novo. */
function FinanceiroLancamentosRota() {
  const search = rota.useSearch()

  return (
    <ComHoje titulo="Lançamentos">
      {(hoje) => <FinanceiroLancamentos key={JSON.stringify(search)} inicial={search} hoje={hoje} />}
    </ComHoje>
  )
}

export default FinanceiroLancamentosRota
