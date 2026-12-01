import { ApiError, mensagemDeErro } from '../../api/client/index.ts'

/** Erro (401) que o auth-service manda para quem acertou a senha mas está inativo ou banido. */
export const ERRO_USUARIO_INATIVO = 'Usuário inativo ou bloqueado.'

export const MENSAGEM_USUARIO_INATIVO = 'Seu usuário está inativo ou bloqueado. Procure um administrador.'
export const MENSAGEM_CREDENCIAIS_INVALIDAS = 'Credenciais inválidas.'
export const MENSAGEM_SERVIDOR_FORA = 'Não foi possível falar com o servidor.'

/**
 * Compara sem caixa, espaços nas pontas nem ponto final: os outros serviços usam a mesma frase
 * em minúsculas e sem ponto ("usuário inativo ou bloqueado"), e um alinhamento futuro do texto
 * não deve quebrar a tela em silêncio.
 */
function normalizar(texto: string): string {
  return texto.trim().toLowerCase().replace(/\.+$/, '').trim()
}

function ehUsuarioInativo(mensagem: string): boolean {
  return normalizar(mensagem) === normalizar(ERRO_USUARIO_INATIVO)
}

/** Texto do formulário de login para uma falha ao entrar. */
export function mensagemDeFalhaNoLogin(falha: unknown): string {
  if (falha instanceof ApiError) {
    // Só chega com a senha certa: o auth-service confere o status depois da senha.
    if (falha.status === 401 && ehUsuarioInativo(falha.message)) return MENSAGEM_USUARIO_INATIVO
    // O auth-service responde 400 quando o e-mail não tem formato válido: para quem digita, dá no mesmo.
    if (falha.status === 400 || falha.status === 401) return MENSAGEM_CREDENCIAIS_INVALIDAS
    // 5xx no login é o auth-service (ou o proxy até ele) fora do ar.
    if (falha.status >= 500) return MENSAGEM_SERVIDOR_FORA
  }
  return mensagemDeErro(falha)
}
