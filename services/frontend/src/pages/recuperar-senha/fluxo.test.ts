import { describe, expect, it } from 'vitest'
import { ApiError } from '../../api/client/index.ts'
import {
  contando,
  ESTADO_INICIAL,
  formatarContagem,
  mensagemDeFalha,
  recuperacaoReducer,
  segundosDeEspera,
  somenteDigitos,
  validarCodigo,
  validarEmail,
  validarNovaSenha,
  type AcaoDaRecuperacao,
  type EstadoDaRecuperacao,
} from './fluxo.ts'

const T0 = 1_000_000

function aplicar(...acoes: AcaoDaRecuperacao[]): EstadoDaRecuperacao {
  return acoes.reduce(recuperacaoReducer, ESTADO_INICIAL)
}

const enviado: AcaoDaRecuperacao = {
  tipo: 'codigo-enviado',
  email: ' Ana@MDCA.org ',
  aguardarSegundos: 60,
  agora: T0,
}

describe('recuperacaoReducer', () => {
  it('começa no e-mail, sem token nem espera', () => {
    expect(ESTADO_INICIAL).toMatchObject({ etapa: 'email', token: null, espera: null })
  })

  it('código enviado vai para a etapa do código e conta a espera', () => {
    const estado = aplicar(enviado)

    expect(estado).toMatchObject({ etapa: 'codigo', email: 'Ana@MDCA.org', token: null })
    expect(segundosDeEspera(estado, 'ana@mdca.org')).toBe(60)
    expect(contando(estado)).toBe(true)
  })

  it('o tique avança a contagem até zerar', () => {
    const estado = aplicar(enviado, { tipo: 'tique', agora: T0 + 59_500 })
    expect(segundosDeEspera(estado, 'ana@mdca.org')).toBe(1)

    const fim = recuperacaoReducer(estado, { tipo: 'tique', agora: T0 + 61_000 })
    expect(segundosDeEspera(fim, 'ana@mdca.org')).toBe(0)
    expect(contando(fim)).toBe(false)
  })

  it('429 fica na mesma etapa, contando só para aquele e-mail', () => {
    const estado = aplicar({ tipo: 'aguardar', email: 'ana@mdca.org', aguardarSegundos: 300, agora: T0 })

    expect(estado.etapa).toBe('email')
    expect(segundosDeEspera(estado, 'ANA@mdca.org ')).toBe(300)
    expect(segundosDeEspera(estado, 'bia@mdca.org')).toBe(0)
  })

  it('quem já tem um código vai direto para digitá-lo, mantendo a espera', () => {
    const estado = aplicar(
      { tipo: 'aguardar', email: 'ana@mdca.org', aguardarSegundos: 300, agora: T0 },
      { tipo: 'ja-tenho-codigo', email: ' ana@mdca.org ' },
    )

    expect(estado).toMatchObject({ etapa: 'codigo', email: 'ana@mdca.org', token: null })
    expect(segundosDeEspera(estado, estado.email)).toBe(300)
  })

  it('código verificado guarda o token e vai para a senha', () => {
    expect(aplicar(enviado, { tipo: 'codigo-verificado', token: 'tok' })).toMatchObject({
      etapa: 'senha',
      token: 'tok',
    })
  })

  it('verificação fora da etapa do código não muda nada', () => {
    expect(aplicar({ tipo: 'codigo-verificado', token: 'tok' })).toEqual(ESTADO_INICIAL)
  })

  it('trocar de e-mail volta ao começo, esquece o token e mantém a espera', () => {
    const estado = aplicar(enviado, { tipo: 'codigo-verificado', token: 'tok' }, { tipo: 'trocar-email' })

    expect(estado).toMatchObject({ etapa: 'email', token: null, email: 'Ana@MDCA.org' })
    expect(segundosDeEspera(estado, 'ana@mdca.org')).toBe(60)
  })
})

describe('formatarContagem', () => {
  it('formata em mm:ss', () => {
    expect(formatarContagem(0)).toBe('00:00')
    expect(formatarContagem(5)).toBe('00:05')
    expect(formatarContagem(60)).toBe('01:00')
    expect(formatarContagem(299)).toBe('04:59')
    expect(formatarContagem(3600)).toBe('60:00')
  })

  it('arredonda para cima e não fica negativo', () => {
    expect(formatarContagem(0.2)).toBe('00:01')
    expect(formatarContagem(-3)).toBe('00:00')
  })
})

describe('validação', () => {
  it('e-mail', () => {
    expect(validarEmail('')).toBe('Informe o e-mail.')
    expect(validarEmail('ana')).toBe('Informe um e-mail válido.')
    expect(validarEmail(' ana@mdca.org ')).toBeNull()
  })

  it('código: só dígitos, seis', () => {
    expect(somenteDigitos('12a-34 5678')).toBe('123456')
    expect(validarCodigo('')).toBe('Informe o código.')
    expect(validarCodigo('12345')).toBe('O código tem 6 dígitos.')
    expect(validarCodigo('123456')).toBeNull()
  })

  it('nova senha: mínimo de 6 e confirmação igual', () => {
    expect(validarNovaSenha('', '')).toEqual({ senha: 'Informe a nova senha.', confirmacao: 'Repita a nova senha.' })
    expect(validarNovaSenha('12345', '12345')).toEqual({ senha: 'A senha precisa ter pelo menos 6 caracteres.' })
    expect(validarNovaSenha('123456', '123457')).toEqual({ confirmacao: 'As senhas não conferem.' })
    expect(validarNovaSenha('123456', '123456')).toEqual({})
  })
})

describe('mensagemDeFalha', () => {
  it('mostra a mensagem do servidor, ou uma de conexão para rede e 5xx', () => {
    expect(mensagemDeFalha(new ApiError(400, 'Código inválido ou expirado.'))).toBe('Código inválido ou expirado.')
    expect(mensagemDeFalha(new ApiError(0, 'x'))).toBe('Não foi possível falar com o servidor. Tente de novo.')
    expect(mensagemDeFalha(new ApiError(502, 'x'))).toBe('Não foi possível falar com o servidor. Tente de novo.')
  })
})

describe('entradas fora do contrato', () => {
  it('202 sem retry_after_seconds (ou com lixo) não vira NaN: libera na hora', () => {
    for (const aguardarSegundos of [Number.NaN, undefined as unknown as number, -30, 0]) {
      const estado = aplicar({ ...enviado, aguardarSegundos })

      expect(estado.etapa).toBe('codigo')
      expect(segundosDeEspera(estado, 'ana@mdca.org')).toBe(0)
      expect(contando(estado)).toBe(false)
    }
  })

  it('contagem com valor inválido mostra 00:00', () => {
    expect(formatarContagem(Number.NaN)).toBe('00:00')
    expect(formatarContagem(Number.POSITIVE_INFINITY)).toBe('00:00')
  })

  it('senha acima de 72 bytes (limite do bcrypt no auth-service) é recusada antes de ir ao servidor', () => {
    const longa = 'a'.repeat(73)
    const acentuada = 'ç'.repeat(37) // 37 caracteres, 74 bytes

    expect(validarNovaSenha('a'.repeat(72), 'a'.repeat(72))).toEqual({})
    expect(validarNovaSenha(longa, longa).senha).toMatch(/longa demais/)
    expect(validarNovaSenha(acentuada, acentuada).senha).toMatch(/longa demais/)
    expect(validarNovaSenha('ç'.repeat(36), 'ç'.repeat(36))).toEqual({})
  })
})
