import { describe, expect, it } from 'vitest'
import { ApiError } from '../../../client/index.ts'
import { listarContas } from '../referencias/listar-contas.ts'
import { atualizarConta, criarConta, removerConta } from './escrever-conta.ts'
import { contasDoProjetoQueryOptions, listarContasDoProjeto } from './listar-contas-do-projeto.ts'
import { contaNaoExisteMais, mensagemDeErroDaConta } from './mensagem-de-erro.ts'

const NOVA = { projetoId: 3, nome: '  Caixa da oficina ', banco: 'Caixa interno', agencia: '0000', numero: '0003' }

/** Dados da "Conta PJ — Sicredi" (id 3, projeto 5) na semente. */
const SICREDI = { nome: 'Conta PJ — Sicredi', banco: 'Sicredi', agencia: '0101', numero: '55555-0' }

const falhaDe = (promessa: Promise<unknown>) => promessa.then(
  () => expect.unreachable('a chamada deveria falhar'),
  (erro: unknown) => erro,
)

describe('services de contas', () => {
  it('lista só as contas do projeto, no formato da tela', async () => {
    expect(await listarContasDoProjeto(5)).toEqual([
      { id: 1, projetoId: 5, nome: 'Conta Corrente — Banco do Brasil', banco: 'Banco do Brasil', agencia: '1234-5', numero: '67890-1' },
      { id: 3, projetoId: 5, ...SICREDI },
      { id: 4, projetoId: 5, nome: 'Caixa físico', banco: 'Caixa interno', agencia: '0000', numero: '0001' },
    ])
    expect(await listarContasDoProjeto(3)).toEqual([
      { id: 7, projetoId: 3, nome: 'Conta Corrente — Banrisul', banco: 'Banrisul', agencia: '0870', numero: '06.123456.0-8' },
    ])
    expect(contasDoProjetoQueryOptions(5).queryKey).toEqual(['financeiro', 'contas', 5])
  })

  it('cria a conta no projeto, com os campos aparados, e ela entra no lookup dos selects', async () => {
    const criada = await criarConta(NOVA)

    expect(criada).toEqual({
      id: expect.any(Number),
      projetoId: 3,
      nome: 'Caixa da oficina',
      banco: 'Caixa interno',
      agencia: '0000',
      numero: '0003',
    })
    expect(await listarContasDoProjeto(3)).toContainEqual(criada)
    expect(await listarContas()).toContainEqual({ id: criada.id, nome: 'Caixa da oficina', projetoId: 3 })
  })

  it('não repete banco, agência e número no mesmo projeto', async () => {
    await criarConta(NOVA)
    const falha = await falhaDe(criarConta({ ...NOVA, nome: 'Outra' }))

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

  it('na edição, também não repete banco, agência e número no projeto', async () => {
    const falha = await falhaDe(atualizarConta({ id: 4, projetoId: 5 }, { ...SICREDI, nome: 'Caixa físico' }))

    expect((falha as ApiError).status).toBe(409)
    expect(mensagemDeErroDaConta(falha, 'salvar')).toBe('Este projeto já tem uma conta com o mesmo banco, agência e número.')
  })

  it('exclui a conta sem lançamentos e recusa a que tem', async () => {
    const criada = await criarConta(NOVA)
    await removerConta(criada)
    expect(await listarContasDoProjeto(3)).not.toContainEqual(criada)

    const falha = await falhaDe(removerConta({ id: 3, projetoId: 5 }))
    expect((falha as ApiError).status).toBe(409)
    expect(mensagemDeErroDaConta(falha, 'excluir')).toBe(
      'Esta conta tem lançamentos ou orçamentos vinculados e não pode ser excluída.',
    )
  })

  it('conta que não existe mais: 404 em português ao editar e ao excluir', async () => {
    const criada = await criarConta(NOVA)
    await removerConta(criada)

    for (const falha of [await falhaDe(removerConta(criada)), await falhaDe(atualizarConta(criada, SICREDI))]) {
      expect((falha as ApiError).status).toBe(404)
      expect(contaNaoExisteMais(falha)).toBe(true)
      expect(mensagemDeErroDaConta(falha, 'salvar')).toBe('Esta conta não existe mais.')
    }
  })

  it('outros erros seguem com a mensagem do servidor', async () => {
    const falha = await falhaDe(criarConta({ ...NOVA, banco: '   ' }))

    expect((falha as ApiError).status).toBe(400)
    expect(contaNaoExisteMais(falha)).toBe(false)
    expect(mensagemDeErroDaConta(falha, 'salvar')).toBe('bank is required')
  })
})
