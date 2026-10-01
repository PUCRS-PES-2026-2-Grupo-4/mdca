import { useQueries } from '@tanstack/react-query'
import { useMemo } from 'react'
import { categoriasQueryOptions } from '../../api/services/financeiro/referencias/listar-categorias.ts'
import { contasQueryOptions } from '../../api/services/financeiro/referencias/listar-contas.ts'
import { parceirosQueryOptions } from '../../api/services/financeiro/referencias/listar-parceiros.ts'
import { projetosQueryOptions } from '../../api/services/financeiro/referencias/listar-projetos.ts'
import type { Referencia, Referencias } from '../../api/services/financeiro/referencias/types.ts'

/**
 * As referências do financeiro (categorias, projetos, contas e parceiros), que
 * alimentam os filtros e os selects das telas.
 *
 * Cada lista chega por sua rota, então uma pode falhar sem derrubar as outras:
 * `categorias` e `projetos` ficam disponíveis sozinhas para os filtros, e
 * `referencias` só existe quando as quatro chegaram (é o que o formulário precisa).
 */
export function useReferencias() {
  const [categorias, projetos, contas, parceiros] = useQueries({
    queries: [categoriasQueryOptions(), projetosQueryOptions(), contasQueryOptions(), parceirosQueryOptions()],
  })

  const referencias = useMemo<Referencias | undefined>(
    () =>
      categorias.data && projetos.data && contas.data && parceiros.data
        ? { categorias: categorias.data, projetos: projetos.data, contas: contas.data, parceiros: parceiros.data }
        : undefined,
    [categorias.data, projetos.data, contas.data, parceiros.data],
  )

  const consultas = [categorias, projetos, contas, parceiros]

  return {
    referencias,
    categorias: categorias.data,
    projetos: projetos.data,
    /** O primeiro erro entre as quatro listas, se houver. */
    erro: consultas.find((consulta) => consulta.isError)?.error ?? null,
    tentandoDeNovo: consultas.some((consulta) => consulta.isError && consulta.isFetching),
    tentarDeNovo: () => {
      for (const consulta of consultas) {
        if (consulta.isError) void consulta.refetch()
      }
    },
  }
}

/** Nome de uma referência pelo id; enquanto a lista não chega, mostra o próprio id. */
export function nomeDaReferencia(lista: Referencia[] | undefined, id: number): string {
  return lista?.find((item) => item.id === id)?.nome ?? `#${id}`
}
