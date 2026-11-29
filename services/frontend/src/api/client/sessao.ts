/**
 * Sessão de quem está logado: os dois tokens que o auth-service devolve no login.
 * Fica no `localStorage` para sobreviver a um recarregar da página. Só o cliente HTTP
 * e os services de `api/services/auth` gravam aqui.
 */
export type Sessao = {
  /** Vai no `Authorization: Bearer` de toda requisição. Vence em minutos. */
  accessToken: string
  /** Troca um access token vencido por um novo. Vence em horas. */
  refreshToken: string
}

const CHAVE = 'mdca:sessao'

/** Usada quando não há `localStorage` (testes em Node, navegação privada bloqueada). */
let emMemoria: Sessao | null = null

const ouvintes = new Set<() => void>()

function armazenamento(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

function ehSessao(valor: unknown): valor is Sessao {
  return (
    typeof valor === 'object' &&
    valor !== null &&
    'accessToken' in valor &&
    typeof valor.accessToken === 'string' &&
    'refreshToken' in valor &&
    typeof valor.refreshToken === 'string'
  )
}

export function lerSessao(): Sessao | null {
  const local = armazenamento()
  if (!local) return emMemoria

  try {
    const valor: unknown = JSON.parse(local.getItem(CHAVE) ?? 'null')

    return ehSessao(valor) ? valor : null
  } catch {
    return null
  }
}

export function temSessao(): boolean {
  return lerSessao() !== null
}

export function gravarSessao(sessao: Sessao): void {
  emMemoria = sessao
  try {
    armazenamento()?.setItem(CHAVE, JSON.stringify(sessao))
  } catch {
    // Sem espaço ou sem permissão: a sessão vale só até recarregar a página.
  }
}

export function limparSessao(): void {
  emMemoria = null
  try {
    armazenamento()?.removeItem(CHAVE)
  } catch {
    // Nada a apagar.
  }
}

/**
 * Avisa quando a sessão cai sozinha (o refresh token não vale mais, ou nem o access token
 * recém-renovado é aceito), para o app levar o usuário ao login. Devolve a função que cancela
 * o aviso.
 */
export function aoEncerrarSessao(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte)

  return () => {
    ouvintes.delete(ouvinte)
  }
}

/** Apaga a sessão e avisa quem estiver ouvindo. Sair pelo botão usa `sair()`, de `api/services/auth`. */
export function encerrarSessao(): void {
  limparSessao()
  for (const ouvinte of ouvintes) ouvinte()
}
