import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { mensagemDeErro } from '../../api/client/index.ts'
import { hojeQueryOptions } from '../../api/services/financeiro/referencias/obter-hoje.ts'
import ErrorState from '../../components/feedback/error-state/index.tsx'
import { PageHeader } from '../../components/layout/page-header/index.tsx'

type ComHojeProps = {
  /** Título da tela, mostrado enquanto a data não chega. */
  titulo: string
  /** A tela em si, que recebe a data de hoje (ISO) vinda do backend. */
  children: (hoje: string) => ReactNode
}

/**
 * Telas que abrem "no mês de hoje" precisam saber que dia é hoje antes da primeira
 * busca, e essa data vem do backend. Enquanto ela não chega, mostra a casca da tela.
 */
export function ComHoje({ titulo, children }: ComHojeProps) {
  const { data: hoje, isError, error, isFetching, refetch } = useQuery(hojeQueryOptions())

  if (hoje) return children(hoje)

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-10">
      <PageHeader title={titulo} />
      {isError ? (
        <ErrorState
          title="Não foi possível carregar a data de hoje"
          message={mensagemDeErro(error)}
          retrying={isFetching}
          onRetry={() => void refetch()}
        />
      ) : (
        <div className="space-y-4" aria-busy="true">
          <div className="skeleton h-12 w-64" />
          <div className="skeleton h-40 w-full" />
        </div>
      )}
    </div>
  )
}
