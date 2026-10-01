import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'

import { HOJE_MOCK } from '../../../api/services/financeiro/lancamentos/mock-db'
import type { LancamentoResumido } from '../../../api/services/financeiro/lancamentos/types'
import { projetosQueryOptions } from '../../../api/services/financeiro/referencias/listar-projetos'
import { resumoFinanceiroQueryOptions } from '../../../api/services/financeiro/visao-geral/obter-resumo'

import { PageHeader } from '../../../components/layout/page-header'
import Card from '../../../components/cards/card'
import List from '../../../components/lists/list'
import ListRow from '../../../components/lists/list-row'
import Button from '../../../components/buttons/button'
import Select from '../../../components/inputs/select'
import StatusBadge from '../../../components/badges/status-badge'
import LineChart from '../../../components/charts/line-chart'
import StatCard from '../../../components/cards/stat-card'
import { ArrowUp, ArrowDown } from '../../../components/icons/arrow-icons'
import { Download } from '../../../components/icons/download-icon'

const MOCK_STATS = [
  { label: 'SALDO ATUAL (PAGO)', value: '+R$ 35.210', tone: 'secondary' },
  { label: 'A RECEBER', value: '+R$ 49.000', tone: 'secondary' },
  { label: 'A PAGAR', value: '-R$ 61.390', tone: 'error' },
  { label: 'SALDO PROJETADO - 30D', value: '+R$ 22.820', tone: 'secondary' },
]

const MOCK_PERIODOS = [
  { label: 'Atrasadas', value: 'atrasadas' },
  { label: 'Hoje', value: 'hoje' },
  { label: '7 dias', value: '7d' },
  { label: '30 dias', value: '30d' },
  { label: 'Todas', value: 'todas' },
]

const MOCK_PROJECAO = [
  { marco: 'Atrasadas', saldo: 38410 },
  { marco: 'Hoje', saldo: 35210 },
  { marco: '+7d', saldo: 33210 },
  { marco: '+14d', saldo: 29610 },
  { marco: '+30d', saldo: 22820 },
]

function rotuloData(data: string): string {
  if (data === HOJE_MOCK) return 'HOJE'

  const dataObj = new Date(`${data}T00:00:00`)

  return dataObj
    .toLocaleDateString('pt-BR', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
    })
    .toUpperCase()
}

function agruparPorData(lancamentos: LancamentoResumido[]) {
  const grupos = new Map<string, LancamentoResumido[]>()

  for (const lancamento of lancamentos) {
    const chave = lancamento.data < HOJE_MOCK ? 'atrasadas' : lancamento.data
    const items = grupos.get(chave) ?? []
    items.push(lancamento)
    grupos.set(chave, items)
  }

  return Array.from(grupos.entries())
    .sort(([chaveA], [chaveB]) => {
      if (chaveA === 'atrasadas') return -1
      if (chaveB === 'atrasadas') return 1
      return chaveA.localeCompare(chaveB)
    })
    .map(([chave, items]) => ({
      data: chave,
      dataLabel: chave === 'atrasadas' ? 'ATRASADAS' : rotuloData(chave),
      items,
    }))
}

const formatarMoeda = (valor: number) => `R$ ${valor.toLocaleString('pt-BR')}`

function valorDoLancamento(lancamento: LancamentoResumido): string {
  const valor =
    lancamento.tipo === 'entrada'
      ? lancamento.valor
      : -lancamento.valor

  return `${valor >= 0 ? '+' : '−'} ${formatarMoeda(Math.abs(valor))}`
}

