import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { mensagemDeErro } from '../../../api/client/index.ts'
import type { LancamentoResumido, TipoLancamento } from '../../../api/services/financeiro/lancamentos/types.ts'
import {
  resumoFinanceiroQueryOptions,
  type ResultadoDoProjeto,
} from '../../../api/services/financeiro/visao-geral/obter-resumo.ts'
import StatusBadge from '../../../components/badges/status-badge/index.tsx'
import StatCard from '../../../components/cards/stat-card/index.tsx'
import Card from '../../../components/cards/card/index.tsx'
import ErrorState from '../../../components/feedback/error-state/index.tsx'
import BarList from '../../../components/charts/bar-list/index.tsx'
import ProgressBar, { type ProgressBarColor } from '../../../components/data-display/progress-bar/index.tsx'
import PeriodStepper from '../../../components/filters/period-stepper/index.tsx'
import { ActionBar } from '../../../components/layout/action-bar/index.tsx'
import { PageHeader } from '../../../components/layout/page-header/index.tsx'
import List from '../../../components/lists/list/index.tsx'
import ListRow from '../../../components/lists/list-row/index.tsx'
import DataTable, { type DataTableColumn } from '../../../components/tables/data-table/index.tsx'
import { formatarMoeda, isoParaBR, mesDaData, mesPorExtensoDoMes, somarMeses } from '../../../lib/format.ts'
import { ComHoje } from '../com-hoje.tsx'
import DetalheDoLancamento from '../lancamentos/detalhe.tsx'

// A página é quem conhece o domínio: traduz tipo e uso do orçamento para cores do tema.
const ICONES_POR_TIPO: Record<TipoLancamento, string> = {
  entrada: '↑',
  saida: '↓',
  planejado: '⏳',
}

function corDoOrcamento(pct: number): ProgressBarColor {
  if (pct > 100) return 'error'
  if (pct > 85) return 'warning'

  return 'secondary'
}

function comSinal(valor: number): string {
  return `${valor >= 0 ? '+' : '−'} ${formatarMoeda(Math.abs(valor))}`
}

function valorDoLancamento(lancamento: LancamentoResumido): string {
  return comSinal(lancamento.tipo === 'entrada' ? lancamento.valor : -lancamento.valor)
}

function porcentagem(pct: number): string {
  return `${Math.round(pct)}%`
}

type LinhaDoProjeto = ResultadoDoProjeto & { total?: boolean }

function BarrasCarregando() {
  return (
    <div className="space-y-4">
      <div className="skeleton h-8 w-full" />
      <div className="skeleton h-8 w-full" />
      <div className="skeleton h-8 w-full" />
    </div>
  )
}

function Rotulo({ children }: { children: ReactNode }) {
  return <p className="text-xs uppercase tracking-[0.14em] text-base-content/60">{children}</p>
}

const CLASSE_DO_LINK = 'link link-hover text-sm font-medium text-secondary'

type VisaoGeralProps = {
  /** Data de hoje (ISO) segundo o backend: define o mês em que a tela abre. */
  hoje: string
}

