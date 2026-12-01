import { describe, expect, it } from 'vitest'
import { sairSeLogado } from '../exigir-sessao.ts'
import { loginRoute, type LoginSearch } from './route.tsx'

describe('rota do login', () => {
  const validar = (search: Record<string, unknown>) =>
    (loginRoute.options.validateSearch as (search: Record<string, unknown>) => LoginSearch)(search)

  it('aceita o aviso de senha redefinida', () => {
    expect(validar({ senha: 'redefinida' })).toEqual({
      redirect: undefined,
      sessao: undefined,
      senha: 'redefinida',
    })
  })

  it('ignora qualquer outro valor em senha (o aviso não aparece por engano)', () => {
    for (const senha of ['Redefinida', 'outra', 1, true, ['redefinida'], null]) {
      expect(validar({ senha }).senha, String(senha)).toBeUndefined()
    }
  })

  it('o aviso convive com o redirect e com a sessão expirada', () => {
    expect(validar({ senha: 'redefinida', sessao: 'expirada', redirect: '/gestao' })).toEqual({
      redirect: '/gestao',
      sessao: 'expirada',
      senha: 'redefinida',
    })
  })

  it('quem já está logado sai do login pela mesma guarda da recuperação de senha', () => {
    expect(loginRoute.options.beforeLoad).toBe(sairSeLogado)
  })
})
