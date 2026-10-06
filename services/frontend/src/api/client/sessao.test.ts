import { describe, expect, it, vi } from 'vitest'
import { aoEncerrarSessao, encerrarSessao, gravarSessao, lerSessao, limparSessao, temSessao } from './sessao.ts'

const SESSAO = { accessToken: 'a', refreshToken: 'r' }

describe('sessão', () => {
  it('começa fechada', () => {
    expect(lerSessao()).toBeNull()
    expect(temSessao()).toBe(false)
  })

  it('guarda e apaga os tokens', () => {
    gravarSessao(SESSAO)
    expect(lerSessao()).toEqual(SESSAO)
    expect(temSessao()).toBe(true)

    limparSessao()
    expect(lerSessao()).toBeNull()
  })

  it('encerrar apaga a sessão e avisa quem está ouvindo', () => {
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    gravarSessao(SESSAO)

    encerrarSessao()

    expect(lerSessao()).toBeNull()
    expect(ouvinte).toHaveBeenCalledTimes(1)

    cancelar()
    encerrarSessao()
    expect(ouvinte).toHaveBeenCalledTimes(1)
  })

  it('limpar pelo botão de sair não dispara o aviso', () => {
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    gravarSessao(SESSAO)

    limparSessao()

    expect(ouvinte).not.toHaveBeenCalled()
    cancelar()
  })
})
