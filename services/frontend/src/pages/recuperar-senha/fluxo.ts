/**
 * Regras da tela de recuperação de senha, sem React: as etapas, a contagem até poder pedir
 * outro código e a validação dos campos. A tela (`index.tsx`) só liga isto aos componentes.
 */
import { ApiError, mensagemDeErro } from '../../api/client/index.ts'

export type Etapa = 'email' | 'codigo' | 'senha'

export const ETAPAS: { etapa: Etapa; rotulo: string }[] = [
  { etapa: 'email', rotulo: 'E-mail' },
  { etapa: 'codigo', rotulo: 'Código' },
  { etapa: 'senha', rotulo: 'Nova senha' },
]

export const DIGITOS_DO_CODIGO = 6
export const TAMANHO_MINIMO_DA_SENHA = 6
/** Limite do bcrypt no auth-service: conta bytes em UTF-8, não caracteres (acento ocupa 2). */
export const BYTES_MAXIMOS_DA_SENHA = 72

/** Até quando (ms desde 1970) o servidor não aceita outro pedido de código para `email`. */
export type Espera = { email: string; ate: number }

export type EstadoDaRecuperacao = {
  etapa: Etapa
  /** E-mail para o qual o último código foi pedido. */
  email: string
  /** Token devolvido pela verificação do código. Só em memória: nunca vai para a URL. */
  token: string | null
  espera: Espera | null
  /** Relógio da tela (ms desde 1970), avançado pelo `tique`. */
  agora: number
}

export const ESTADO_INICIAL: EstadoDaRecuperacao = { etapa: 'email', email: '', token: null, espera: null, agora: 0 }

export type AcaoDaRecuperacao =
  /** O servidor aceitou o pedido (202): vai para o código e conta até poder pedir de novo. */
  | { tipo: 'codigo-enviado'; email: string; aguardarSegundos: number; agora: number }
  /** O servidor recusou por pressa (429): fica onde está, contando. */
  | { tipo: 'aguardar'; email: string; aguardarSegundos: number; agora: number }
  /** Quem já recebeu um código (ex.: recarregou a página) vai direto para digitá-lo. */
  | { tipo: 'ja-tenho-codigo'; email: string }
  | { tipo: 'codigo-verificado'; token: string }
  /** Volta para a etapa do e-mail, esquecendo o token. */
  | { tipo: 'trocar-email' }
  | { tipo: 'tique'; agora: number }

function normalizar(email: string): string {
  return email.trim().toLowerCase()
}

function espera(email: string, segundos: number, agora: number): Espera {
  // Resposta sem `retry_after_seconds` (ou com lixo) não pode virar `NaN` na contagem.
  const validos = Number.isFinite(segundos) && segundos > 0 ? segundos : 0

  return { email: normalizar(email), ate: agora + validos * 1000 }
}

export function recuperacaoReducer(estado: EstadoDaRecuperacao, acao: AcaoDaRecuperacao): EstadoDaRecuperacao {
  switch (acao.tipo) {
    case 'codigo-enviado':
      return {
        etapa: 'codigo',
        email: acao.email.trim(),
        token: null,
        espera: espera(acao.email, acao.aguardarSegundos, acao.agora),
        agora: acao.agora,
      }
    case 'aguardar':
      return { ...estado, espera: espera(acao.email, acao.aguardarSegundos, acao.agora), agora: acao.agora }
    case 'ja-tenho-codigo':
      return { ...estado, etapa: 'codigo', email: acao.email.trim(), token: null }
    case 'codigo-verificado':
      // Verificação que chega depois de o usuário ter saído da etapa do código não vale.
      return estado.etapa === 'codigo' ? { ...estado, etapa: 'senha', token: acao.token } : estado
    case 'trocar-email':
      return { ...estado, etapa: 'email', token: null }
    case 'tique':
      return { ...estado, agora: acao.agora }
  }
}

/** Segundos até poder pedir outro código para `email` (0 se já pode). */
export function segundosDeEspera(estado: EstadoDaRecuperacao, email: string): number {
  const { espera: atual, agora } = estado
  if (!atual || atual.email !== normalizar(email)) return 0

  return Math.max(0, Math.ceil((atual.ate - agora) / 1000))
}

/** Há alguma contagem correndo (a tela precisa do `tique`). */
export function contando(estado: EstadoDaRecuperacao): boolean {
  return estado.espera !== null && estado.espera.ate > estado.agora
}

/** `mm:ss` (minutos sem limite: uma hora é `60:00`). */
export function formatarContagem(segundos: number): string {
  const total = Number.isFinite(segundos) ? Math.max(0, Math.ceil(segundos)) : 0
  const minutos = Math.floor(total / 60)

  return `${String(minutos).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

/** O que dá para digitar no campo do código: só dígitos, no máximo 6. */
export function somenteDigitos(texto: string): string {
  return texto.replace(/\D/g, '').slice(0, DIGITOS_DO_CODIGO)
}

const FORMATO_DE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validarEmail(email: string): string | null {
  if (!email.trim()) return 'Informe o e-mail.'
  if (!FORMATO_DE_EMAIL.test(email.trim())) return 'Informe um e-mail válido.'

  return null
}

export function validarCodigo(codigo: string): string | null {
  if (!codigo) return 'Informe o código.'
  if (!new RegExp(`^\\d{${DIGITOS_DO_CODIGO}}$`).test(codigo)) return `O código tem ${DIGITOS_DO_CODIGO} dígitos.`

  return null
}

export type ErrosDaSenha = { senha?: string; confirmacao?: string }

export function validarNovaSenha(senha: string, confirmacao: string): ErrosDaSenha {
  const erros: ErrosDaSenha = {}

  if (!senha) erros.senha = 'Informe a nova senha.'
  else if (senha.length < TAMANHO_MINIMO_DA_SENHA) {
    erros.senha = `A senha precisa ter pelo menos ${TAMANHO_MINIMO_DA_SENHA} caracteres.`
  } else if (new TextEncoder().encode(senha).length > BYTES_MAXIMOS_DA_SENHA) {
    erros.senha = 'A senha é longa demais: use até 72 caracteres (com acento, menos).'
  }

  if (!confirmacao) erros.confirmacao = 'Repita a nova senha.'
  else if (confirmacao !== senha) erros.confirmacao = 'As senhas não conferem.'

  return erros
}

/** Texto do erro de uma chamada desta tela: a mensagem do servidor, ou uma de conexão. */
export function mensagemDeFalha(falha: unknown): string {
  if (falha instanceof ApiError && (falha.status === 0 || falha.status >= 500)) {
    return 'Não foi possível falar com o servidor. Tente de novo.'
  }

  return mensagemDeErro(falha)
}
