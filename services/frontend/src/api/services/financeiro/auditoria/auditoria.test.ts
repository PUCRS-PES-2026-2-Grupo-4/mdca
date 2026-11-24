import { describe, expect, it } from 'vitest'
import { SENHA_DO_MOCK } from '../../../../mocks/usuarios.ts'
import { entrar } from '../../auth/entrar.ts'
import { atualizarLancamento } from '../lancamentos/atualizar-lancamento.ts'
import { cancelarLancamento } from '../lancamentos/cancelar-lancamento.ts'
import { criarLancamento } from '../lancamentos/criar-lancamento.ts'
import { excluirLancamento } from '../lancamentos/excluir-lancamento.ts'
import { listarLancamentos } from '../lancamentos/listar-lancamentos.ts'
import { reativarLancamento } from '../lancamentos/reativar-lancamento.ts'
import { restaurarLancamento } from '../lancamentos/restaurar-lancamento.ts'
import type { NovoLancamento } from '../lancamentos/types.ts'
import { registrarPagamento } from '../pendencias/registrar-pagamento.ts'
import { paraRegistroDeAuditoria } from './adaptar-registro.ts'
import { buscarAuditoria } from './buscar-auditoria.ts'
import type { AcaoDeAuditoria } from './types.ts'

const NOVO: NovoLancamento = {
  descricao: 'Rifa beneficente',
  tipo: 'entrada',
  status: 'pago',
  valor: 1000,
  data: '2026-08-25',
  categoriaId: 5,
  projetoId: 5,
  contaId: 4,
  recorrente: false,
}

const ultimo = async () => (await buscarAuditoria({})).registros[0]
const idsDeAgosto = async () => (await listarLancamentos({ mes: '2026-08' })).lancamentos.map((item) => item.id)

