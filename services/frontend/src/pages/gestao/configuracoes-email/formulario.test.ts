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
