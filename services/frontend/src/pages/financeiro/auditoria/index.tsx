import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { mensagemDeErro } from '../../../api/client/index.ts'
import { auditoriaQueryOptions } from '../../../api/services/financeiro/auditoria/buscar-auditoria.ts'
import type {
  AcaoDeAuditoria,
  FiltrosDeAuditoria,
  RegistroDeAuditoria,
} from '../../../api/services/financeiro/auditoria/types.ts'
import { invalidarFinanceiro } from '../../../api/services/financeiro/invalidar.ts'
import { RESTAURACAO_DISPONIVEL, restaurarLancamento } from '../../../api/services/financeiro/lancamentos/restaurar-lancamento.ts'

import StatusBadge from '../../../components/badges/status-badge/index.tsx'
import Button from '../../../components/buttons/button/index.tsx'
import Card from '../../../components/cards/card/index.tsx'
import ErrorState from '../../../components/feedback/error-state/index.tsx'
import { useToast } from '../../../components/feedback/toast/toast-context.ts'
import ChipGroup from '../../../components/filters/chip-group/index.tsx'
import FilterBar from '../../../components/filters/filter-bar/index.tsx'
import DateField from '../../../components/inputs/date-field/index.tsx'
import SearchField from '../../../components/inputs/search-field/index.tsx'
import { PageHeader } from '../../../components/layout/page-header/index.tsx'
import DataTable, { type DataTableColumn } from '../../../components/tables/data-table/index.tsx'
import { useDebouncedValue } from '../../../lib/use-debounced-value.ts'
import { ACOES, dataHora, resumir } from './apresentacao.ts'
import DetalheDoRegistro from './detalhe.tsx'
import './styles.css'

const ACAO = Object.fromEntries(ACOES.map((acao) => [acao.value, acao])) as Record<AcaoDeAuditoria, (typeof ACOES)[number]>

function FinanceiroAuditoria() {
  const [acoes, setAcoes] = useState<AcaoDeAuditoria[]>([])
  const [busca, setBusca] = useState('')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [aberto, setAberto] = useState<RegistroDeAuditoria | null>(null)
  const buscaAtrasada = useDebouncedValue(busca)
  const queryClient = useQueryClient()
  const { showToast } = useToast()

  const filtros: FiltrosDeAuditoria = {
    acoes,
    busca: buscaAtrasada || undefined,
    de: de || undefined,
    ate: ate || undefined,
  }
  const { data, isPending, isError, error, isFetching, refetch } = useQuery(auditoriaQueryOptions(filtros))

  const restaurar = useMutation({
    mutationFn: (registro: RegistroDeAuditoria) => restaurarLancamento(registro.lancamento.id),
    onSuccess: async (lancamento) => {
      setAberto(null)
      await invalidarFinanceiro(queryClient)
      showToast(`"${lancamento.descricao}" voltou para os lançamentos.`)
    },
    onError: (falha) => showToast(mensagemDeErro(falha), 'error'),
  })

  const alternarAcao = (valor: string) => {
    const acao = valor as AcaoDeAuditoria
    setAcoes((atuais) => (atuais.includes(acao) ? atuais.filter((item) => item !== acao) : [...atuais, acao]))
  }

  const ativos = acoes.length + (busca ? 1 : 0) + (de ? 1 : 0) + (ate ? 1 : 0)
  const limpar = () => {
    setAcoes([])
    setBusca('')
    setDe('')
    setAte('')
  }

  const colunas: DataTableColumn<RegistroDeAuditoria>[] = [
    {
      key: 'quando',
      header: 'Data/Hora',
      width: '150px',
      render: (registro) => <span className="whitespace-nowrap tabular-nums">{dataHora(registro.quando)}</span>,
    },
    {
      key: 'usuario',
      header: 'Usuário',
      render: ({ usuario }) => (
        <div className="min-w-0">
          <p className="font-medium">{usuario.nome}</p>
          {usuario.email && <p className="text-xs text-base-content/60">{usuario.email}</p>}
        </div>
      ),
    },
    {
      key: 'acao',
      header: 'Ação',
      render: ({ acao }) => <StatusBadge label={ACAO[acao].label} color={ACAO[acao].cor} variant={ACAO[acao].variante} />,
    },
    {
      key: 'lancamento',
      header: 'Lançamento',
      render: ({ lancamento }) => (
        <div>
          <p className="text-xs text-base-content/60 tabular-nums">#{lancamento.id}</p>
          <p className={lancamento.excluido ? 'line-through text-base-content/60' : ''}>{lancamento.descricao}</p>
        </div>
      ),
    },
    {
      key: 'detalhes',
      header: 'Detalhes/Motivo',
      render: (registro) => (
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className={registro.mudancas.length === 0 && !registro.motivo ? 'text-base-content/40' : 'line-clamp-1'}>
            {resumir(registro)}
          </span>
          <span className="shrink-0 text-xs font-medium text-secondary" aria-hidden="true">
            Ver detalhes ›
          </span>
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-6 p-6 md:p-8 max-w-7xl mx-auto">
      <PageHeader title="Auditoria" subtitle="Quem fez o quê nos lançamentos, e quando. Clique num registro para ver o antes → depois." />

      <FilterBar activeCount={ativos} onClear={limpar}>
        <SearchField
          value={busca}
          onChange={setBusca}
          placeholder="Buscar por lançamento ou usuário"
          ariaLabel="Buscar na auditoria por lançamento ou usuário"
          className="w-full sm:w-72"
        />
        <div className="flex items-end gap-2">
          <DateField label="De" name="de" size="sm" value={de} max={ate || undefined} onChange={setDe} />
          <DateField label="Até" name="ate" size="sm" value={ate} min={de || undefined} onChange={setAte} />
        </div>
      </FilterBar>

      <ChipGroup
        label="Ação"
        color="secondary"
        options={ACOES.map((acao) => ({
          value: acao.value,
          label: data ? `${acao.label} (${data.totaisPorAcao[acao.value]})` : acao.label,
        }))}
        selected={acoes}
        onToggle={alternarAcao}
      />

      {isError ? (
        <ErrorState
          title="Não foi possível carregar a auditoria"
          message={mensagemDeErro(error)}
          retrying={isFetching}
          onRetry={() => void refetch()}
        />
      ) : (
        <Card>
          <p className="mb-2 text-sm text-base-content/60" aria-live="polite">
            {data ? `${data.total} ${data.total === 1 ? 'registro' : 'registros'}` : 'Carregando…'}
          </p>
          <DataTable
            columns={colunas}
            rows={data?.registros ?? []}
            getRowId={(registro) => registro.id}
            onRowClick={setAberto}
            loading={isPending}
            emptyMessage={ativos > 0 ? 'Nenhum registro com esses filtros.' : 'Nenhum registro ainda.'}
            emptyAction={
              ativos > 0 ? (
                <Button size="sm" variant="ghost" onClick={limpar}>
                  Limpar filtros
                </Button>
              ) : undefined
            }
          />
        </Card>
      )}

      <DetalheDoRegistro
        registro={aberto}
        onClose={() => setAberto(null)}
        acoes={
          aberto &&
          RESTAURACAO_DISPONIVEL &&
          aberto.acao === 'excluido' &&
          aberto.lancamento.excluido && (
            <Button
              size="sm"
              variant="outline"
              color="secondary"
              loading={restaurar.isPending}
              disabled={restaurar.isPending}
              onClick={() => restaurar.mutate(aberto)}
              aria-label={`Restaurar ${aberto.lancamento.descricao}`}
            >
              Restaurar
            </Button>
          )
        }
      />
    </div>
  )
}

export default FinanceiroAuditoria
