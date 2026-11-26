import { describe, expect, it } from 'vitest'
import type { ConfiguracaoSmtp } from '../../../api/services/auth/types.ts'
import {
  formularioAlterado,
  paraEntrada,
  paraFormulario,
  trocarSeguranca,
  validarFormulario,
  type FormularioSmtp,
} from './formulario.ts'

const CONFIGURACAO: ConfiguracaoSmtp = {
  configurado: true,
  host: 'smtp.mdca.org',
  porta: 587,
  seguranca: 'starttls',
  usuario: 'avisos',
  remetenteEmail: 'avisos@mdca.org',
  remetenteNome: 'MDCA',
  senhaSalva: true,
  atualizadoEm: '2026-11-20T10:00:00Z',
}

const FORMULARIO: FormularioSmtp = paraFormulario(CONFIGURACAO)

describe('formulário de SMTP', () => {
  it('parte da configuração salva, com a senha em branco', () => {
    expect(FORMULARIO).toEqual({
      host: 'smtp.mdca.org',
      porta: '587',
      seguranca: 'starttls',
      usuario: 'avisos',
      senha: '',
      remetenteEmail: 'avisos@mdca.org',
      remetenteNome: 'MDCA',
    })
  })

  it('sem porta salva, usa a de costume do modo', () => {
    expect(paraFormulario({ ...CONFIGURACAO, porta: 0, seguranca: 'tls' }).porta).toBe('465')
  })

  it('trocar a segurança leva a porta de costume, mas não mexe numa porta escolhida', () => {
    expect(trocarSeguranca(FORMULARIO, 'tls')).toMatchObject({ seguranca: 'tls', porta: '465' })
    expect(trocarSeguranca({ ...FORMULARIO, porta: '2525' }, 'tls')).toMatchObject({ seguranca: 'tls', porta: '2525' })
  })

  it('valida host, porta e remetente', () => {
    expect(validarFormulario(FORMULARIO)).toEqual({})
    expect(
      validarFormulario({ ...FORMULARIO, host: ' ', porta: '70000', remetenteEmail: 'avisos' }),
    ).toEqual({
      host: 'Informe o servidor SMTP.',
      porta: 'Informe uma porta entre 1 e 65535.',
      remetenteEmail: 'Informe um e-mail válido.',
    })
    expect(validarFormulario({ ...FORMULARIO, porta: '58.5', remetenteEmail: '' })).toEqual({
      porta: 'Informe uma porta entre 1 e 65535.',
      remetenteEmail: 'Informe o e-mail do remetente.',
    })
  })

  it('vira a entrada do service, com a porta numérica e a senha como veio', () => {
    expect(paraEntrada({ ...FORMULARIO, host: ' smtp.mdca.org ', porta: '465', senha: ' s3nha ' })).toEqual({
      host: 'smtp.mdca.org',
      porta: 465,
      seguranca: 'starttls',
      usuario: 'avisos',
      senha: ' s3nha ',
      remetenteEmail: 'avisos@mdca.org',
      remetenteNome: 'MDCA',
    })
  })

  it('sabe quando há alteração não salva', () => {
    expect(formularioAlterado(FORMULARIO, FORMULARIO)).toBe(false)
    expect(formularioAlterado({ ...FORMULARIO, senha: 'nova' }, FORMULARIO)).toBe(true)
    expect(formularioAlterado({ ...FORMULARIO, porta: '465' }, FORMULARIO)).toBe(true)
  })
})

describe('formulário de SMTP: bordas', () => {
  const NAO_CONFIGURADO: ConfiguracaoSmtp = {
    configurado: false,
    host: '',
    porta: 0,
    seguranca: 'starttls',
    usuario: '',
    remetenteEmail: '',
    remetenteNome: '',
    senhaSalva: false,
    atualizadoEm: null,
  }

  it('sem configuração (porta 0 do servidor), parte da porta de costume e não aparece como alterado', () => {
    const formulario = paraFormulario(NAO_CONFIGURADO)

    expect(formulario.porta).toBe('587')
    expect(formularioAlterado(formulario, paraFormulario(NAO_CONFIGURADO))).toBe(false)
  })

  it('a senha salva nunca volta para o campo', () => {
    expect(paraFormulario({ ...CONFIGURACAO, senhaSalva: true }).senha).toBe('')
  })

  it('porta de cada modo de segurança', () => {
    expect(trocarSeguranca(FORMULARIO, 'nenhuma').porta).toBe('25')
    expect(trocarSeguranca({ ...FORMULARIO, seguranca: 'nenhuma', porta: '25' }, 'starttls').porta).toBe('587')
    expect(trocarSeguranca({ ...FORMULARIO, seguranca: 'tls', porta: '465' }, 'starttls').porta).toBe('587')
  })

  it('porta vazia ou só espaços ganha a de costume; com espaços em volta ainda é a de costume', () => {
    expect(trocarSeguranca({ ...FORMULARIO, porta: '' }, 'tls').porta).toBe('465')
    expect(trocarSeguranca({ ...FORMULARIO, porta: '  ' }, 'tls').porta).toBe('465')
    expect(trocarSeguranca({ ...FORMULARIO, porta: ' 587 ' }, 'tls').porta).toBe('465')
  })

  it('trocar a segurança não mexe nos outros campos', () => {
    const antes = { ...FORMULARIO, senha: 'x' }

    expect(trocarSeguranca(antes, 'tls')).toEqual({ ...antes, seguranca: 'tls', porta: '465' })
  })

  it('porta: limites e textos que não são inteiro', () => {
    const erroDaPorta = (porta: string) => validarFormulario({ ...FORMULARIO, porta }).porta

    for (const valida of ['1', '25', '65535', ' 587 ']) expect(erroDaPorta(valida), valida).toBeUndefined()
    for (const invalida of ['', ' ', '0', '-1', '65536', 'abc', '58.5', 'NaN', 'Infinity']) {
      expect(erroDaPorta(invalida), invalida).toBe('Informe uma porta entre 1 e 65535.')
    }
  })

  it('usuário, senha e nome do remetente são opcionais', () => {
    expect(validarFormulario({ ...FORMULARIO, usuario: '', senha: '', remetenteNome: '' })).toEqual({})
  })

  it('senha em branco vai vazia (mantém a guardada); senha digitada vai inteira, sem trim', () => {
    expect(paraEntrada({ ...FORMULARIO, senha: '' }).senha).toBe('')
    expect(paraEntrada({ ...FORMULARIO, senha: '  ' }).senha).toBe('  ')
  })

  it('porta com espaços vira número', () => {
    expect(paraEntrada({ ...FORMULARIO, porta: ' 2525 ' }).porta).toBe(2525)
  })

  it('alteração: qualquer campo conta, inclusive só espaços; voltar ao valor salvo limpa', () => {
    for (const campo of Object.keys(FORMULARIO) as (keyof FormularioSmtp)[]) {
      if (campo === 'seguranca') continue
      expect(formularioAlterado({ ...FORMULARIO, [campo]: `${FORMULARIO[campo]} ` }, FORMULARIO), campo).toBe(true)
    }
    expect(formularioAlterado({ ...FORMULARIO, seguranca: 'tls' }, FORMULARIO)).toBe(true)
    expect(formularioAlterado(trocarSeguranca(trocarSeguranca(FORMULARIO, 'tls'), 'starttls'), FORMULARIO)).toBe(false)
  })
})
