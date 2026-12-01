export type Papel = 'financeiro' | 'gestao' | 'admin'

/** Os dois módulos da plataforma: cada um é uma área de rotas (`/financeiro`, `/gestao`). */
export type Modulo = 'financeiro' | 'gestao'

export type StatusDoUsuario = 'ativo' | 'inativo' | 'banido'

export type Usuario = {
  id: number
  nome: string
  email: string
  papeis: Papel[]
  status: StatusDoUsuario
}

export type Credenciais = {
  email: string
  senha: string
}

export type PedidoDeCodigo = {
  email: string
  /** Payload do captcha resolvido. Vale para um pedido só. */
  captcha: string
}

export type CodigoSolicitado = {
  mensagem: string
  /** Quanto esperar até poder pedir outro código. */
  aguardarSegundos: number
}

export type NovaSenha = {
  /** Token que a verificação do código devolveu. Nunca vai para a URL. */
  token: string
  senha: string
}

export type SegurancaSmtp = 'starttls' | 'tls' | 'nenhuma'

/** Servidor de e-mail que o auth-service usa para mandar o código de recuperação. */
export type ConfiguracaoSmtp = {
  /** `false` enquanto ninguém salvou a configuração: os outros campos vêm vazios. */
  configurado: boolean
  host: string
  porta: number
  seguranca: SegurancaSmtp
  usuario: string
  remetenteEmail: string
  remetenteNome: string
  /** Há uma senha guardada. A senha mesmo nunca sai do servidor. */
  senhaSalva: boolean
  atualizadoEm: string | null
}

export type EntradaDeConfiguracaoSmtp = {
  host: string
  porta: number
  seguranca: SegurancaSmtp
  usuario: string
  /** Vazio mantém a senha guardada. */
  senha: string
  remetenteEmail: string
  remetenteNome: string
}
