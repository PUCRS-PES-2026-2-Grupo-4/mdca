import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { mensagemDeErro } from '../../../api/client/index.ts'
import { invalidarFinanceiro } from '../../../api/services/financeiro/invalidar.ts'
import type { LancamentoResumido } from '../../../api/services/financeiro/lancamentos/types.ts'
import { exportarPendenciasIcs } from '../../../api/services/financeiro/pendencias/exportar-pendencias-ics.ts'
import { pendenciasQueryOptions } from '../../../api/services/financeiro/pendencias/buscar-pendencias.ts'
import { registrarPagamento } from '../../../api/services/financeiro/pendencias/registrar-pagamento.ts'
import type {
  FiltrosDePendencias,
  GrupoDePendencias,
  PeriodoDePendencias,
} from '../../../api/services/financeiro/pendencias/types.ts'
import { projetosQueryOptions } from '../../../api/services/financeiro/referencias/listar-projetos.ts'

import { PageHeader } from '../../../components/layout/page-header/index.tsx'
import Card from '../../../components/cards/card/index.tsx'
import List from '../../../components/lists/list/index.tsx'
import ListRow from '../../../components/lists/list-row/index.tsx'
import Button from '../../../components/buttons/button/index.tsx'
import Select from '../../../components/inputs/select/index.tsx'
import StatusBadge from '../../../components/badges/status-badge/index.tsx'
import LineChart from '../../../components/charts/line-chart/index.tsx'
import StatCard, { type StatCardTone } from '../../../components/cards/stat-card/index.tsx'
import ErrorState from '../../../components/feedback/error-state/index.tsx'
import { useToast } from '../../../components/feedback/toast/toast-context.ts'
import { ArrowUp, ArrowDown } from '../../../components/icons/arrow-icons/index.tsx'
import { Download } from '../../../components/icons/download-icon/index.tsx'
import { baixarArquivo } from '../../../lib/baixar-arquivo.ts'
import { formatarMoeda, isoParaBR, mesPorExtenso } from '../../../lib/format.ts'

const PERIODOS: { label: string; value: PeriodoDePendencias }[] = [
  { label: 'Atrasadas', value: 'atrasadas' },
  { label: 'Hoje', value: 'hoje' },
  { label: '7 dias', value: '7d' },
  { label: '30 dias', value: '30d' },
  { label: 'Todas', value: 'todas' },
]

const TODOS_OS_PROJETOS = 'todos'

// Marcos do gráfico como a API devolve, e o rótulo de cada um no eixo.
const ROTULOS_DOS_MARCOS: Record<string, string> = {
  atrasadas: 'Atrasadas',
  hoje: 'Hoje',
}

function rotuloDoGrupo(grupo: GrupoDePendencias, hoje: string): string {
  if (grupo.atrasadas) return 'ATRASADAS'
  if (grupo.chave === hoje) return 'HOJE'

  return new Date(`${grupo.chave}T00:00:00`)
    .toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })
    .toUpperCase()
}

function comSinal(valor: number): string {
  // Zero não é crédito nem débito: sai sem sinal.
  if (valor === 0) return formatarMoeda(0)

  return `${valor >= 0 ? '+' : '−'} ${formatarMoeda(Math.abs(valor))}`
}

function valorDoLancamento(lancamento: LancamentoResumido): string {
  return comSinal(lancamento.tipo === 'entrada' ? lancamento.valor : -lancamento.valor)
}

function tomDoSaldo(valor: number): StatCardTone {
  return valor < 0 ? 'error' : 'secondary'
}

