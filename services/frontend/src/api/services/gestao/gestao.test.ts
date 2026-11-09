import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { servidor } from '../../../mocks/node.ts'
import { criarAtividade } from './atividades/criar-atividades.ts'
import { atualizarAtividade } from './atividades/atualizar-atividades.ts'
import { lerAtividades } from './atividades/listar-atividades.ts'
import { criarEducando } from './educandos/criar-educandos.ts'
import { atualizarEducando } from './educandos/atualizar-educandos.ts'
import { removerEducando } from './educandos/remover-educandos.ts'
import { criarFuncionario } from './equipe/criar-equipe.ts'
import { atualizarFuncionario } from './equipe/atualizar-equipe.ts'
import { lerEquipe } from './equipe/listar-equipe.ts'
import { criarProjeto } from './projetos/criar-projetos.ts'
import { atualizarProjeto } from './projetos/atualizar-projetos.ts'
import { lerProjetos, projetosQueryOptions } from './projetos/listar-projetos.ts'
import { removerProjeto } from './projetos/remover-projetos.ts'

type Recebida = { metodo: string; caminho: string; query: string; corpo: unknown }

/** Responde `resposta` em `caminho` (relativo a /api/gestao) e guarda o que o service mandou. */
function responder(metodo: 'get' | 'post' | 'put' | 'delete', caminho: string, resposta: unknown, status = 200) {
  const recebidas: Recebida[] = []
  servidor.use(
    http[metodo](`*/api/gestao${caminho}`, async ({ request }) => {
      const url = new URL(request.url)
      const texto = await request.text()
      recebidas.push({
        metodo: request.method,
        caminho: url.pathname.replace('/api/gestao', ''),
        query: decodeURIComponent(url.search),
        corpo: texto ? JSON.parse(texto) : undefined,
      })
      return status === 204 ? new HttpResponse(null, { status }) : HttpResponse.json(resposta as object, { status })
    }),
  )
  return recebidas
}

describe('projetos', () => {
  it('lista com os filtros na query string (listas separadas por vírgula, período em ISO)', async () => {
    const recebidas = responder('get', '/projetos/', [])

    await lerProjetos({
      nome: '  tec ',
      tipo: ['Projeto', 'Programa'],
      financiadorCnpj: ['12345678000190'],
      periodo: new Date(2026, 4, 1),
    })

    expect(recebidas[0].query).toBe('?nome=tec&tipo=Projeto,Programa&financiadorCnpj=12345678000190&periodo=2026-05-01')
  })

  it('sem filtros não manda query string', async () => {
    const recebidas = responder('get', '/projetos/', [])

    await lerProjetos({ nome: '', tipo: [], financiadorCnpj: [], periodo: null })

    expect(recebidas[0].query).toBe('')
  })

  it('cria convertendo as datas do formulário e mandando opcionais vazios como null', async () => {
    const recebidas = responder('post', '/projetos/', { id: 1 }, 201)

    await criarProjeto({ nome: 'P', tipo: '', dataInicio: '01/03/2026', dataFim: '', financiadorCnpj: '' })

    expect(recebidas[0].corpo).toEqual({ nome: 'P', tipo: null, dataInicio: '2026-03-01', dataFim: null, financiadorCnpj: null })
  })

  it('atualiza com PUT e o corpo inteiro (campo limpo vai como null)', async () => {
    const recebidas = responder('put', '/projetos/7', { id: 7 })

    await atualizarProjeto(7, { nome: 'P', dataInicio: '2026-03-01' })

    expect(recebidas[0]).toMatchObject({ metodo: 'PUT', corpo: { dataFim: null, financiadorCnpj: null } })
  })

  it('remove com DELETE', async () => {
    const recebidas = responder('delete', '/projetos/7', null, 204)

    await expect(removerProjeto(7)).resolves.toBeUndefined()
    expect(recebidas[0].metodo).toBe('DELETE')
  })

  it('propaga a mensagem de erro do contrato', async () => {
    responder('post', '/projetos/', { error: 'dataFim deve ser igual ou posterior a dataInicio' }, 400)

    await expect(criarProjeto({ nome: 'P', dataInicio: '2026-03-01', dataFim: '2026-01-01' })).rejects.toMatchObject({
      status: 400,
      message: 'dataFim deve ser igual ou posterior a dataInicio',
    })
  })

  it('fica sob a chave da gestão, com os filtros na chave', () => {
    expect(projetosQueryOptions({ nome: 'a' }).queryKey).toEqual([
      'gestao',
      'projetos',
      { nome: 'a', tipo: undefined, financiadorCnpj: undefined, periodo: undefined },
    ])
  })
})

describe('atividades', () => {
  it('lista', async () => {
    responder('get', '/atividades/', [{ id: 1, titulo: 'Oficina' }])

    expect(await lerAtividades()).toEqual([{ id: 1, titulo: 'Oficina' }])
  })

  it('sem projeto vai projetoId null, no POST e no PUT', async () => {
    const criada = responder('post', '/atividades/', { id: 1 }, 201)
    const atualizada = responder('put', '/atividades/1', { id: 1 })

    await criarAtividade({ titulo: 'Oficina', dataHora: '2026-10-05T14:00:00Z' })
    await atualizarAtividade(1, { titulo: 'Oficina', dataHora: '2026-10-05T14:00:00Z' })

    expect(criada[0].corpo).toEqual({ titulo: 'Oficina', dataHora: '2026-10-05T14:00:00Z', projetoId: null })
    expect(atualizada[0].metodo).toBe('PUT')
  })
})

describe('equipe', () => {
  it('fala com /funcionarios/', async () => {
    const lista = responder('get', '/funcionarios/', [])
    const criada = responder('post', '/funcionarios/', { cpf: '12345678900' }, 201)
    const atualizada = responder('put', '/funcionarios/12345678900', { cpf: '12345678900' })

    await lerEquipe()
    await criarFuncionario({ cpf: '123.456.789-00', nome: 'João', tipo: 'pj', projetoIds: [1] })
    await atualizarFuncionario('12345678900', { nome: 'João' })

    expect(lista).toHaveLength(1)
    expect(criada[0].corpo).toEqual({ cpf: '123.456.789-00', nome: 'João', tipo: 'pj', projetoIds: [1] })
    expect(atualizada[0].metodo).toBe('PUT')
  })
})

describe('educandos', () => {
  it('manda o corpo plano, com responsáveis e projetos dentro', async () => {
    const recebidas = responder('post', '/educandos/', { cpf: '11122233344' }, 201)
    const educando = {
      cpf: '11122233344',
      nome: 'Maria',
      nascimento: '2013-04-18',
      celular: '51999998888',
      responsaveis: [{ cpf: '55566677788', nome: 'Joana', vinculo: 'Mãe' }],
      projetoIds: [3],
    }

    await criarEducando(educando)

    expect(recebidas[0].corpo).toEqual(educando)
  })

  it('atualiza com PUT e remove com DELETE pelo CPF', async () => {
    const atualizada = responder('put', '/educandos/11122233344', { cpf: '11122233344' })
    const removida = responder('delete', '/educandos/11122233344', null, 204)

    await atualizarEducando('11122233344', { nome: 'Maria', nascimento: '2013-04-18' })
    await removerEducando('11122233344')

    expect(atualizada[0].metodo).toBe('PUT')
    expect(removida[0].metodo).toBe('DELETE')
  })
})
