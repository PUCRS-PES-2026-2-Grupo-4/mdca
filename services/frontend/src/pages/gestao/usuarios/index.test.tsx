// @vitest-environment jsdom
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http } from 'msw'
import { describe, expect, it } from 'vitest'
import { entrar } from '../../../api/services/auth/entrar.ts'
import { rotaDeAuth } from '../../../mocks/handlers/rota.ts'
import { servidor } from '../../../mocks/node.ts'
import { SENHA_DO_MOCK } from '../../../mocks/usuarios.ts'
import { CARREGAMENTO, renderizar } from '../../../test/dom.tsx'
import GestaoUsuarios from './index.tsx'

type Usuario = ReturnType<typeof userEvent.setup>

function modalDeSenha(): HTMLDialogElement {
  return screen.getByRole('heading', { name: 'Alterar senha de financeiro', hidden: true }).closest('dialog')!
}

async function abrirSenhaDoFinanceiro(usuario: Usuario) {
  await entrar({ email: 'admin@mdca.org', senha: SENHA_DO_MOCK })
  renderizar(<GestaoUsuarios />)
  await usuario.click(await screen.findByRole('button', { name: 'Alterar senha de financeiro' }, CARREGAMENTO))
  expect(modalDeSenha().open).toBe(true)
}

async function preencher(usuario: Usuario, senha: string) {
  const dialogo = modalDeSenha()
  // Os campos não têm `id`: o rótulo não fica ligado. Nova senha e confirmação, nessa ordem.
  const [nova, confirmacao] = dialogo.querySelectorAll('input[type="password"]')
  await usuario.type(nova, senha)
  await usuario.type(confirmacao, senha)
  await usuario.click(within(dialogo).getByRole('button', { name: 'Salvar' }))
}

describe('Usuários: alterar senha', () => {
  it('não fecha enquanto a senha salva, e fecha quando termina', async () => {
    const usuario = userEvent.setup()
    let soltar!: () => void
    const solta = new Promise<void>((resolver) => {
      soltar = resolver
    })
    // Sem resposta, segue para o handler do mock depois de soltar.
    servidor.use(
      http.patch(rotaDeAuth('/users/:id/password'), async () => {
        await solta
      }),
    )
    await abrirSenhaDoFinanceiro(usuario)

    await preencher(usuario, 'novasenha')

    const dialogo = modalDeSenha()
    expect(within(dialogo).getByRole<HTMLButtonElement>('button', { name: 'Cancelar' }).disabled).toBe(true)
    const esc = new Event('cancel', { cancelable: true })
    dialogo.dispatchEvent(esc)
    expect(esc.defaultPrevented).toBe(true)

    soltar()
    await screen.findByText('Senha de financeiro alterada.', {}, CARREGAMENTO)
    expect(dialogo.open).toBe(false)
  })

  it('recusa senha acima de 72 bytes sem chamar o servidor', async () => {
    const usuario = userEvent.setup()
    let chamadas = 0
    servidor.use(
      http.patch(rotaDeAuth('/users/:id/password'), () => {
        chamadas++
      }),
    )
    await abrirSenhaDoFinanceiro(usuario)

    // 37 letras, 74 bytes em UTF-8.
    await preencher(usuario, 'é'.repeat(37))

    expect(await within(modalDeSenha()).findByText(/no máximo 72 bytes/)).toBeTruthy()
    expect(chamadas).toBe(0)
    expect(modalDeSenha().open).toBe(true)
  })
})