describe('auditoria', () => {
  it('lista a semente, mais recente primeiro, com a contagem por ação', async () => {
    const busca = await buscarAuditoria({})

    expect(busca.total).toBe(6)
    expect(busca.registros.map((registro) => registro.id)).toEqual([6, 5, 4, 3, 2, 1])
    expect(busca.registros[1]).toEqual({
      id: 5,
      quando: '2026-08-18T16:40:00-03:00',
      usuario: { id: 2, nome: 'financeiro', email: 'financeiro@mdca.org' },
      acao: 'editado',
      lancamento: { id: 89, descricao: 'Licenças SaaS Ferramentas', excluido: false },
      motivo: null,
      mudancas: [{ campo: 'valor', de: '4100.00', para: '4320.00' }],
    })
    expect(busca.totaisPorAcao).toEqual({
      criado: 2,
      editado: 1,
      cancelado: 1,
      reativado: 0,
      excluido: 1,
      restaurado: 0,
      pago: 1,
    })
  })

  it('filtra por ação, período e busca; a contagem por ação ignora só o filtro de ação', async () => {
    const excluidos = await buscarAuditoria({ acoes: ['excluido'] })
    expect(excluidos.registros).toHaveLength(1)
    expect(excluidos.registros[0]).toMatchObject({ motivo: 'Lançado em duplicidade', lancamento: { id: 70, excluido: true } })
    expect(excluidos.totaisPorAcao.criado).toBe(2)

    const periodo = await buscarAuditoria({ de: '2026-08-11', ate: '2026-08-18' })
    expect(periodo.registros.map((registro) => registro.id)).toEqual([5, 4, 3])

    // Sem acento e em minúsculas, na descrição e no usuário.
    expect((await buscarAuditoria({ busca: 'cafe' })).total).toBe(0)
    expect((await buscarAuditoria({ busca: 'coffee' })).total).toBe(1)
    const doAdmin = await buscarAuditoria({ busca: 'ADMIN' })
    expect(doAdmin.registros.map((registro) => registro.id)).toEqual([4, 1])
    expect(doAdmin.totaisPorAcao).toMatchObject({ criado: 1, cancelado: 1, editado: 0 })
  })

  it('recusa ação desconhecida com 400', async () => {
    await expect(buscarAuditoria({ acoes: ['apagado' as AcaoDeAuditoria] })).rejects.toMatchObject({ status: 400 })
  })

  it('cada escrita deixa um registro com o usuário da sessão', async () => {
    await entrar({ email: 'financeiro@mdca.org', senha: SENHA_DO_MOCK })

    const criado = await criarLancamento(NOVO)
    expect(await ultimo()).toMatchObject({
      acao: 'criado',
      usuario: { id: 2, nome: 'financeiro', email: 'financeiro@mdca.org' },
      lancamento: { id: criado.id, descricao: 'Rifa beneficente', excluido: false },
    })
    // Criado: cada campo preenchido vem de "—".
    expect((await ultimo()).mudancas).toContainEqual({ campo: 'descricao', de: null, para: 'Rifa beneficente' })
    expect((await ultimo()).mudancas.every((mudanca) => mudanca.de === null)).toBe(true)
    expect((await ultimo()).quando).toMatch(/^2026-08-25T\d{2}:\d{2}:\d{2}-03:00$/)

    await atualizarLancamento(criado.id, { ...NOVO, valor: 1500, categoriaId: 1 })
    expect(await ultimo()).toMatchObject({
      acao: 'editado',
      mudancas: [
        { campo: 'valor', de: '1000.00', para: '1500.00' },
        { campo: 'categoria', de: 'Eventos', para: 'Doações' },
      ],
    })

    await cancelarLancamento(criado.id, 'Rifa suspensa')
    expect(await ultimo()).toMatchObject({
      acao: 'cancelado',
      motivo: 'Rifa suspensa',
      mudancas: [{ campo: 'status', de: 'pago', para: 'cancelado' }],
    })

    await reativarLancamento(criado.id)
    expect(await ultimo()).toMatchObject({
      acao: 'reativado',
      motivo: null,
      mudancas: [{ campo: 'status', de: 'cancelado', para: 'pendente' }],
    })

    await registrarPagamento(78)
    expect(await ultimo()).toMatchObject({
      acao: 'pago',
      lancamento: { id: 78 },
      mudancas: [{ campo: 'status', de: 'pendente', para: 'pago' }],
    })
  })

  it('sem sessão, o registro fica com usuário não identificado', async () => {
    await cancelarLancamento(91, 'Teste')

    expect((await ultimo()).usuario).toEqual({ id: null, nome: 'não identificado', email: '' })
  })

  it('excluir tira o lançamento das leituras; restaurar devolve como estava', async () => {
    await excluirLancamento(89, 'Lançado em duplicidade')

    expect(await idsDeAgosto()).not.toContain(89)
    expect(await ultimo()).toMatchObject({
      acao: 'excluido',
      motivo: 'Lançado em duplicidade',
      lancamento: { id: 89, excluido: true },
    })
    // A edição antiga do mesmo lançamento também passa a oferecer a restauração.
    expect((await buscarAuditoria({ acoes: ['editado'] })).registros[0].lancamento.excluido).toBe(true)

    const restaurado = await restaurarLancamento(89)
    expect(restaurado).toMatchObject({ id: 89, descricao: 'Licenças SaaS Ferramentas', valor: 4320, anexos: [] })
    expect(await idsDeAgosto()).toContain(89)
    expect(await ultimo()).toMatchObject({ acao: 'restaurado', lancamento: { id: 89, excluido: false } })

    // O excluído da semente também volta, com o id de antes.
    expect((await restaurarLancamento(70)).id).toBe(70)
  })

  it('restaurar o que não está excluído é 404', async () => {
    await expect(restaurarLancamento(91)).rejects.toMatchObject({ status: 404 })
    await expect(restaurarLancamento(999)).rejects.toMatchObject({ status: 404 })
  })

  it('o adaptador ignora campo alterado que não conhece', () => {
    const registro = paraRegistroDeAuditoria({
      id: 1,
      at: '2026-08-25T10:00:00-03:00',
      user: { id: 1, name: 'admin', email: 'admin@mdca.org' },
      action: 'editado',
      transaction: { id: 91, description: 'Contrato', deleted: false },
      reason: null,
      changes: [
        { field: 'amount', from: '1.00', to: '2.00' },
        { field: 'budget', from: null, to: '3' },
      ],
    })

    expect(registro.mudancas).toEqual([{ campo: 'valor', de: '1.00', para: '2.00' }])
  })
})
