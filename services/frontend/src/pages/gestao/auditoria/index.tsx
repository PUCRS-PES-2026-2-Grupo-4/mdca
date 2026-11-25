import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'

import { mensagemDeErro } from '../../../api/client/index.ts'
import { auditoriaQueryOptions } from '../../../api/services/gestao/auditoria/buscar-auditoria.tsx'
import type {
  AcaoDeAuditoria,
  FiltrosDeAuditoria,
  RegistroDeAuditoria,
  TipoDeEntidade,
} from '../../../api/services/gestao/auditoria/types.tsx'

import StatusBadge from '../../../components/badges/status-badge/index.tsx'
import Button from '../../../components/buttons/button/index.tsx'
import Card from '../../../components/cards/card/index.tsx'
import ErrorState from '../../../components/feedback/error-state/index.tsx'
import ChipGroup from '../../../components/filters/chip-group/index.tsx'
import FilterBar from '../../../components/filters/filter-bar/index.tsx'
import DateField from '../../../components/inputs/date-field/index.tsx'
import SearchField from '../../../components/inputs/search-field/index.tsx'
import { PageHeader } from '../../../components/layout/page-header/index.tsx'
import DataTable, { type DataTableColumn } from '../../../components/tables/data-table/index.tsx'
import { useDebouncedValue } from '../../../lib/use-debounced-value.ts'
import { ACOES, dataHora, resumir, rotuloDoTipo, TIPOS_DE_ENTIDADE } from './apresentacao.ts'
import DetalheDoRegistro from './detalhe.tsx'
import './styles.css'

const ACAO = Object.fromEntries(ACOES.map((acao) => [acao.value, acao])) as Record<AcaoDeAuditoria, (typeof ACOES)[number]>

function alternar<T extends string>(lista: T[], valor: T): T[] {
  return lista.includes(valor) ? lista.filter((item) => item !== valor) : [...lista, valor]
}

function GestaoAuditoria() {
  const [acoes, setAcoes] = useState<AcaoDeAuditoria[]>([])
  const [tipos, setTipos] = useState<TipoDeEntidade[]>([])
  const [busca, setBusca] = useState('')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [aberto, setAberto] = useState<RegistroDeAuditoria | null>(null)
  const buscaAtrasada = useDebouncedValue(busca)

  const filtros: FiltrosDeAuditoria = {
    acoes,
    tipos,
    busca: buscaAtrasada || undefined,
    de: de || undefined,
    ate: ate || undefined,
  }
  const { data, isPending, isError, error, isFetching, refetch } = useQuery(auditoriaQueryOptions(filtros))

  const ativos = acoes.length + tipos.length + (busca ? 1 : 0) + (de ? 1 : 0) + (ate ? 1 : 0)
  const limpar = () => {
    setAcoes([])
    setTipos([])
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
      key: 'entidade',
      header: 'Cadastro',
      render: ({ entidade }) => (
        <div>
          <p className="text-xs text-base-content/60">{rotuloDoTipo(entidade.tipo)}</p>
          <p className={entidade.excluido ? 'line-through text-base-content/60' : ''}>{entidade.descricao}</p>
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
          <span className="shrink-0 text-xs font-medium text-primary" aria-hidden="true">
            Ver detalhes ›
          </span>
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-6 p-6 md:p-8 max-w-7xl mx-auto">
      <PageHeader
        title="Auditoria"
        subtitle="Quem fez o quê nos cadastros da gestão, e quando. Clique num registro para ver o antes → depois."
      />

      <FilterBar activeCount={ativos} onClear={limpar}>
        <SearchField
          value={busca}
          onChange={setBusca}
          placeholder="Buscar por cadastro ou usuário"
          ariaLabel="Buscar na auditoria por cadastro ou usuário"
          className="w-full sm:w-72"
        />
        <div className="flex items-end gap-2">
          <DateField label="De" name="de" size="sm" value={de} max={ate || undefined} onChange={setDe} />
          <DateField label="Até" name="ate" size="sm" value={ate} min={de || undefined} onChange={setAte} />
        </div>
      </FilterBar>

      <div className="flex flex-col gap-3">
        <ChipGroup
          label="Ação"
          color="primary"
          options={ACOES.map((acao) => ({
            value: acao.value,
            label: data ? `${acao.label} (${data.totaisPorAcao[acao.value] ?? 0})` : acao.label,
          }))}
          selected={acoes}
          onToggle={(valor) => setAcoes((atuais) => alternar(atuais, valor as AcaoDeAuditoria))}
        />
        <ChipGroup
          label="Cadastro"
          color="primary"
          options={TIPOS_DE_ENTIDADE.map((tipo) => ({
            value: tipo.value,
            label: data ? `${tipo.label} (${data.totaisPorTipo[tipo.value] ?? 0})` : tipo.label,
          }))}
          selected={tipos}
          onToggle={(valor) => setTipos((atuais) => alternar(atuais, valor as TipoDeEntidade))}
        />
      </div>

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

      <DetalheDoRegistro registro={aberto} onClose={() => setAberto(null)} />
    </div>
  )
}

export default GestaoAuditoria
