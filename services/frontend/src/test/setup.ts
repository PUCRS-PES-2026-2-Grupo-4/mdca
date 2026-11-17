import { afterAll, afterEach, beforeAll } from 'vitest'
import { reiniciarDb } from '../mocks/db.ts'
import { limparFalhas } from '../mocks/falhas.ts'
import { servidor } from '../mocks/node.ts'
import { limparSessao } from '../api/client/sessao.ts'
import { reiniciarRelogio } from '../mocks/relogio.ts'
import { reiniciarSessoes } from '../mocks/usuarios.ts'

beforeAll(() => servidor.listen({ onUnhandledFrame: 'error' }))

afterEach(() => {
  servidor.resetHandlers()
  reiniciarDb()
  limparFalhas()
  reiniciarRelogio()
  reiniciarSessoes()
  limparSessao()
})

afterAll(() => servidor.close())
