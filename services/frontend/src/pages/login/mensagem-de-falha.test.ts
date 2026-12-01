import { describe, expect, it } from 'vitest'
import { ApiError } from '../../api/client/index.ts'
import { entrar } from '../../api/services/auth/entrar.ts'
import { SENHA_DO_MOCK } from '../../mocks/usuarios.ts'
import {
  ERRO_USUARIO_INATIVO,
  MENSAGEM_CREDENCIAIS_INVALIDAS,
  MENSAGEM_SERVIDOR_FORA,
  MENSAGEM_USUARIO_INATIVO,
  mensagemDeFalhaNoLogin,
} from './mensagem-de-falha.ts'

/** A falha que `entrar()` lança contra o mock do auth-service. */
async function falhaAoEntrar(email: string, senha: string): Promise<unknown> {
  try {
    await entrar({ email, senha })
  } catch (falha) {
    return falha
  }
  throw new Error(`esperava falha ao entrar como ${email}`)
}

describe('mensagemDeFalhaNoLogin', () => {
  it('401 de usuário inativo ou bloqueado mostra uma mensagem própria', () => {
    expect(mensagemDeFalhaNoLogin(new ApiError(401, ERRO_USUARIO_INATIVO))).toBe(MENSAGEM_USUARIO_INATIVO)
  })

  it('reconhece a frase também na grafia dos outros serviços (minúscula, sem ponto)', () => {
    for (const texto of ['Usuário inativo ou bloqueado.', 'usuário inativo ou bloqueado', '  USUÁRIO INATIVO OU BLOQUEADO. ']) {
      expect(mensagemDeFalhaNoLogin(new ApiError(401, texto))).toBe(MENSAGEM_USUARIO_INATIVO)
    }
    expect(mensagemDeFalhaNoLogin(new ApiError(401, 'Usuário inativo'))).toBe(MENSAGEM_CREDENCIAIS_INVALIDAS)
  })

  it('os demais 400 e 401 continuam "Credenciais inválidas."', () => {
    for (const falha of [
      new ApiError(401, 'Credenciais inválidas.'),
      new ApiError(401, 'Algo deu errado. Tente de novo.'),
      new ApiError(400, 'Email e senha são obrigatórios.'),
      // A frase do inativo só vale com 401.
      new ApiError(400, ERRO_USUARIO_INATIVO),
    ]) {
      expect(mensagemDeFalhaNoLogin(falha)).toBe(MENSAGEM_CREDENCIAIS_INVALIDAS)
    }
  })

  it('5xx é o servidor fora do ar; o resto usa a mensagem do erro', () => {
    expect(mensagemDeFalhaNoLogin(new ApiError(502, 'Bad Gateway'))).toBe(MENSAGEM_SERVIDOR_FORA)
    expect(mensagemDeFalhaNoLogin(new ApiError(0, 'Não foi possível falar com o servidor.'))).toBe(
      'Não foi possível falar com o servidor.',
    )
    expect(mensagemDeFalhaNoLogin(new Error('qualquer'))).toBe('Algo deu errado. Tente de novo.')
  })

  it('com o mock: inativo e banido veem a mensagem própria só com a senha certa', async () => {
    for (const email of ['inativo@mdca.org', 'banido@mdca.org']) {
      expect(mensagemDeFalhaNoLogin(await falhaAoEntrar(email, SENHA_DO_MOCK))).toBe(MENSAGEM_USUARIO_INATIVO)
      expect(mensagemDeFalhaNoLogin(await falhaAoEntrar(email, 'errada'))).toBe(MENSAGEM_CREDENCIAIS_INVALIDAS)
    }
    expect(mensagemDeFalhaNoLogin(await falhaAoEntrar('financeiro@mdca.org', 'errada'))).toBe(
      MENSAGEM_CREDENCIAIS_INVALIDAS,
    )
  })
})
