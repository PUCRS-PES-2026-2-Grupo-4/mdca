import { describe, expect, it } from 'vitest'
import { ApiError } from '../../../client/index.ts'
import { listarContas } from '../referencias/listar-contas.ts'
import { atualizarConta, criarConta, removerConta } from './escrever-conta.ts'
import { contasDoProjetoQueryOptions, listarContasDoProjeto } from './listar-contas-do-projeto.ts'
import { mensagemDeErroDaConta } from './mensagem-de-erro.ts'

const NOVA = { projetoId: 3, nome: '  Caixa da oficina ', banco: 'Caixa interno', agencia: '0000', numero: '0001' }

describe('services de contas', () => {
  it('lista só as contas do projeto, no formato da tela', async () => {
    expect(await listarContasDoProjeto(5)).toEqual([
      { id: 1, projetoId: 5, nome: 'Conta Corrente — Banco do Brasil', banco: 'Banco do Brasil', agencia: '1234-5', numero: '67890-1' },
      { id: 3, projetoId: 5, nome: 'Conta PJ — Sicredi', banco: 'Sicredi', agencia: '0101', numero: '55555-0' },
    ])
    expect(await listarContasDoProjeto(3)).toEqual([])
    expect(contasDoProjetoQueryOptions(5).queryKey).toEqual(['financeiro', 'contas', 5])
  })

  it('cria a conta no projeto, com os campos aparados, e ela entra no lookup dos selects', async () => {
    const criada = await criarConta(NOVA)

    expect(criada).toEqual({ id: 5, projetoId: 3, nome: 'Caixa da oficina', banco: 'Caixa interno', agencia: '0000', numero: '0001' })
    expect(await listarContasDoProjeto(3)).toEqual([criada])
    expect((await listarContas()).at(-1)).toEqual({ id: 5, nome: 'Caixa da oficina' })
  })

  it('não repete banco, agência e número no mesmo projeto', async () => {
    await criarConta(NOVA)
    const falha = await criarConta({ ...NOVA, nome: 'Outra' }).catch((erro: unknown) => erro)

    expect(falha).toBeInstanceOf(ApiError)
    expect((falha as ApiError).status).toBe(409)
    expect(mensagemDeErroDaConta(falha, 'salvar')).toBe('Este projeto já tem uma conta com o mesmo banco, agência e número.')
    // Em outro projeto, a mesma combinação é permitida.
    await expect(criarConta({ ...NOVA, projetoId: 4 })).resolves.toMatchObject({ projetoId: 4 })
  })

  it('edita os dados sem mudar o projeto', async () => {
    const editada = await atualizarConta(
      { id: 2, projetoId: 1 },
      { nome: 'Poupança da escola', banco: 'Caixa Econômica Federal', agencia: '0456', numero: '00012345-6' },
    )

    expect(editada).toMatchObject({ id: 2, projetoId: 1, nome: 'Poupança da escola' })
  })

  it('exclui a conta sem lançamentos e recusa a que tem', async () => {
    const criada = await criarConta(NOVA)
    await removerConta(criada)
    expect(await listarContasDoProjeto(3)).toEqual([])

    const falha = await removerConta({ id: 1, projetoId: 5 }).catch((erro: unknown) => erro)
    expect((falha as ApiError).status).toBe(409)
    expect(mensagemDeErroDaConta(falha, 'excluir')).toBe('Esta conta tem lançamentos e não pode ser excluída.')
  })

  it('outros erros seguem com a mensagem do servidor', async () => {
    const falha = await criarConta({ ...NOVA, banco: '   ' }).catch((erro: unknown) => erro)

    expect((falha as ApiError).status).toBe(400)
    expect(mensagemDeErroDaConta(falha, 'salvar')).toBe('bank is required')
  })
})
