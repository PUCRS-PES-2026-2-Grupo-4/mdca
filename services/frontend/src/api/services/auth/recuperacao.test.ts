import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { servidor } from '../../../mocks/node.ts'
import { CODIGO_DO_MOCK, resolverDesafio, type DesafioAltcha } from '../../../mocks/recuperacao-de-senha.ts'
import { SENHA_DO_MOCK } from '../../../mocks/usuarios.ts'
import { ApiError } from '../../client/index.ts'
import { gravarSessao, lerSessao } from '../../client/sessao.ts'
import { entrar } from './entrar.ts'
import { redefinirSenha } from './redefinir-senha.ts'
import { esperaDoErro, solicitarRedefinicao, URL_DO_DESAFIO } from './solicitar-redefinicao.ts'
import { verificarCodigo } from './verificar-codigo.ts'

const EMAIL = 'financeiro@mdca.org'

/** Faz o que o widget faz: busca um desafio e resolve. */
async function captcha(): Promise<string> {
  const desafio = (await (await fetch(URL_DO_DESAFIO)).json()) as DesafioAltcha

  return resolverDesafio(desafio)
}

/** Guarda o corpo do que chegou em `caminho` (relativo a /api/auth) e responde `resposta`. */
function responder(caminho: string, resposta: object, status = 200) {
  const corpos: unknown[] = []
  servidor.use(
    http.post(`*/api/auth${caminho}`, async ({ request }) => {
      corpos.push(await request.json())
      return HttpResponse.json(resposta, { status })
    }),
  )

  return corpos
}

async function tokenDe(email = EMAIL): Promise<string> {
  await solicitarRedefinicao({ email, captcha: await captcha() })

  return verificarCodigo({ email, codigo: CODIGO_DO_MOCK })
}

describe('solicitarRedefinicao', () => {
  it('desafio sai da base da API', () => {
    expect(URL_DO_DESAFIO).toBe('http://localhost/api/auth/password-reset/challenge')
  })

  it('manda e-mail e payload do captcha e adapta a resposta', async () => {
    const corpos = responder('/password-reset/request', { message: 'Enviado.', retry_after_seconds: 60 }, 202)

    expect(await solicitarRedefinicao({ email: '  ana@mdca.org ', captcha: 'cGF5bG9hZA==' })).toEqual({
      mensagem: 'Enviado.',
      aguardarSegundos: 60,
    })
    expect(corpos).toEqual([{ email: 'ana@mdca.org', altcha: 'cGF5bG9hZA==' }])
  })

  it('responde igual para e-mail que não existe', async () => {
    const existe = await solicitarRedefinicao({ email: EMAIL, captcha: await captcha() })
    const naoExiste = await solicitarRedefinicao({ email: 'ninguem@mdca.org', captcha: await captcha() })

    expect(naoExiste).toEqual(existe)
    expect(existe.aguardarSegundos).toBe(60)
  })

  it('captcha inválido ou já usado é 400', async () => {
    await expect(solicitarRedefinicao({ email: EMAIL, captcha: 'lixo' })).rejects.toMatchObject({ status: 400 })

    const payload = await captcha()
    await solicitarRedefinicao({ email: EMAIL, captcha: payload })
    await expect(solicitarRedefinicao({ email: 'outro@mdca.org', captcha: payload })).rejects.toMatchObject({
      status: 400,
    })
  })

  it('pedido antes da hora é 429 com o tempo de espera', async () => {
    await solicitarRedefinicao({ email: EMAIL, captcha: await captcha() })

    const falha: unknown = await solicitarRedefinicao({ email: EMAIL, captcha: await captcha() }).catch((e) => e)

    expect(falha).toMatchObject({ status: 429 })
    expect(esperaDoErro(falha)).toBeGreaterThan(55)
    expect(esperaDoErro(falha)).toBeLessThanOrEqual(60)
  })

  it('funciona com uma sessão velha no navegador, sem tentar renová-la', async () => {
    gravarSessao({ accessToken: 'lixo', refreshToken: 'lixo' })

    await expect(solicitarRedefinicao({ email: EMAIL, captcha: await captcha() })).resolves.toBeDefined()
    expect(lerSessao()).toEqual({ accessToken: 'lixo', refreshToken: 'lixo' })
  })
})

