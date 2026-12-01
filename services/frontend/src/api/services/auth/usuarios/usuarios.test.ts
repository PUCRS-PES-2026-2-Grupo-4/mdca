import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { gravarSessao, lerSessao } from '../../../client/sessao.ts'
import { servidor } from '../../../../mocks/node.ts'
import { SENHA_DO_MOCK } from '../../../../mocks/usuarios.ts'
import { entrar } from '../entrar.ts'
import { obterUsuario } from '../obter-usuario.ts'
import { alterarSenha } from './alterar-senha.ts'
import { alterarStatus } from './alterar-status.ts'
import { criarUsuario } from './criar-usuario.ts'
import { lerUsuarios, usuariosQueryOptions } from './listar-usuarios.ts'

const ADMIN = { email: 'admin@mdca.org', senha: SENHA_DO_MOCK }
const GESTAO = { email: 'projetos@mdca.org', senha: SENHA_DO_MOCK }

describe('lerUsuarios', () => {
  it('admin lê todos os usuários, com papéis e status em português', async () => {
    await entrar(ADMIN)

    const usuarios = await lerUsuarios()

    expect(usuarios.map((usuario) => usuario.nome)).toEqual(['admin', 'financeiro', 'projetos', 'inativo', 'banido'])
    expect(usuarios[2]).toEqual({
      id: 3,
      nome: 'projetos',
      email: 'projetos@mdca.org',
      papeis: ['gestao'],
      status: 'ativo',
    })
  })

  it('percorre as páginas até o total', async () => {
    await entrar(ADMIN)
    const offsets: string[] = []
    servidor.use(
      http.get('*/api/auth/users', ({ request }) => {
        const offset = Number(new URL(request.url).searchParams.get('offset'))
        offsets.push(String(offset))
        const usuario = (id: number) => ({
          id,
          username: `u${id}`,
          email: `u${id}@mdca.org`,
          roles: ['finance'],
          status: 'active',
          created_at: '2026-08-01T12:00:00Z',
          updated_at: '2026-08-01T12:00:00Z',
        })
        const users = offset === 0 ? [usuario(1), usuario(2)] : [usuario(3)]

        return HttpResponse.json({ users, total: 3, limit: 2, offset })
      }),
    )

    expect((await lerUsuarios()).map((usuario) => usuario.id)).toEqual([1, 2, 3])
    expect(offsets).toEqual(['0', '2'])
  })

  it('quem não é admin recebe 403', async () => {
    await entrar(GESTAO)

    await expect(lerUsuarios()).rejects.toMatchObject({ status: 403 })
  })

  it('fica nas chaves do auth, fora das da gestão', () => {
    expect(usuariosQueryOptions().queryKey).toEqual(['auth', 'usuarios'])
  })
})

describe('criarUsuario', () => {
  it('cadastra com o papel escolhido e mantém a sessão de quem cadastrou', async () => {
    await entrar(ADMIN)
    const sessaoAntes = lerSessao()

    const novo = await criarUsuario({ nome: ' maria ', email: 'maria@mdca.org', senha: 'segredo1', papel: 'gestao' })

    expect(novo).toMatchObject({ nome: 'maria', email: 'maria@mdca.org', papeis: ['gestao'], status: 'ativo' })
    expect(lerSessao()).toEqual(sessaoAntes)
    expect((await lerUsuarios()).map((usuario) => usuario.nome)).toContain('maria')
  })

  it('só administrador cadastra: sem sessão é 401, outro papel é 403', async () => {
    const novo = { nome: 'intruso', email: 'intruso@mdca.org', senha: 'segredo1', papel: 'admin' } as const

    await expect(criarUsuario(novo)).rejects.toMatchObject({ status: 401 })

    await entrar(GESTAO)
    await expect(criarUsuario(novo)).rejects.toMatchObject({ status: 403 })

    await entrar(ADMIN)
    expect((await lerUsuarios()).map((usuario) => usuario.nome)).not.toContain('intruso')
  })

  it('senha acima de 72 bytes é 400, como no auth-service', async () => {
    await entrar(ADMIN)

    await expect(
      criarUsuario({ nome: 'longa', email: 'longa@mdca.org', senha: 'é'.repeat(37), papel: 'financeiro' }),
    ).rejects.toMatchObject({ status: 400, message: 'Senha deve ter no máximo 72 bytes.' })
  })

  it('e-mail repetido é 409', async () => {
    await entrar(ADMIN)

    await expect(
      criarUsuario({ nome: 'outro', email: 'admin@mdca.org', senha: 'segredo1', papel: 'financeiro' }),
    ).rejects.toMatchObject({ status: 409 })
  })
})