export default function PendenciasPage() {
  const [periodo, setPeriodo] = useState('30d')
  const [projeto, setProjeto] = useState('todos')

  const { data: resumo, isPending } = useQuery(
    resumoFinanceiroQueryOptions(HOJE_MOCK.slice(0, 7)),
  )

  const { data: projetos } = useQuery(projetosQueryOptions())
  const opcoesDeProjeto = [
    { label: 'Todos os projetos', value: 'todos' },
    ...(projetos ?? []).map((item) => ({ label: item.nome, value: String(item.id) })),
  ]

  const pendencias = resumo?.proximosVencimentos ?? []

  const pendenciasFiltradas = useMemo(() => {
    return pendencias.filter((lancamento) => {
      const pertenceAoProjeto =
        projeto === 'todos' || String(lancamento.projetoId) === projeto
      
      if (!pertenceAoProjeto) return false

      if (periodo === 'todas') return true
      if (periodo === 'atrasadas') return lancamento.data < HOJE_MOCK
      if (periodo === 'hoje') return lancamento.data === HOJE_MOCK

      const hoje = new Date(`${HOJE_MOCK}T00:00:00`).getTime()
      const vencimento = new Date(`${lancamento.data}T00:00:00`).getTime()
      const diffDias = Math.ceil((vencimento - hoje) / (1000 * 60 * 60 * 24))

      // Próximos 7 dias (incluindo hoje, excluindo atrasadas)
      if (periodo === '7d') return diffDias >= 0 && diffDias <= 7
      
      // Próximos 30 dias (incluindo hoje, excluindo atrasadas e limites além de 30)
      if (periodo === '30d') return diffDias >= 0 && diffDias <= 30

      return false
    })
  }, [pendencias, periodo, projeto])

  const gruposFiltrados = useMemo(
    () => agruparPorData(pendenciasFiltradas),
    [pendenciasFiltradas],
  )

  const totalFiltrado = pendenciasFiltradas.length

  const handleRegistrarPagamento = (id: number) => {
    /*
     * -------------------------------------------------------------
     * INTEGRAÇÃO COM A API (Quando o backend estiver pronto)
     * -------------------------------------------------------------
     * REGRA DE NEGÓCIO: A ação de "Registrar/Marcar como pago" não
     * deve apenas alterar o status da pendência. O backend (ou a
     * mutation enviada pelo frontend) deve gerar um novo 'lançamento'
     * financeiro automaticamente, herdando TODAS as informações da
     * pendência (valor, tipo, projeto, metadados, etc).
     */
    console.log('Registrar pagamento da pendência:', id)
  }

  return (
    <div className="flex flex-col gap-8 p-6 md:p-8 max-w-7xl mx-auto">
      <PageHeader title="Pendências" subtitle="Agosto 2026" />

      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold tracking-wider text-base-content/60 uppercase">
            Período
          </span>
          <Select
            label="Período"
            options={MOCK_PERIODOS}
            value={periodo}
            onChange={(e) => setPeriodo(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold tracking-wider text-base-content/60 uppercase">
            Projeto
          </span>
          <Select
            label="Projeto"
            options={opcoesDeProjeto}
            value={projeto}
            onChange={(e) => setProjeto(e.target.value)}
          />
        </div>

        <div className="flex-1" />

        <Button variant="outline" size="sm">
          <Download className="w-4 h-4 mr-2" />
          Exportar .ics
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {MOCK_STATS.map((stat, idx) => (
          <StatCard
            key={idx}
            label={stat.label}
            value={stat.value}
            tone={stat.tone as any}
          />
        ))}
      </div>

      <Card title="PROJEÇÃO DO SALDO">
        <LineChart
          data={MOCK_PROJECAO}
          xKey="marco"
          series={[{ key: 'saldo', label: 'Saldo projetado', color: 'secondary' }]}
          valueFormatter={formatarMoeda}
        />
      </Card>

      <Card>
        <div className="flex flex-col gap-6">
          <div className="flex justify-between items-end border-b border-base-300 pb-2">
            <h2 className="text-sm font-semibold tracking-widest text-base-content/70 uppercase">
              Pendências
            </h2>
            <span className="text-sm text-base-content/70">
              {totalFiltrado} items
            </span>
          </div>

          {isPending ? (
            <div className="space-y-3">
              <div className="skeleton h-16 w-full" />
              <div className="skeleton h-16 w-full" />
              <div className="skeleton h-16 w-full" />
            </div>
          ) : gruposFiltrados.length === 0 ? (
            <div className="flex items-center justify-center rounded-lg border border-dashed border-base-300 bg-base-200/50 py-10 text-sm text-base-content/50">
              Nenhuma pendência para os filtros selecionados.
            </div>
          ) : (
            gruposFiltrados.map((grupo) => (
              <div key={grupo.data} className="flex flex-col gap-3">
                <h3 className="text-xs font-semibold tracking-wider text-base-content/60 uppercase ml-2">
                  {grupo.dataLabel}
                </h3>

                <List>
                  {grupo.items.map((item) => (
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
                        item.data < HOJE_MOCK ? 'venceu em' : 'vence em'
                      } ${item.data}`}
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
                          onClick={() => handleRegistrarPagamento(item.id)}
                        >
                          {item.tipo === 'entrada'
                            ? 'Registrar pago'
                            : 'Marcar como pago'}
                        </Button>
                      }
                    />
                  ))}
                </List>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  )
}