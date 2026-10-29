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
