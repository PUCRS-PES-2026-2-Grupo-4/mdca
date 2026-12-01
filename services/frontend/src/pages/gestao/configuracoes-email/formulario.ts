/** Regras do formulário de SMTP, sem React (a tela é `index.tsx`). */
import type {
  ConfiguracaoSmtp,
  EntradaDeConfiguracaoSmtp,
  SegurancaSmtp,
} from '../../../api/services/auth/types.ts'

export type FormularioSmtp = {
  host: string
  /** Texto do campo: vira número só ao salvar. */
  porta: string
  seguranca: SegurancaSmtp
  usuario: string
  /** Vazio mantém a senha guardada. */
  senha: string
  remetenteEmail: string
  remetenteNome: string
}

export type ErrosDoFormulario = Partial<Record<keyof FormularioSmtp, string>>

export const OPCOES_DE_SEGURANCA: { value: SegurancaSmtp; label: string }[] = [
  { value: 'starttls', label: 'STARTTLS' },
  { value: 'tls', label: 'TLS' },
  { value: 'nenhuma', label: 'Nenhuma' },
]

/** Porta de costume de cada modo de segurança. */
export const PORTA_PADRAO: Record<SegurancaSmtp, number> = {
  starttls: 587,
  tls: 465,
  nenhuma: 25,
}

const FORMATO_DE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function paraFormulario(configuracao: ConfiguracaoSmtp): FormularioSmtp {
  return {
    host: configuracao.host,
    porta: String(configuracao.porta || PORTA_PADRAO[configuracao.seguranca]),
    seguranca: configuracao.seguranca,
    usuario: configuracao.usuario,
    senha: '',
    remetenteEmail: configuracao.remetenteEmail,
    remetenteNome: configuracao.remetenteNome,
  }
}

/** Troca o modo de segurança; se a porta era a de costume do modo anterior, leva a do novo. */
export function trocarSeguranca(formulario: FormularioSmtp, seguranca: SegurancaSmtp): FormularioSmtp {
  const portaDeCostume = Object.values(PORTA_PADRAO).map(String).includes(formulario.porta.trim())

  return {
    ...formulario,
    seguranca,
    porta: portaDeCostume || !formulario.porta.trim() ? String(PORTA_PADRAO[seguranca]) : formulario.porta,
  }
}

export function validarFormulario(formulario: FormularioSmtp): ErrosDoFormulario {
  const erros: ErrosDoFormulario = {}
  const porta = Number(formulario.porta)

  if (!formulario.host.trim()) erros.host = 'Informe o servidor SMTP.'
  if (!formulario.porta.trim() || !Number.isInteger(porta) || porta < 1 || porta > 65535) {
    erros.porta = 'Informe uma porta entre 1 e 65535.'
  }
  if (!formulario.remetenteEmail.trim()) erros.remetenteEmail = 'Informe o e-mail do remetente.'
  else if (!FORMATO_DE_EMAIL.test(formulario.remetenteEmail.trim())) {
    erros.remetenteEmail = 'Informe um e-mail válido.'
  }

  return erros
}

export function paraEntrada(formulario: FormularioSmtp): EntradaDeConfiguracaoSmtp {
  return {
    host: formulario.host.trim(),
    porta: Number(formulario.porta),
    seguranca: formulario.seguranca,
    usuario: formulario.usuario.trim(),
    senha: formulario.senha,
    remetenteEmail: formulario.remetenteEmail.trim(),
    remetenteNome: formulario.remetenteNome.trim(),
  }
}

/** Há algo no formulário que ainda não foi salvo (senha digitada conta). */
export function formularioAlterado(formulario: FormularioSmtp, salvo: FormularioSmtp): boolean {
  return (Object.keys(formulario) as (keyof FormularioSmtp)[]).some((campo) => formulario[campo] !== salvo[campo])
}
