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

/**
 * Por que a sessão desta aba acabou: `expirada` quando o servidor não aceita mais os tokens; `saiu`
 * quando o usuário saiu em outra aba; `trocada` quando outra aba entrou de novo (talvez com outro
 * usuário) e a sessão nova tomou o lugar desta.
 */
export type MotivoDoEncerramento = 'expirada' | 'saiu' | 'trocada'

const CHAVE = 'mdca:sessao'

/**
 * O que `encerrarSessao` deixa na chave no lugar dos tokens. Assim as outras abas distinguem a
 * sessão que expirou (a chave vira esta marca) de quem saiu (a chave é apagada).
 */
const MARCA_DE_EXPIRADA = JSON.stringify({ expirada: true })

/** Usada quando não há `localStorage` (testes em Node, navegação privada bloqueada). */
let emMemoria: Sessao | null = null

const ouvintes = new Set<(motivo: MotivoDoEncerramento) => void>()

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

/** A sessão guardada no texto da chave, ou `null` se não houver uma (vazio, marca ou lixo). */
function paraSessao(texto: string | null): Sessao | null {
  try {
    const valor: unknown = JSON.parse(texto ?? 'null')

    return ehSessao(valor) ? valor : null
  } catch {
    return null
  }
}

export function lerSessao(): Sessao | null {
  const local = armazenamento()
  if (!local) return emMemoria

  try {
    return paraSessao(local.getItem(CHAVE))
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
 * A chave da sessão mudou em outra aba (o navegador só manda o evento `storage` para as outras
 * abas, nunca para a que mudou). A renovação do access token não avisa: ela mantém o refresh token
 * (`{ ...sessao, accessToken }`), e as próximas requisições já usam o token novo. Refresh token
 * diferente quer dizer login de novo, talvez com outro usuário: avisa `trocada`.
 */
function aoMudarEmOutraAba(evento: StorageEvent): void {
  if (evento.storageArea !== armazenamento()) return

  // `key: null`: a outra aba apagou tudo (`localStorage.clear()`, "Clear storage" do DevTools). O
  // evento não diz o que havia antes; sem sessão agora, conta como quem saiu.
  if (evento.key === null) {
    if (!lerSessao()) avisar('saiu')
    return
  }

  if (evento.key !== CHAVE) return

  const antes = paraSessao(evento.oldValue)
  const depois = paraSessao(evento.newValue)
  if (!antes) return

  if (!depois) avisar(evento.newValue === MARCA_DE_EXPIRADA ? 'expirada' : 'saiu')
  else if (depois.refreshToken !== antes.refreshToken) avisar('trocada')
}

/**
 * Avisa quando a sessão desta aba acaba sem o usuário sair nela: o refresh token não vale mais, nem
 * o access token recém-renovado é aceito, ou a sessão acabou em outra aba (expirou, o usuário saiu
 * ou entrou de novo). O app leva o usuário ao login ou, na troca, recarrega os dados do usuário
 * novo. Devolve a função que cancela o aviso.
 */
export function aoEncerrarSessao(ouvinte: (motivo: MotivoDoEncerramento) => void): () => void {
  if (ouvintes.size === 0) globalThis.addEventListener?.('storage', aoMudarEmOutraAba)
  ouvintes.add(ouvinte)

  return () => {
    ouvintes.delete(ouvinte)
    if (ouvintes.size === 0) globalThis.removeEventListener?.('storage', aoMudarEmOutraAba)
  }
}

function avisar(motivo: MotivoDoEncerramento): void {
  for (const ouvinte of ouvintes) ouvinte(motivo)
}

/**
 * Apaga a sessão (deixando a marca de expirada) e avisa quem estiver ouvindo. Sair pelo botão usa
 * `sair()`, de `api/services/auth`.
 */
export function encerrarSessao(): void {
  emMemoria = null
  try {
    armazenamento()?.setItem(CHAVE, MARCA_DE_EXPIRADA)
  } catch {
    limparSessao()
  }
  avisar('expirada')
}