export function VisaoGeral({ hoje }: VisaoGeralProps) {
  const navigate = useNavigate()
  const [mes, setMes] = useState(mesDaData(hoje))
  const [detalhe, setDetalhe] = useState<LancamentoResumido | null>(null)
  const { data: resumo, isPending, isError, error, isFetching, refetch } = useQuery(resumoFinanceiroQueryOptions(mes))

  const nomeDoMes = mesPorExtensoDoMes(mes)
  const abrirLancamentos = (filtro: { categoriaId?: number; projetoId?: number }) =>
    navigate({ to: '/financeiro/lancamentos', search: { mes, ...filtro } })

  const colunas: DataTableColumn<LinhaDoProjeto>[] = [
    {
      key: 'projeto',
      header: 'Projeto',
      render: (linha) => <span className={linha.total ? 'font-semibold' : ''}>{linha.projeto}</span>,
    },
    {
      key: 'receitas',
      header: 'Receitas',
      align: 'right',
      render: (linha) => <span className="tabular-nums text-success">{formatarMoeda(linha.receitas)}</span>,
    },
    {
      key: 'despesas',
      header: 'Despesas',
      align: 'right',
      render: (linha) => <span className="tabular-nums text-error">{formatarMoeda(linha.despesas)}</span>,
    },
    {
      key: 'saldo',
      header: 'Saldo',
      align: 'right',
      render: (linha) => (
        <span className={`tabular-nums font-semibold ${linha.saldo >= 0 ? 'text-secondary' : 'text-error'}`}>
          {comSinal(linha.saldo)}
        </span>
      ),
    },
    {
      key: 'aReceber',
      header: 'A receber',
      align: 'right',
      render: (linha) => <span className="tabular-nums text-success">{formatarMoeda(linha.aReceber)}</span>,
    },
    {
      key: 'aPagar',
      header: 'A pagar',
      align: 'right',
      render: (linha) => <span className="tabular-nums text-warning">{formatarMoeda(linha.aPagar)}</span>,
    },
  ]

  const linhasDoProjeto: LinhaDoProjeto[] = resumo?.porProjeto.length
    ? [...resumo.porProjeto, { projetoId: 0, projeto: 'Total', ...resumo.totalPorProjeto, total: true }]
    : []

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-10">
      <div className="space-y-6">
        <PageHeader title="Visão Geral" />
        <ActionBar
          leftContent={
            <PeriodStepper
              label={nomeDoMes}
              onPrevious={() => setMes((atual) => somarMeses(atual, -1))}
              onNext={() => setMes((atual) => somarMeses(atual, 1))}
              previousLabel="Mês anterior"
              nextLabel="Próximo mês"
            />
          }
        />
      </div>

      {isError ? (
        <ErrorState
          title="Não foi possível carregar a visão geral"
          message={mensagemDeErro(error)}
          retrying={isFetching}
          onRetry={() => void refetch()}
        />
      ) : (
        <>
          {/* Resultado do mês */}
          <section className="space-y-4" aria-label={`Resultado de ${nomeDoMes}`}>
            <Card>
              <Rotulo>Resultado · {nomeDoMes}</Rotulo>
              {resumo ? (
                <p
                  className={`font-display text-5xl font-light tabular-nums ${
                    resumo.resultado.saldo >= 0 ? 'text-secondary' : 'text-error'
                  }`}
                >
                  {comSinal(resumo.resultado.saldo)}
                </p>
              ) : (
                <div className="skeleton h-12 w-64" />
              )}
              <p className="text-sm text-base-content/60">Saldo do mês selecionado</p>
            </Card>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Entradas"
                value={resumo ? formatarMoeda(resumo.resultado.entradas) : '—'}
                sub="Pagas no mês"
                tone="success"
              />
              <StatCard
                label="Saídas"
                value={resumo ? formatarMoeda(resumo.resultado.saidas) : '—'}
                sub="Pagas no mês"
                tone="error"
              />
              {/* A receber e a pagar não se somam: o card mostra o a pagar e o a receber à parte. */}
              <StatCard
                label="A pagar"
                value={resumo ? formatarMoeda(resumo.resultado.aPagar) : '—'}
                sub={
                  resumo
                    ? `Pendentes no mês · a receber ${formatarMoeda(resumo.resultado.aReceber)}`
                    : 'Pendentes no mês'
                }
                tone="warning"
              />
              {/* A projeção parte de hoje, não do mês selecionado. */}
              <StatCard
                label="Saldo projetado (30d)"
                value={resumo ? formatarMoeda(resumo.resultado.saldoProjetado30d) : '—'}
                sub={`A partir de hoje (${isoParaBR(hoje)})`}
                tone={resumo && resumo.resultado.saldoProjetado30d < 0 ? 'error' : 'secondary'}
              />
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-5">
            <Card
              className="lg:col-span-3"
              title="Últimos lançamentos"
              actions={
                <Link className={CLASSE_DO_LINK} to="/financeiro/lancamentos" search={{ mes }}>
                  Ver todos →
                </Link>
              }
            >
              {isPending || !resumo ? (
                <div className="space-y-3">
                  <div className="skeleton h-12 w-full" />
                  <div className="skeleton h-12 w-full" />
                  <div className="skeleton h-12 w-full" />
                </div>
              ) : (
                <>
                  {resumo.ultimos.length === 0 && (
                    <p className="text-sm text-base-content/60">Nenhum lançamento pago no mês até hoje.</p>
                  )}
                  <List ariaLabel="Últimos lançamentos" className={resumo.ultimos.length === 0 ? 'hidden' : ''}>
                    {resumo.ultimos.map((lancamento) => (
                      <ListRow
                        key={lancamento.id}
                        icon={ICONES_POR_TIPO[lancamento.tipo]}
                        title={lancamento.descricao}
                        meta={`${lancamento.categoria} · ${isoParaBR(lancamento.data)}`}
                        value={valorDoLancamento(lancamento)}
                        valueTone={lancamento.tipo === 'entrada' ? 'success' : 'error'}
                        onClick={() => setDetalhe(lancamento)}
                        opensDialog
                      />
                    ))}
                  </List>
                  <p className="text-sm text-base-content/60">
                    ↻ {resumo.recorrentesAtivos} lançamentos recorrentes ativos
                  </p>

                  <div className="mt-4 flex items-center justify-between gap-4 border-t border-base-300 pt-4">
                    <h3 className="text-lg text-warning">Próximos vencimentos</h3>
                    <Link className={CLASSE_DO_LINK} to="/financeiro/pendencias">Ver pendências →</Link>
                  </div>
                  {/* Os vencimentos não seguem o mês selecionado: são as pendências em aberto hoje. */}
                  <p className="text-sm text-base-content/60">Em aberto hoje ({isoParaBR(hoje)}), de qualquer mês</p>
                  {resumo.proximosVencimentos.length === 0 ? (
                    <p className="text-sm text-base-content/60">Nenhum lançamento pendente.</p>
                  ) : (
                    <List ariaLabel="Próximos vencimentos">
                      {resumo.proximosVencimentos.map((lancamento) => (
                        <ListRow
                          key={lancamento.id}
                          icon={ICONES_POR_TIPO[lancamento.tipo]}
                          title={lancamento.descricao}
                          meta={`${lancamento.projeto} · ${
                            lancamento.data < hoje ? 'venceu em' : 'vence em'
                          } ${isoParaBR(lancamento.data)}`}
                          badge={<StatusBadge label="Pendente" color="warning" />}
                          value={valorDoLancamento(lancamento)}
                          valueTone="warning"
                          onClick={() => setDetalhe(lancamento)}
                          opensDialog
                        />
                      ))}
                    </List>
                  )}
                </>
              )}
            </Card>

            <Card
              className="lg:col-span-2"
              title="Orçamento"
              actions={<Link className={CLASSE_DO_LINK} to="/financeiro/orcamento">Detalhes →</Link>}
            >
              {isPending || !resumo ? (
                <BarrasCarregando />
              ) : resumo.orcamentos.length === 0 ? (
                <p className="text-sm text-base-content/60">Nenhum orçamento cadastrado.</p>
              ) : (
                <div className="space-y-5">
                  {resumo.orcamentos.map((orcamento) => (
                    <ProgressBar
                      key={orcamento.projetoId}
                      label={orcamento.projeto}
                      valueLabel={`${formatarMoeda(orcamento.gasto)} de ${formatarMoeda(orcamento.total)} · ${porcentagem(orcamento.pct)}`}
                      value={orcamento.pct}
                      color={corDoOrcamento(orcamento.pct)}
                    />
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Gastos por categoria">
              {isPending || !resumo ? (
                <BarrasCarregando />
              ) : (
                <BarList
                  ariaLabel="Gastos por categoria"
                  color="error"
                  emptyMessage="Sem despesas no mês."
                  items={resumo.gastosPorCategoria.map((fatia) => ({
                    id: String(fatia.categoriaId),
                    label: fatia.categoria,
                    value: fatia.valor,
                    valueLabel: formatarMoeda(fatia.valor),
                    hint: porcentagem(fatia.pct),
                  }))}
                  onItemClick={(id) => abrirLancamentos({ categoriaId: Number(id) })}
                  footer={
                    <span className="flex justify-between">
                      <span>Total</span>
                      <span className="font-semibold tabular-nums text-error">
                        {formatarMoeda(resumo.resultado.saidas)}
                      </span>
                    </span>
                  }
                />
              )}
            </Card>

            <Card title="Fontes de receita">
              {isPending || !resumo ? (
                <BarrasCarregando />
              ) : (
                <BarList
                  ariaLabel="Fontes de receita"
                  color="success"
                  emptyMessage="Sem receitas no mês."
                  items={resumo.receitasPorCategoria.map((fatia) => ({
                    id: String(fatia.categoriaId),
                    label: fatia.categoria,
                    value: fatia.valor,
                    valueLabel: formatarMoeda(fatia.valor),
                    hint: porcentagem(fatia.pct),
                  }))}
                  onItemClick={(id) => abrirLancamentos({ categoriaId: Number(id) })}
                  footer={
                    <span className="flex justify-between">
                      <span>Total</span>
                      <span className="font-semibold tabular-nums text-success">
                        {formatarMoeda(resumo.resultado.entradas)}
                      </span>
                    </span>
                  }
                />
              )}
            </Card>
          </div>

          <Card title={`Resultado por projeto · ${nomeDoMes}`}>
            <DataTable
              columns={colunas}
              rows={linhasDoProjeto}
              getRowId={(linha) => (linha.total ? 'total' : String(linha.projetoId))}
              onRowClick={(linha) => {
                if (!linha.total) abrirLancamentos({ projetoId: linha.projetoId })
              }}
              loading={isPending}
              skeletonRows={4}
              emptyMessage="Nenhum lançamento no mês."
            />
          </Card>
        </>
      )}

      <DetalheDoLancamento lancamento={detalhe} onClose={() => setDetalhe(null)} />
    </div>
  )
}

function FinanceiroVisaoGeral() {
  return <ComHoje titulo="Visão Geral">{(hoje) => <VisaoGeral hoje={hoje} />}</ComHoje>
}

export default FinanceiroVisaoGeral
