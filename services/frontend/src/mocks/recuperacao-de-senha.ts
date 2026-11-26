/**
 * Estado do mock da recuperação de senha e da configuração de SMTP (`handlers/auth.ts`).
 *
 * O captcha é um ALTCHA de verdade, no protocolo clássico: `challenge = sha256(salt + número)`
 * e `signature = HMAC-SHA256(chave, challenge)`. O `maxnumber` é baixo para o widget resolver
 * na hora. O e-mail não sai de lugar nenhum: o código é sempre `CODIGO_DO_MOCK`.
 */
import type { SmtpSettingsDto } from '../api/services/auth/contrato.ts'

/** Código de recuperação de todo pedido no mock. No navegador, também aparece no console. */
export const CODIGO_DO_MOCK = '123456'

/** Até onde o widget procura o número do desafio. */
export const MAXIMO_DO_DESAFIO = 1000

/** Espera entre pedidos de código para o mesmo e-mail, como no auth-service: cresce a cada pedido. */
export const ESPERAS_EM_SEGUNDOS = [60, 300, 900, 1800, 3600]

/** Erros de código até ele deixar de valer. */
export const TENTATIVAS_POR_CODIGO = 5

const CHAVE_DO_HMAC = 'mdca-mock-altcha'
export const VALIDADE_DO_DESAFIO_EM_SEGUNDOS = 5 * 60
export const VALIDADE_DO_CODIGO_EM_MS = 10 * 60 * 1000
export const VALIDADE_DO_TOKEN_EM_SEGUNDOS = 10 * 60

export type DesafioAltcha = {
  algorithm: 'SHA-256'
  challenge: string
  maxnumber: number
  salt: string
  signature: string
}

type Pedidos = { quantidade: number; liberaEm: number }
type Codigo = { erros: number; venceEm: number }
type TokenDeRedefinicao = { email: string; venceEm: number }
export type SmtpDoMock = Omit<SmtpSettingsDto, 'password_set'> & { password: string }

const pedidos = new Map<string, Pedidos>()
const codigos = new Map<string, Codigo>()
const tokens = new Map<string, TokenDeRedefinicao>()
const desafiosUsados = new Set<string>()
let smtp: SmtpDoMock | null = null

export function reiniciarRecuperacao(): void {
  pedidos.clear()
  codigos.clear()
  tokens.clear()
  desafiosUsados.clear()
  smtp = null
}

// --- ALTCHA ---------------------------------------------------------------

function paraHex(bytes: ArrayBuffer | Uint8Array): string {
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function sha256(texto: string): Promise<string> {
  return paraHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto)))
}

async function hmac(texto: string): Promise<string> {
  const chave = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(CHAVE_DO_HMAC),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )

  return paraHex(await crypto.subtle.sign('HMAC', chave, new TextEncoder().encode(texto)))
}

function agoraEmSegundos(): number {
  return Math.floor(Date.now() / 1000)
}

/** Desafio novo, com o vencimento no `salt` (`?expires=`), como o ALTCHA faz. */
export async function criarDesafio(): Promise<DesafioAltcha> {
  const salt = `${paraHex(crypto.getRandomValues(new Uint8Array(12)))}?expires=${agoraEmSegundos() + VALIDADE_DO_DESAFIO_EM_SEGUNDOS}`
  const numero = Math.floor(Math.random() * (MAXIMO_DO_DESAFIO + 1))
  const challenge = await sha256(`${salt}${numero}`)

  return { algorithm: 'SHA-256', challenge, maxnumber: MAXIMO_DO_DESAFIO, salt, signature: await hmac(challenge) }
}