describe('alterarSenha', () => {
  it('admin troca a senha de outro usuário: a nova entra, a antiga não', async () => {
    await entrar(ADMIN)

    await alterarSenha(3, 'novasenha')

    await expect(entrar({ ...GESTAO, senha: SENHA_DO_MOCK })).rejects.toMatchObject({ status: 401 })
    await expect(entrar({ ...GESTAO, senha: 'novasenha' })).resolves.toBeUndefined()
  })

  it('trocar a senha de outro usuário encerra a sessão dele na próxima renovação', async () => {
    await entrar(GESTAO)
    const sessaoDoGestor = lerSessao()!

    await entrar(ADMIN)
    await alterarSenha(3, 'novasenha')

    gravarSessao({ ...sessaoDoGestor, accessToken: 'vencido' })
    await expect(obterUsuario()).rejects.toMatchObject({ status: 401 })
    expect(lerSessao()).toBeNull()
  })

  it('admin troca a própria senha sem perder a sessão', async () => {
    await entrar(ADMIN)
    const sessaoDoAdmin = lerSessao()!

    await alterarSenha(1, 'novasenha')

    gravarSessao({ ...sessaoDoAdmin, accessToken: 'vencido' })
    await expect(obterUsuario()).resolves.toMatchObject({ id: 1 })
  })

  it('admin troca a própria senha', async () => {
    await entrar(ADMIN)

    await alterarSenha(1, 'novasenha')

    await expect(entrar({ ...ADMIN, senha: 'novasenha' })).resolves.toBeUndefined()
  })

  it('manda só a senha nova e repassa a validação do servidor', async () => {
    await entrar(ADMIN)

    await expect(alterarSenha(3, '123')).rejects.toMatchObject({
      status: 400,
      message: 'Senha deve ter pelo menos 6 caracteres.',
    })
  })

  it('senha acima de 72 bytes é 400, como no auth-service', async () => {
    await entrar(ADMIN)

    await expect(alterarSenha(3, 'a'.repeat(73))).rejects.toMatchObject({
      status: 400,
      message: 'Senha deve ter no máximo 72 bytes.',
    })
  })

  it('quem não é admin recebe 403, mesmo para a própria senha', async () => {
    await entrar(GESTAO)

    await expect(alterarSenha(3, 'novasenha')).rejects.toMatchObject({ status: 403 })
  })
})

describe('alterarStatus', () => {
  it('desativa e reativa', async () => {
    await entrar(ADMIN)

    expect(await alterarStatus(3, 'inativo')).toMatchObject({ id: 3, status: 'inativo' })
    expect(await alterarStatus(3, 'ativo')).toMatchObject({ id: 3, status: 'ativo' })
  })

  it('usuário desativado não entra e a sessão aberta dele para de valer', async () => {
    await entrar(GESTAO)
    await expect(obterUsuario()).resolves.toMatchObject({ id: 3 })
    const sessaoDoGestor = lerSessao()

    await entrar(ADMIN)
    await alterarStatus(3, 'inativo')

    await expect(entrar(GESTAO)).rejects.toMatchObject({ status: 401, message: 'Usuário inativo ou bloqueado.' })

    // A sessão que já estava aberta: /me ainda responde, com o status (como no auth-service)...
    gravarSessao(sessaoDoGestor!)
    await expect(obterUsuario()).resolves.toMatchObject({ id: 3, status: 'inativo' })

    // ...mas a renovação é recusada, então ela é encerrada quando o access token vence.
    gravarSessao({ ...sessaoDoGestor!, accessToken: 'vencido' })
    await expect(obterUsuario()).rejects.toMatchObject({ status: 401 })
    expect(lerSessao()).toBeNull()

    await entrar(ADMIN)
    await alterarStatus(3, 'ativo')
    await expect(entrar(GESTAO)).resolves.toBeUndefined()
  })

  it('admin não desativa a própria conta', async () => {
    await entrar(ADMIN)

    await expect(alterarStatus(1, 'inativo')).rejects.toMatchObject({
      status: 400,
      message: 'Você não pode desativar a própria conta.',
    })
    await expect(obterUsuario()).resolves.toMatchObject({ id: 1, status: 'ativo' })
  })

  it('usuário inexistente é 404', async () => {
    await entrar(ADMIN)

    await expect(alterarStatus(999, 'inativo')).rejects.toMatchObject({ status: 404 })
  })
})
