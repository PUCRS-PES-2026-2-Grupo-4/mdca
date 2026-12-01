import { delay, http, HttpResponse } from 'msw'
import { db } from '../db.ts'
import { hoje } from '../relogio.ts'
import { EntradaInvalida, validarCategoryInput } from '../validacao.ts'
import { erro, rota } from './rota.ts'

/**
 * Rotas de referência (contrato, seção 1.5): alimentam os filtros e os selects.
 * Devolvem arrays simples, na ordem em que as telas mostram.
 */
export const referencias = [
  // A data de hoje do backend: as telas não confiam no relógio do navegador.
  http.get(rota('/today'), async () => {
    await delay()

    return HttpResponse.json({ today: hoje() })
  }),

  http.get(rota('/categories'), async () => {
    await delay()

    return HttpResponse.json(db.categorias.listar())
  }),

  // Contrato 2.3: o formulário de lançamento cadastra categoria na hora. Nome repetido é `409`.
  http.post(rota('/categories'), async ({ request }) => {
    await delay()

    try {
      const dados = validarCategoryInput(await request.json().catch(() => null))
      if (db.categorias.listar().some((categoria) => categoria.name === dados.name)) {
        return erro(409, 'já existe uma categoria com esse nome')
      }

      return HttpResponse.json(db.categorias.inserir(dados), { status: 201 })
    } catch (falha) {
      if (falha instanceof EntradaInvalida) return erro(falha.status, falha.message)
      throw falha
    }
  }),

  http.get(rota('/accounts'), async () => {
    await delay()

    // Lookup (1.5): `{ id, name, projectId }`. Os dados completos ficam em `/projects/{projectId}/accounts`.
    return HttpResponse.json(db.contas.listar().map(({ id, name, projectId }) => ({ id, name, projectId })))
  }),

  http.get(rota('/partners'), async () => {
    await delay()

    // O lookup do contrato (1.5) é só `{ id, name }`; os dados da tela de Parceiros
    // vêm de `GET /pages/parceiros`.
    return HttpResponse.json(
      db.parceiros.listar().map(({ id, name }) => ({ id, name })),
    )
  }),

  // No backend os projetos vivem no management-service; o financial-service resolve os nomes.
  http.get(rota('/projects'), async () => {
    await delay()

    return HttpResponse.json(db.projetos.listar())
  }),
]