/** Confere o payload do widget (base64 de `{ algorithm, challenge, number, salt, signature }`). Cada um vale uma vez. */
export async function conferirCaptcha(payload: string): Promise<boolean> {
  let dados: Record<string, unknown>
  try {
    const lido: unknown = JSON.parse(atob(payload))
    if (typeof lido !== 'object' || lido === null) return false
    dados = lido as Record<string, unknown>
  } catch {
    return false
  }

  const { algorithm, challenge, number, salt, signature } = dados
  if (algorithm !== 'SHA-256' || typeof challenge !== 'string' || typeof salt !== 'string') return false
  if (typeof number !== 'number' || typeof signature !== 'string') return false
  if (desafiosUsados.has(challenge)) return false

  const expira = Number(new URLSearchParams(salt.split('?')[1] ?? '').get('expires'))
  if (expira && expira < agoraEmSegundos()) return false
  if ((await sha256(`${salt}${number}`)) !== challenge) return false
  if ((await hmac(challenge)) !== signature) return false

  desafiosUsados.add(challenge)
  return true
}

/** Faz o papel do widget: acha o número e monta o payload. Usado pelos testes. */
export async function resolverDesafio(desafio: DesafioAltcha): Promise<string> {
  for (let numero = 0; numero <= desafio.maxnumber; numero++) {
    if ((await sha256(`${desafio.salt}${numero}`)) !== desafio.challenge) continue

    const { algorithm, challenge, salt, signature } = desafio
    return btoa(JSON.stringify({ algorithm, challenge, number: numero, salt, signature, took: 0 }))
  }

  throw new Error('Desafio sem solução.')
}

// --- Pedidos, códigos e tokens --------------------------------------------

/**
 * Registra um pedido de código para o e-mail. Devolve quanto esperar até o próximo, ou
 * `{ bloqueado }` com os segundos que faltam se ainda não pode pedir.
 */
export function registrarPedido(email: string): { aguardar: number } | { bloqueado: number } {
  const agora = Date.now()
  const anterior = pedidos.get(email)
  if (anterior && anterior.liberaEm > agora) return { bloqueado: Math.ceil((anterior.liberaEm - agora) / 1000) }

  const quantidade = (anterior?.quantidade ?? 0) + 1
  const aguardar = ESPERAS_EM_SEGUNDOS[Math.min(quantidade, ESPERAS_EM_SEGUNDOS.length) - 1]
  pedidos.set(email, { quantidade, liberaEm: agora + aguardar * 1000 })

  // Como no auth-service, um pedido aceito apaga o código e o token de redefinição anteriores.
  codigos.delete(email)
  for (const [token, dados] of tokens) if (dados.email === email) tokens.delete(token)

  return { aguardar }
}

/** Código novo para o e-mail: o anterior deixa de valer. */
export function emitirCodigo(email: string): void {
  codigos.set(email, { erros: 0, venceEm: Date.now() + VALIDADE_DO_CODIGO_EM_MS })
}

/** Confere o código. Certo: devolve um token de redefinição e o código deixa de valer. */
export function conferirCodigo(email: string, codigo: string): string | null {
  const atual = codigos.get(email)
  if (!atual || atual.venceEm <= Date.now()) {
    codigos.delete(email)
    return null
  }

  if (codigo.trim() !== CODIGO_DO_MOCK) {
    atual.erros += 1
    if (atual.erros >= TENTATIVAS_POR_CODIGO) codigos.delete(email)
    return null
  }

  codigos.delete(email)
  const token = paraHex(crypto.getRandomValues(new Uint8Array(24)))
  tokens.set(token, { email, venceEm: Date.now() + VALIDADE_DO_TOKEN_EM_SEGUNDOS * 1000 })

  return token
}

/** E-mail dono do token, se ainda valer. O token se gasta no primeiro uso. */
export function consumirToken(token: string): string | null {
  const atual = tokens.get(token)
  tokens.delete(token)

  return atual && atual.venceEm > Date.now() ? atual.email : null
}

// --- SMTP -----------------------------------------------------------------

export function lerSmtp(): SmtpDoMock | null {
  return smtp
}

export function gravarSmtp(novo: SmtpDoMock): void {
  smtp = novo
}
