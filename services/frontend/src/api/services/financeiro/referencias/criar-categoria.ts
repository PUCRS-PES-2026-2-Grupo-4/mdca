import { api } from '../../../client/index.ts'
import type { CategoryDto, CategoryInputDto } from '../contrato.ts'
import { paraCategoria } from './adaptar-referencia.ts'
import type { Categoria, TipoDeCategoria } from './types.ts'

export type NovaCategoria = { nome: string; tipo: TipoDeCategoria }

/** POST /categories — o nome é único entre todas as categorias (`409` se já existe). */
export async function criarCategoria(dados: NovaCategoria): Promise<Categoria> {
  const corpo: CategoryInputDto = { name: dados.nome.trim(), kind: dados.tipo }

  return paraCategoria(await api.post<CategoryDto>('/financeiro/categories', corpo))
}