describe('esperaDoErro', () => {
  it('lê retry_after_seconds só de um 429', () => {
    expect(esperaDoErro(new ApiError(429, 'Espere.', { error: 'Espere.', retry_after_seconds: 42 }))).toBe(42)
    expect(esperaDoErro(new ApiError(429, 'Espere.', { error: 'Espere.' }))).toBeNull()
    expect(esperaDoErro(new ApiError(400, 'Inválido.', { retry_after_seconds: 42 }))).toBeNull()
    expect(esperaDoErro(new Error('x'))).toBeNull()
  })
})

describe('verificarCodigo', () => {
  it('manda e-mail e código e devolve o token', async () => {
    const corpos = responder('/password-reset/verify', { reset_token: 'tok', expires_in: 600 })

    expect(await verificarCodigo({ email: ' ana@mdca.org', codigo: '654321' })).toBe('tok')
    expect(corpos).toEqual([{ email: 'ana@mdca.org', code: '654321' }])
  })

  it('código errado é 400', async () => {
    await solicitarRedefinicao({ email: EMAIL, captcha: await captcha() })

    await expect(verificarCodigo({ email: EMAIL, codigo: '000000' })).rejects.toMatchObject({
      status: 400,
      message: 'Código inválido ou expirado.',
    })
    await expect(verificarCodigo({ email: EMAIL, codigo: CODIGO_DO_MOCK })).resolves.toBeTruthy()
  })

  it('depois de 5 erros o código deixa de valer', async () => {
    await solicitarRedefinicao({ email: EMAIL, captcha: await captcha() })
    for (let i = 0; i < 5; i++) {
      await verificarCodigo({ email: EMAIL, codigo: '000000' }).catch(() => undefined)
    }

    await expect(verificarCodigo({ email: EMAIL, codigo: CODIGO_DO_MOCK })).rejects.toMatchObject({ status: 400 })
  })
})

describe('redefinirSenha', () => {
  it('manda token e senha', async () => {
    const corpos = responder('/password-reset/confirm', { message: 'Pronto.' })

    expect(await redefinirSenha({ token: 'tok', senha: 'nova-senha' })).toBe('Pronto.')
    expect(corpos).toEqual([{ reset_token: 'tok', password: 'nova-senha' }])
  })

  it('troca a senha: a nova entra, a antiga não', async () => {
    await redefinirSenha({ token: await tokenDe(), senha: 'nova-senha' })

    await expect(entrar({ email: EMAIL, senha: SENHA_DO_MOCK })).rejects.toMatchObject({ status: 401 })
    await expect(entrar({ email: EMAIL, senha: 'nova-senha' })).resolves.toBeUndefined()
  })

  it('senha curta e token já usado são 400', async () => {
    const token = await tokenDe()

    await expect(redefinirSenha({ token, senha: '12345' })).rejects.toMatchObject({ status: 400 })
    await redefinirSenha({ token, senha: '123456' })
    await expect(redefinirSenha({ token, senha: '1234567' })).rejects.toMatchObject({ status: 400 })
  })
})

