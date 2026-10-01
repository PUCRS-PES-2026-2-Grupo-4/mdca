import { delay, http, HttpResponse } from 'msw'
import { db } from '../db.ts'
import { hoje } from '../relogio.ts'
import { rota } from './rota.ts'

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

  http.get(rota('/accounts'), async () => {
    await delay()

    return HttpResponse.json(db.contas.listar())
  }),

  http.get(rota('/partners'), async () => {
    await delay()

    return HttpResponse.json(db.parceiros.listar())
  }),

  // No backend os projetos vivem no management-service; o financial-service resolve os nomes.
  http.get(rota('/projects'), async () => {
    await delay()

    return HttpResponse.json(db.projetos.listar())
  }),
]
