import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { servidor } from '../../../mocks/node.ts'
import { SENHA_DO_MOCK } from '../../../mocks/usuarios.ts'
import { entrar } from './entrar.ts'
import {
  configuracaoSmtpQueryOptions,
  enviarEmailDeTeste,
  obterConfiguracaoSmtp,
  paraConfiguracaoSmtp,
  salvarConfiguracaoSmtp,
} from './smtp.ts'
import type { SmtpSecurityDto } from './contrato.ts'
import type { EntradaDeConfiguracaoSmtp } from './types.ts'

const ENTRADA: EntradaDeConfiguracaoSmtp = {
  host: ' smtp.mdca.org ',
  porta: 587,
  seguranca: 'starttls',
  usuario: 'avisos',
  senha: 'segredo',
  remetenteEmail: 'avisos@mdca.org',
  remetenteNome: 'MDCA',
}

const entrarComoAdmin = () => entrar({ email: 'admin@mdca.org', senha: SENHA_DO_MOCK })

describe('configuração de SMTP', () => {
  it('adapta o GET para o domínio', () => {
    expect(
      paraConfiguracaoSmtp({
        configured: true,
        host: 'smtp.mdca.org',
        port: 465,
        security: 'none',
        username: 'avisos',
        from_email: 'avisos@mdca.org',
        from_name: 'MDCA',
        password_set: true,
        updated_at: '2026-11-20T10:00:00Z',
      }),
    ).toEqual({
      configurado: true,
      host: 'smtp.mdca.org',
      porta: 465,
      seguranca: 'nenhuma',
      usuario: 'avisos',
      remetenteEmail: 'avisos@mdca.org',
      remetenteNome: 'MDCA',
      senhaSalva: true,
      atualizadoEm: '2026-11-20T10:00:00Z',
    })
  })

  it('fica nas chaves do auth', () => {
    expect(configuracaoSmtpQueryOptions().queryKey).toEqual(['auth', 'configuracoes', 'smtp'])
  })

  it('sem configuração, vem como não configurado', async () => {
    await entrarComoAdmin()

    expect(await obterConfiguracaoSmtp()).toMatchObject({ configurado: false, senhaSalva: false, atualizadoEm: null })
  })

  it('PUT manda o contrato em snake_case, com a senha em branco quando é para manter', async () => {
    const corpos: unknown[] = []
    servidor.use(
      http.put('*/api/auth/settings/smtp', async ({ request }) => {
        corpos.push(await request.json())
        return HttpResponse.json({
          configured: true,
          host: 'smtp.mdca.org',
          port: 587,
          security: 'tls',
          username: 'avisos',
          from_email: 'avisos@mdca.org',
          from_name: 'MDCA',
          password_set: true,
          updated_at: '2026-11-20T10:00:00Z',
        })
      }),
    )

    const salva = await salvarConfiguracaoSmtp({ ...ENTRADA, seguranca: 'nenhuma', senha: '' })

    expect(corpos).toEqual([
      {
        host: 'smtp.mdca.org',
        port: 587,
        security: 'none',
        username: 'avisos',
        password: '',
        from_email: 'avisos@mdca.org',
        from_name: 'MDCA',
      },
    ])
    expect(salva).toMatchObject({ configurado: true, seguranca: 'tls', senhaSalva: true })
  })

  it('salvar com senha em branco mantém a senha guardada', async () => {
    await entrarComoAdmin()

    expect(await salvarConfiguracaoSmtp(ENTRADA)).toMatchObject({ configurado: true, host: 'smtp.mdca.org', senhaSalva: true })
    expect(await salvarConfiguracaoSmtp({ ...ENTRADA, senha: '' })).toMatchObject({ senhaSalva: true })
  })

  it('e-mail de teste: 400 sem configuração, mensagem depois de salvar, 502 com o servidor SMTP fora', async () => {
    await entrarComoAdmin()

    await expect(enviarEmailDeTeste()).rejects.toMatchObject({ status: 400 })

    await salvarConfiguracaoSmtp(ENTRADA)
    expect(await enviarEmailDeTeste()).toBe('E-mail de teste enviado para admin@mdca.org.')

    await salvarConfiguracaoSmtp({ ...ENTRADA, host: 'smtp.mdca.invalid' })
    await expect(enviarEmailDeTeste()).rejects.toMatchObject({ status: 502 })
  })

  it('só admin: 403 para os outros papéis, 401 sem sessão', async () => {
    await expect(obterConfiguracaoSmtp()).rejects.toMatchObject({ status: 401 })

    await entrar({ email: 'projetos@mdca.org', senha: SENHA_DO_MOCK })

    await expect(obterConfiguracaoSmtp()).rejects.toMatchObject({ status: 403 })
    await expect(salvarConfiguracaoSmtp(ENTRADA)).rejects.toMatchObject({ status: 403 })
    await expect(enviarEmailDeTeste()).rejects.toMatchObject({ status: 403 })
  })
})

describe('configuração de SMTP: respostas do servidor nas bordas', () => {
  const NAO_CONFIGURADO = {
    configured: false,
    host: '',
    port: 0,
    security: 'starttls',
    username: '',
    from_email: '',
    from_name: '',
    password_set: false,
    updated_at: null,
  } as const

  it('sem configuração, o auth-service manda porta 0: o domínio guarda 0 e o formulário usa a de costume', async () => {
    await entrarComoAdmin()

    const configuracao = await obterConfiguracaoSmtp()

    expect(configuracao).toEqual({
      configurado: false,
      host: '',
      porta: 0,
      seguranca: 'starttls',
      usuario: '',
      remetenteEmail: '',
      remetenteNome: '',
      senhaSalva: false,
      atualizadoEm: null,
    })
    expect(paraConfiguracaoSmtp(NAO_CONFIGURADO)).toEqual(configuracao)
  })

  it('segurança desconhecida vira starttls, em vez de quebrar o select', () => {
    expect(
      paraConfiguracaoSmtp({ ...NAO_CONFIGURADO, security: 'ssl' as unknown as SmtpSecurityDto }).seguranca,
    ).toBe('starttls')
  })

  it('a senha nunca vem na resposta, nem depois de salvar', async () => {
    await entrarComoAdmin()
    const corpos: unknown[] = []
    servidor.events.on('response:mocked', async ({ response }) => {
      corpos.push(await response.clone().json())
    })

    await salvarConfiguracaoSmtp(ENTRADA)
    await obterConfiguracaoSmtp()
    servidor.events.removeAllListeners()

    expect(corpos).toHaveLength(2)
    for (const corpo of corpos) expect(corpo).not.toHaveProperty('password')
  })

  it('erro de validação do servidor chega como ApiError 400 com a mensagem dele', async () => {
    await entrarComoAdmin()

    await expect(salvarConfiguracaoSmtp({ ...ENTRADA, host: 'smtp mdca.org' })).rejects.toMatchObject({
      status: 400,
      message: 'Servidor SMTP (host) inválido.',
    })
  })

  it('cada modo de segurança vai com o nome do contrato', async () => {
    const corpos: { security: string }[] = []
    servidor.use(
      http.put('*/api/auth/settings/smtp', async ({ request }) => {
        corpos.push((await request.json()) as { security: string })
        return HttpResponse.json({ ...NAO_CONFIGURADO, configured: true })
      }),
    )

    for (const seguranca of ['starttls', 'tls', 'nenhuma'] as const) await salvarConfiguracaoSmtp({ ...ENTRADA, seguranca })

    expect(corpos.map((corpo) => corpo.security)).toEqual(['starttls', 'tls', 'none'])
  })
})
