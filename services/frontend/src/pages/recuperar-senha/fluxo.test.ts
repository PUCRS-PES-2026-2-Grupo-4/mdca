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

describe('recuperacaoReducer: reenvio e corridas', () => {
  const naEtapaDoCodigo = aplicar(enviado)

  it('reenvio aceito fica no código e recomeça a contagem com a espera nova', () => {
    const estado = recuperacaoReducer(naEtapaDoCodigo, {
      tipo: 'codigo-enviado',
      email: 'ana@mdca.org',
      aguardarSegundos: 300,
      agora: T0 + 61_000,
    })

    expect(estado).toMatchObject({ etapa: 'codigo', token: null, agora: T0 + 61_000 })
    expect(segundosDeEspera(estado, 'ana@mdca.org')).toBe(300)
  })

  it('429 no reenvio fica no código, sem token, contando o que o servidor mandou', () => {
    const estado = recuperacaoReducer(naEtapaDoCodigo, {
      tipo: 'aguardar',
      email: 'Ana@MDCA.org',
      aguardarSegundos: 240,
      agora: T0 + 10_000,
    })

    expect(estado).toMatchObject({ etapa: 'codigo', email: 'Ana@MDCA.org', token: null })
    expect(segundosDeEspera(estado, estado.email)).toBe(240)
  })

  it('reenvio que chega depois da verificação volta ao código: o pedido novo apagou o token no servidor', () => {
    const naSenha = recuperacaoReducer(naEtapaDoCodigo, { tipo: 'codigo-verificado', token: 'tok' })
    const estado = recuperacaoReducer(naSenha, {
      tipo: 'codigo-enviado',
      email: 'ana@mdca.org',
      aguardarSegundos: 300,
      agora: T0 + 61_000,
    })

    expect(estado).toMatchObject({ etapa: 'codigo', token: null })
  })

  it('429 na etapa da senha não tira o usuário dela nem apaga o token', () => {
    const naSenha = recuperacaoReducer(naEtapaDoCodigo, { tipo: 'codigo-verificado', token: 'tok' })
    const estado = recuperacaoReducer(naSenha, {
      tipo: 'aguardar',
      email: 'ana@mdca.org',
      aguardarSegundos: 30,
      agora: T0,
    })

    expect(estado).toMatchObject({ etapa: 'senha', token: 'tok' })
  })

  it('verificação depois de trocar de e-mail é ignorada', () => {
    const trocou = recuperacaoReducer(naEtapaDoCodigo, { tipo: 'trocar-email' })

    expect(recuperacaoReducer(trocou, { tipo: 'codigo-verificado', token: 'tok' })).toBe(trocou)
  })

  it('a segunda verificação na etapa da senha não troca o token', () => {
    const naSenha = recuperacaoReducer(naEtapaDoCodigo, { tipo: 'codigo-verificado', token: 'tok' })

    expect(recuperacaoReducer(naSenha, { tipo: 'codigo-verificado', token: 'outro' })).toBe(naSenha)
  })

  it('a contagem só guarda um e-mail: a espera de outro substitui a anterior', () => {
    const estado = recuperacaoReducer(naEtapaDoCodigo, {
      tipo: 'aguardar',
      email: 'bia@mdca.org',
      aguardarSegundos: 900,
      agora: T0,
    })

    expect(segundosDeEspera(estado, 'bia@mdca.org')).toBe(900)
    expect(segundosDeEspera(estado, 'ana@mdca.org')).toBe(0)
  })

  it('o tique só mexe no relógio', () => {
    const naSenha = recuperacaoReducer(naEtapaDoCodigo, { tipo: 'codigo-verificado', token: 'tok' })
    const estado = recuperacaoReducer(naSenha, { tipo: 'tique', agora: T0 + 5_000 })

    expect(estado).toEqual({ ...naSenha, agora: T0 + 5_000 })
  })

  it('não muda o estado recebido', () => {
    const antes = structuredClone(naEtapaDoCodigo)
    const acoes: AcaoDaRecuperacao[] = [
      { tipo: 'codigo-enviado', email: 'x@y.z', aguardarSegundos: 1, agora: 1 },
      { tipo: 'aguardar', email: 'x@y.z', aguardarSegundos: 1, agora: 1 },
      { tipo: 'ja-tenho-codigo', email: 'x@y.z' },
      { tipo: 'codigo-verificado', token: 't' },
      { tipo: 'trocar-email' },
      { tipo: 'tique', agora: 1 },
    ]

    for (const acao of acoes) recuperacaoReducer(naEtapaDoCodigo, acao)

    expect(naEtapaDoCodigo).toEqual(antes)
  })
})