describe('esperaDoErro: corpos fora do contrato', () => {
  const de = (corpo: unknown) => esperaDoErro(new ApiError(429, 'Espere.', corpo))

  it('ignora corpo que não é objeto, ou valor que não é número positivo', () => {
    expect(de(undefined)).toBeNull()
    expect(de(null)).toBeNull()
    expect(de('<html>Too Many Requests</html>')).toBeNull()
    expect(de([60])).toBeNull()
    expect(de({ retry_after_seconds: null })).toBeNull()
    expect(de({ retry_after_seconds: 'abc' })).toBeNull()
    expect(de({ retry_after_seconds: 0 })).toBeNull()
    expect(de({ retry_after_seconds: -5 })).toBeNull()
    expect(de({ retry_after_seconds: {} })).toBeNull()
  })

  it('aceita número em texto e arredonda fração para cima', () => {
    expect(de({ retry_after_seconds: '42' })).toBe(42)
    expect(de({ retry_after_seconds: 1.2 })).toBe(2)
  })

  it('429 de um proxy, sem JSON nem retry_after_seconds: sem espera, com a mensagem padrão', async () => {
    servidor.use(
      http.post('*/api/auth/password-reset/request', () =>
        new HttpResponse('<html>Too Many Requests</html>', {
          status: 429,
          headers: { 'Content-Type': 'text/html', 'Retry-After': '30' },
        }),
      ),
    )

    const falha: unknown = await solicitarRedefinicao({ email: EMAIL, captcha: 'x' }).catch((e) => e)

    expect(falha).toMatchObject({ status: 429, message: 'Algo deu errado. Tente de novo.' })
    expect(esperaDoErro(falha)).toBeNull()
  })

  it('429 só com o header Retry-After (sem o campo no corpo) também fica sem espera', async () => {
    servidor.use(
      http.post('*/api/auth/password-reset/request', () =>
        HttpResponse.json({ error: 'Aguarde.' }, { status: 429, headers: { 'Retry-After': '30' } }),
      ),
    )

    const falha: unknown = await solicitarRedefinicao({ email: EMAIL, captcha: 'x' }).catch((e) => e)

    expect(falha).toMatchObject({ status: 429, message: 'Aguarde.' })
    expect(esperaDoErro(falha)).toBeNull()
  })
})

describe('fluxo completo contra o mock', () => {
  it('o e-mail vai sem espaços e o código chega ao servidor como foi digitado', async () => {
    await solicitarRedefinicao({ email: `  ${EMAIL.toUpperCase()} `, captcha: await captcha() })

    await expect(verificarCodigo({ email: EMAIL, codigo: CODIGO_DO_MOCK })).resolves.toBeTruthy()
  })

  it('código pedido para um e-mail não vale para outro', async () => {
    await solicitarRedefinicao({ email: EMAIL, captcha: await captcha() })

    await expect(verificarCodigo({ email: 'admin@mdca.org', codigo: CODIGO_DO_MOCK })).rejects.toMatchObject({
      status: 400,
    })
  })

  it('e-mail não cadastrado: 202 igual, mas nenhum código vale', async () => {
    await solicitarRedefinicao({ email: 'ninguem@mdca.org', captcha: await captcha() })

    await expect(verificarCodigo({ email: 'ninguem@mdca.org', codigo: CODIGO_DO_MOCK })).rejects.toMatchObject({
      status: 400,
    })
  })

  it('o código é de uso único', async () => {
    await solicitarRedefinicao({ email: EMAIL, captcha: await captcha() })
    await verificarCodigo({ email: EMAIL, codigo: CODIGO_DO_MOCK })

    await expect(verificarCodigo({ email: EMAIL, codigo: CODIGO_DO_MOCK })).rejects.toMatchObject({ status: 400 })
  })

  it('com uma sessão velha no navegador, o fluxo inteiro passa sem renovar nem derrubar a sessão', async () => {
    const renovacoes: unknown[] = []
    servidor.use(
      http.post('*/api/auth/refresh', () => {
        renovacoes.push(1)
        return HttpResponse.json({ error: 'Token de refresh inválido.' }, { status: 401 })
      }),
    )
    gravarSessao({ accessToken: 'lixo', refreshToken: 'lixo' })

    await redefinirSenha({ token: await tokenDe(), senha: 'nova-senha' })

    expect(renovacoes).toHaveLength(0)
    expect(lerSessao()).toEqual({ accessToken: 'lixo', refreshToken: 'lixo' })
  })

  it('depois de redefinir, a sessão aberta antes não renova mais', async () => {
    await entrar({ email: EMAIL, senha: SENHA_DO_MOCK })
    const antes = lerSessao()

    await redefinirSenha({ token: await tokenDe(), senha: 'nova-senha' })

    const resposta = await fetch('http://localhost/api/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: antes?.refreshToken }),
    })
    expect(resposta.status).toBe(401)
  })
})
