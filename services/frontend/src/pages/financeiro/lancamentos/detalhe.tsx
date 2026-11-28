import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { mensagemDeErro } from '../../../api/client/index.ts'
import { lancamentoQueryOptions } from '../../../api/services/financeiro/lancamentos/obter-lancamento.ts'
import type { Lancamento, LancamentoResumido } from '../../../api/services/financeiro/lancamentos/types.ts'
import StatusBadge from '../../../components/badges/status-badge/index.tsx'
import FileGallery from '../../../components/data-display/file-gallery/index.tsx'
import ErrorState from '../../../components/feedback/error-state/index.tsx'
import { Modal } from '../../../components/modals/modal/index.tsx'
import { formatarMoeda, isoParaBR } from '../../../lib/format.ts'
import {
  CORES_POR_STATUS,
  ROTULOS_POR_FREQUENCIA,
  ROTULOS_POR_STATUS,
  ROTULOS_POR_TIPO,
  VARIANTES_POR_STATUS,
} from './apresentacao.ts'

type Props = { onClose: () => void } & (
  | {
      /** O lançamento clicado; `null` fecha o detalhe. A lista de Lançamentos traz o completo: abre com ele. */
      lancamento: Lancamento | null
      /** `dataUpdatedAt` da busca da lista: diz se o lançamento dela ainda vale. */
      atualizadoEm: number
    }
  | {
      /** O lançamento clicado; `null` fecha o detalhe. Visão geral e Pendências só têm o resumo: busca o resto. */
      lancamento: LancamentoResumido | null
      atualizadoEm?: undefined
    }
)

type Inicial = { lancamento: Lancamento; atualizadoEm: number }

function Item({ rotulo, className = '', children }: { rotulo: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <dt className="text-xs uppercase tracking-wide text-base-content/60">{rotulo}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  )
}

function recorrencia(lancamento: Lancamento): string {
  if (!lancamento.frequencia) return 'Sim'
  const fim = lancamento.fimRecorrencia
  const ate =
    fim?.modo === 'ocorrencias' && fim.valor
      ? `${fim.valor} ${fim.valor === '1' ? 'ocorrência' : 'ocorrências'}`
      : fim?.modo === 'data' && fim.valor
        ? `até ${isoParaBR(fim.valor)}`
        : 'sem data de fim'

  return `${ROTULOS_POR_FREQUENCIA[lancamento.frequencia]}, ${ate}`
}

function Conteudo({ id, inicial }: { id: number; inicial?: Inicial }) {
  // Com o lançamento completo da lista, o detalhe abre com ele e só busca de novo se estiver velho.
  // O resumo não serve de initialData: faltam anexos, parceiro e observações.
  const { data: lancamento, isPending, isError, error, isFetching, refetch } = useQuery({
    ...lancamentoQueryOptions(id),
    initialData: inicial?.lancamento,
    initialDataUpdatedAt: inicial?.atualizadoEm,
  })

  if (isError) {
    return (
      <ErrorState
        title="Não foi possível carregar o lançamento"
        message={mensagemDeErro(error)}
        retrying={isFetching}
        onRetry={() => void refetch()}
      />
    )
  }

  if (isPending) {
    return (
      <div className="flex flex-col gap-3" role="status" aria-busy="true" aria-label="Carregando o lançamento">
        <div className="skeleton h-6 w-2/3" />
        <div className="skeleton h-24 w-full" />
        <div className="skeleton h-20 w-full" />
      </div>
    )
  }

  const sinal = lancamento.tipo === 'entrada' ? '+' : '−'

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{lancamento.descricao}</p>
        <StatusBadge
          label={ROTULOS_POR_STATUS[lancamento.status]}
          color={CORES_POR_STATUS[lancamento.status]}
          variant={VARIANTES_POR_STATUS[lancamento.status]}
        />
      </div>

      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Item rotulo="Valor">
          <span
            className={`tabular-nums font-semibold ${lancamento.tipo === 'entrada' ? 'text-success' : 'text-error'}`}
          >
            {sinal}
            {formatarMoeda(lancamento.valor)}
          </span>
        </Item>
        <Item rotulo="Tipo">{ROTULOS_POR_TIPO[lancamento.tipo]}</Item>
        <Item rotulo="Data">
          <span className="tabular-nums">{isoParaBR(lancamento.data)}</span>
        </Item>
        <Item rotulo="Categoria">{lancamento.categoria}</Item>
        <Item rotulo="Projeto">{lancamento.projeto}</Item>
        <Item rotulo="Conta">{lancamento.conta}</Item>
        {lancamento.parceiro && <Item rotulo="Parceiro">{lancamento.parceiro}</Item>}
        {lancamento.recorrente && <Item rotulo="Recorrência">{recorrencia(lancamento)}</Item>}
        {lancamento.motivo && (
          <Item rotulo="Motivo do cancelamento" className="sm:col-span-2">
            {lancamento.motivo}
          </Item>
        )}
        {lancamento.observacoes && (
          <Item rotulo="Observações" className="sm:col-span-2">
            <span className="whitespace-pre-line">{lancamento.observacoes}</span>
          </Item>
        )}
      </dl>

      <section aria-labelledby="anexos-titulo">
        <h4 id="anexos-titulo" className="mb-2 font-semibold">
          Anexos
        </h4>
        <FileGallery
          files={lancamento.anexos.map((anexo) => ({
            id: String(anexo.id),
            name: anexo.nome,
            // Anexos gravados antes do armazenamento de arquivos vêm sem link.
            href: anexo.url || undefined,
          }))}
          emptyMessage="Nenhum anexo neste lançamento."
        />
      </section>
    </div>
  )
}

/**
 * Tudo o que a API guarda do lançamento e a galeria dos anexos. Com o lançamento completo,
 * abre com ele e busca de novo só quando passa da validade (veja `lancamentoQueryOptions`);
 * com o resumo, busca `GET /transactions/{id}`.
 */
function DetalheDoLancamento(props: Props) {
  const inicial =
    props.lancamento && props.atualizadoEm !== undefined
      ? { lancamento: props.lancamento, atualizadoEm: props.atualizadoEm }
      : undefined

  return (
    <Modal isOpen={props.lancamento !== null} onClose={props.onClose} title="Detalhes do lançamento">
      {props.lancamento && <Conteudo id={props.lancamento.id} inicial={inicial} />}
    </Modal>
  )
}

export default DetalheDoLancamento