describe('contagem: bordas', () => {
  it('espera zero não liga o relógio e libera na hora', () => {
    const estado = aplicar({ ...enviado, aguardarSegundos: 0 })

    expect(contando(estado)).toBe(false)
    expect(segundosDeEspera(estado, 'ana@mdca.org')).toBe(0)
  })

  it('no instante exato do fim, já libera', () => {
    const estado = aplicar(enviado, { tipo: 'tique', agora: T0 + 60_000 })

    expect(segundosDeEspera(estado, 'ana@mdca.org')).toBe(0)
    expect(contando(estado)).toBe(false)
  })

  it('fração de segundo arredonda para cima', () => {
    const estado = aplicar({ ...enviado, aguardarSegundos: 0.4 })

    expect(segundosDeEspera(estado, 'ana@mdca.org')).toBe(1)
  })

  it('relógio que volta (ajuste de hora) não deixa a contagem negativa nem a zera', () => {
    const estado = aplicar(enviado, { tipo: 'tique', agora: T0 - 5_000 })

    expect(segundosDeEspera(estado, 'ana@mdca.org')).toBe(65)
  })

  it('a maior espera do servidor (1 h) e acima dela', () => {
    const umaHora = aplicar({ ...enviado, aguardarSegundos: 3600 })

    expect(formatarContagem(segundosDeEspera(umaHora, 'ana@mdca.org'))).toBe('60:00')
    expect(formatarContagem(3599)).toBe('59:59')
    expect(formatarContagem(3601)).toBe('60:01')
    expect(formatarContagem(7200)).toBe('120:00')
  })

  it('e-mail vazio nunca casa com uma espera', () => {
    expect(segundosDeEspera(aplicar(enviado), '')).toBe(0)
    expect(segundosDeEspera(ESTADO_INICIAL, '')).toBe(0)
  })
})

describe('validação: bordas', () => {
  it('código colado com separadores, espaços ou dígitos a mais', () => {
    expect(somenteDigitos('123 456')).toBe('123456')
    expect(somenteDigitos('123-456')).toBe('123456')
    expect(somenteDigitos(' 123456\n')).toBe('123456')
    expect(somenteDigitos('Seu código: 042137.')).toBe('042137')
    expect(somenteDigitos('1234567890')).toBe('123456')
    expect(somenteDigitos('abc')).toBe('')
    // Só dígitos ASCII: o servidor compara o texto, não o valor.
    expect(somenteDigitos('１２３４５６')).toBe('')
  })

  it('código: o que não é exatamente 6 dígitos ASCII não passa', () => {
    expect(validarCodigo('000000')).toBeNull()
    expect(validarCodigo('042137')).toBeNull()
    for (const invalido of ['123 456', ' 123456', '12345a', '1234567', '１２３４５６', '12.345']) {
      expect(validarCodigo(invalido), invalido).toBe('O código tem 6 dígitos.')
    }
  })

  it('o que somenteDigitos devolve com 6 dígitos sempre passa na validação', () => {
    for (const colado of ['123 456', '12-34-56', 'código 654321!', '9876543210']) {
      expect(validarCodigo(somenteDigitos(colado)), colado).toBeNull()
    }
  })

  it('e-mail', () => {
    expect(validarEmail('   ')).toBe('Informe o e-mail.')
    for (const invalido of ['ana@mdca', 'ana mdca@x.org', 'ana@@mdca.org', '@mdca.org', 'ana@.org']) {
      expect(validarEmail(invalido), invalido).toBe('Informe um e-mail válido.')
    }
    expect(validarEmail('ana.souza+teste@mdca.org.br')).toBeNull()
  })

  it('nova senha: limite exato, espaços e confirmação', () => {
    expect(validarNovaSenha('123456', '123456')).toEqual({})
    // O servidor conta só o tamanho: seis espaços são uma senha válida para ele.
    expect(validarNovaSenha('      ', '      ')).toEqual({})
    expect(validarNovaSenha('123456', '123456 ')).toEqual({ confirmacao: 'As senhas não conferem.' })
    expect(validarNovaSenha('123456', '')).toEqual({ confirmacao: 'Repita a nova senha.' })
    expect(validarNovaSenha('', '123456')).toEqual({
      senha: 'Informe a nova senha.',
      confirmacao: 'As senhas não conferem.',
    })
    expect(validarNovaSenha('12345', '1234')).toEqual({
      senha: 'A senha precisa ter pelo menos 6 caracteres.',
      confirmacao: 'As senhas não conferem.',
    })
  })
})

describe('mensagemDeFalha: bordas', () => {
  it('429 mostra a mensagem do servidor; erro que não é da API, a padrão', () => {
    expect(mensagemDeFalha(new ApiError(429, 'Aguarde antes de solicitar um novo código.'))).toBe(
      'Aguarde antes de solicitar um novo código.',
    )
    expect(mensagemDeFalha(new ApiError(500, 'x'))).toBe('Não foi possível falar com o servidor. Tente de novo.')
    expect(mensagemDeFalha(new TypeError('x'))).toBe('Algo deu errado. Tente de novo.')
  })
})