export default function PendenciasPage() {
  const [periodo, setPeriodo] = useState<PeriodoDePendencias>('30d')
  const [projeto, setProjeto] = useState(TODOS_OS_PROJETOS)
  const queryClient = useQueryClient()
  const { showToast } = useToast()

  // A lista e o export usam os mesmos filtros: o arquivo traz exatamente o que está na tela.
  const filtros: FiltrosDePendencias = {
    periodo,
    projetoIds: projeto === TODOS_OS_PROJETOS ? [] : [Number(projeto)],
  }
  const { data, isPending, isError, error, isFetching, refetch } = useQuery(pendenciasQueryOptions(filtros))

  const projetosQuery = useQuery(projetosQueryOptions())
  const projetos = projetosQuery.data
  const opcoesDeProjeto = [
    { label: 'Todos os projetos', value: TODOS_OS_PROJETOS },
    ...(projetos ?? []).map((item) => ({ label: item.nome, value: String(item.id) })),
  ]

  const metricas = data?.metricas
  const cards: { label: string; value: string; tone: StatCardTone }[] = [
    {
      label: 'SALDO ATUAL (PAGO)',
      value: metricas ? comSinal(metricas.saldoAtual) : '—',
      tone: metricas ? tomDoSaldo(metricas.saldoAtual) : 'default',
    },
    { label: 'A RECEBER', value: metricas ? comSinal(metricas.aReceber) : '—', tone: 'secondary' },
    { label: 'A PAGAR', value: metricas ? comSinal(-metricas.aPagar) : '—', tone: 'error' },
    {
      label: 'SALDO PROJETADO - 30D',
      value: metricas ? comSinal(metricas.saldoProjetado30d) : '—',
      tone: metricas ? tomDoSaldo(metricas.saldoProjetado30d) : 'default',
    },
  ]

  const projecao = (data?.projecao ?? []).map((ponto) => ({
    marco: ROTULOS_DOS_MARCOS[ponto.marco] ?? ponto.marco,
    saldo: ponto.saldo,
  }))

  // O backend cria o lançamento pago a partir da pendência; aqui só se pede e se recarrega.
  const pagar = useMutation({
    mutationFn: (id: number) => registrarPagamento(id),
    onSuccess: async ({ lancamento }) => {
      await invalidarFinanceiro(queryClient)
      showToast(lancamento.tipo === 'entrada' ? 'Recebimento registrado.' : 'Pagamento registrado.')
    },
    onError: (erro) => showToast(mensagemDeErro(erro), 'error'),
  })

  const exportar = useMutation({
    mutationFn: exportarPendenciasIcs,
    onSuccess: ({ blob, nome }) => baixarArquivo(blob, nome),
    onError: (erro) => showToast(mensagemDeErro(erro), 'error'),
  })

  return (
    <div className="flex flex-col gap-8 p-6 md:p-8 max-w-7xl mx-auto">
      <PageHeader title="Pendências" subtitle={data ? mesPorExtenso(data.hoje) : undefined} />

      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold tracking-wider text-base-content/60 uppercase">
            Período
          </span>
          <Select
            label="Período"
            name="periodo"
            options={PERIODOS}
            value={periodo}
            onChange={(e) => setPeriodo(e.target.value as PeriodoDePendencias)}
          />
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold tracking-wider text-base-content/60 uppercase">
            Projeto
          </span>
          <Select
            label="Projeto"
            name="projeto"
            options={opcoesDeProjeto}
            value={projeto}
            onChange={(e) => setProjeto(e.target.value)}
          />
        </div>

        <div className="flex-1" />

        <Button
          variant="outline"
          size="sm"
          loading={exportar.isPending}
          disabled={!data || data.total === 0}
          onClick={() => exportar.mutate(filtros)}
        >
          <Download className="w-4 h-4 mr-2" />
          Exportar .ics
        </Button>
      </div>

      {/* Sem os projetos o filtro fica só com "Todos": avisa, em vez de falhar calado. */}
      {projetosQuery.isError && (
        <p role="alert" className="-mt-4 flex flex-wrap items-center gap-2 text-sm text-error">
          Não foi possível carregar os projetos do filtro: {mensagemDeErro(projetosQuery.error)}
          <Button size="sm" variant="ghost" loading={projetosQuery.isFetching} onClick={() => void projetosQuery.refetch()}>
            Tentar de novo
          </Button>
        </p>
      )}

      {isError ? (
        <ErrorState
          title="Não foi possível carregar as pendências"
          message={mensagemDeErro(error)}
          retrying={isFetching}
          onRetry={() => void refetch()}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {cards.map((card) => (
              <StatCard key={card.label} label={card.label} value={card.value} tone={card.tone} />
            ))}
          </div>

          <Card title="PROJEÇÃO DO SALDO">
            {isPending ? (
              <div className="skeleton h-60 w-full" />
            ) : (
              <LineChart
                data={projecao}
                xKey="marco"
                series={[{ key: 'saldo', label: 'Saldo projetado', color: 'secondary' }]}
                valueFormatter={formatarMoeda}
              />
            )}
          </Card>

          <Card>
            <div className="flex flex-col gap-6">
              <div className="flex justify-between items-end border-b border-base-300 pb-2">
                <h2 className="text-sm font-semibold tracking-widest text-base-content/70 uppercase">
                  Pendências
                </h2>
                <span className="text-sm text-base-content/70">
                  {data ? `${data.total} ${data.total === 1 ? 'item' : 'itens'}` : ''}
                </span>
              </div>

              {isPending || !data ? (
                <div className="space-y-3">
                  <div className="skeleton h-16 w-full" />
                  <div className="skeleton h-16 w-full" />
                  <div className="skeleton h-16 w-full" />
                </div>
              ) : data.grupos.length === 0 ? (
                <div className="flex items-center justify-center rounded-lg border border-dashed border-base-300 bg-base-200/50 py-10 text-sm text-base-content/50">
                  Nenhuma pendência para os filtros selecionados.
                </div>
              ) : (
                data.grupos.map((grupo) => (
                  <section key={grupo.chave} className="flex flex-col gap-3" aria-label={rotuloDoGrupo(grupo, data.hoje)}>
                    <h3 className="text-xs font-semibold tracking-wider text-base-content/60 uppercase ml-2">
                      {rotuloDoGrupo(grupo, data.hoje)}
                    </h3>

                    <List>
                      {grupo.itens.map((item) => (
                        <ListRow
                          key={item.id}
                          icon={
                            <div
                              className={`p-2 rounded-full ${
                                item.tipo === 'entrada'
                                  ? 'bg-base-200 text-secondary'
                                  : 'bg-base-200 text-error'
                              }`}
                            >
                              {item.tipo === 'entrada' ? (
                                <ArrowUp className="w-4 h-4" />
                              ) : (
                                <ArrowDown className="w-4 h-4" />
                              )}
                            </div>
                          }
                          title={
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-base-content">
                                {item.descricao}
                              </span>

                              <StatusBadge
                                label="Pendente"
                                color="warning"
                              />
                            </div>
                          }
                          meta={`${item.projeto} · ${item.categoria} · ${
                            item.data < data.hoje ? 'venceu em' : 'vence em'
                          } ${isoParaBR(item.data)}`}
                          value={
                            <span
                              className={`font-medium ${
                                item.tipo === 'entrada'
                                  ? 'text-secondary'
                                  : 'text-error'
                              }`}
                            >
                              {valorDoLancamento(item)}
                            </span>
                          }
                          actions={
                            <Button
                              variant="outline"
                              size="sm"
                              loading={pagar.isPending && pagar.variables === item.id}
                              disabled={pagar.isPending}
                              onClick={() => pagar.mutate(item.id)}
                            >
                              {item.tipo === 'entrada'
                                ? 'Registrar pago'
                                : 'Marcar como pago'}
                            </Button>
                          }
                        />
                      ))}
                    </List>
                  </section>
                ))
              )}
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
