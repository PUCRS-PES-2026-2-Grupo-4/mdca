import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { servidor } from '../../../mocks/node.ts'
import { criarAtividade } from './atividades/criar-atividades.ts'
import { atualizarAtividade } from './atividades/atualizar-atividades.ts'
import { lerAtividades } from './atividades/listar-atividades.ts'
import { lerParticipantes, participantesQueryOptions } from './atividades/listar-participantes.ts'
import { adicionarParticipante } from './atividades/adicionar-participante.ts'
import { marcarPresenca } from './atividades/marcar-presenca.ts'
import { removerParticipante } from './atividades/remover-participante.ts'
import { removerAtividade } from './atividades/remover-atividades.ts'
import { criarEducando } from './educandos/criar-educandos.ts'
import { atualizarEducando, paraEntrada as educandoParaEntrada } from './educandos/atualizar-educandos.ts'
import { removerEducando } from './educandos/remover-educandos.ts'
import { criarFuncionario } from './equipe/criar-equipe.ts'
import { atualizarFuncionario, paraEntrada as funcionarioParaEntrada } from './equipe/atualizar-equipe.ts'
import { lerEquipe } from './equipe/listar-equipe.ts'
import { removerFuncionario } from './equipe/remover-equipe.ts'
import { criarProjeto } from './projetos/criar-projetos.ts'
import { atualizarProjeto } from './projetos/atualizar-projetos.ts'
import { lerProjetos, projetosQueryOptions } from './projetos/listar-projetos.ts'
import { removerProjeto } from './projetos/remover-projetos.ts'
import { criarFinanciador } from './projetos/criar-financiadores.ts'
import { atualizarFinanciador } from './projetos/atualizar-financiadores.ts'
import { removerFinanciador } from './projetos/remover-financiadores.ts'
import type { PessoaFields } from './pessoa.ts'

/** Pessoa lida com todos os campos preenchidos, para ver que o PUT não perde nenhum. */
const pessoa: PessoaFields = {
  cpf: '11122233344',
  nome: 'Maria',
  nascimento: '2013-04-18',
  sexo: 'F',
  raca: 'Parda',
  estadoCivil: 'Solteira',
  telefoneFixo: null,
  celular: '51999998888',
  email: 'maria@exemplo.com',
  identidadeRg: '123',
  identidadeEmissao: '2020-01-10',
  identidadeOrgao: 'SSP/RS',
  pis: null,
  enderecoCep: '90000000',
  enderecoBairro: 'Centro',
  enderecoNumero: '100',
  nomePai: null,
  nomeMae: 'Joana',
  escolaridadeNivel: 'Fundamental',
  escolaridadeInstituicao: 'E.M. Exemplo',
  escolaridadeCurso: null,
}

type Recebida = { metodo: string; caminho: string; query: string; corpo: unknown }

/** Responde `resposta` em `caminho` (relativo a /api/gestao) e guarda o que o service mandou. */
function responder(metodo: 'get' | 'post' | 'put' | 'patch' | 'delete', caminho: string, resposta: unknown, status = 200) {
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

  it('remove com DELETE, levando o motivo na query', async () => {
    const recebidas = responder('delete', '/projetos/7', null, 204)

    await expect(removerProjeto(7, 'duplicado')).resolves.toBeUndefined()
    expect(recebidas[0]).toMatchObject({ metodo: 'DELETE', query: '?reason=duplicado' })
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

describe('financiadores', () => {
  it('cria com o CNPJ no corpo e opcionais vazios como null', async () => {
    const recebidas = responder('post', '/financiadores/', { cnpj: '12345678000199' }, 201)

    await criarFinanciador({ cnpj: '12.345.678/0001-99', nome: 'Fundação', representante: '', telefone: '5133331000' })

    expect(recebidas[0]).toMatchObject({
      metodo: 'POST',
      corpo: {
        cnpj: '12.345.678/0001-99',
        nome: 'Fundação',
        representante: null,
        telefone: '5133331000',
        enderecoCep: null,
        enderecoBairro: null,
        enderecoNumero: null,
      },
    })
  })

  it('atualiza com PUT pelo CNPJ, sem o CNPJ no corpo', async () => {
    const recebidas = responder('put', '/financiadores/12345678000199', { cnpj: '12345678000199' })

    await atualizarFinanciador('12345678000199', { nome: 'Fundação', enderecoBairro: 'Centro' })

    expect(recebidas[0]).toMatchObject({ metodo: 'PUT', corpo: { nome: 'Fundação', enderecoBairro: 'Centro', telefone: null } })
    expect(recebidas[0].corpo).not.toHaveProperty('cnpj')
  })

  it('remove com DELETE, levando o motivo na query, e propaga o 409 de projetos vinculados', async () => {
    const recebidas = responder('delete', '/financiadores/12345678000199', null, 204)
    await removerFinanciador('12345678000199', 'encerrado')
    expect(recebidas[0]).toMatchObject({ metodo: 'DELETE', query: '?reason=encerrado' })

    responder('delete', '/financiadores/12345678000199', { error: 'Há projetos vinculados a este financiador.' }, 409)
    await expect(removerFinanciador('12345678000199', 'x')).rejects.toMatchObject({
      status: 409,
      message: 'Há projetos vinculados a este financiador.',
    })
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
    await removerEducando('11122233344', 'duplicado')

    expect(atualizada[0].metodo).toBe('PUT')
    expect(removida[0]).toMatchObject({ metodo: 'DELETE', query: '?reason=duplicado' })
  })
})

describe('paraEntrada', () => {
  it('educando: leva todos os campos lidos para o PUT, sem o CPF e com os projetos como ids', () => {
    const responsavel = {
      cpf: '55566677788', nome: 'Joana', rg: '9', profissao: 'Diarista', tipoTrabalho: null,
      localTrabalho: null, telefoneTrabalho: null, escolaridade: null, vinculo: 'Mãe',
    }
    const entrada = educandoParaEntrada({
      ...pessoa,
      status: 'ativo',
      dataIngresso: '2026-03-10',
      observacoes: 'Asma',
      situacaoSocioeconomica: 'Baixa renda',
      numPessoasFamilia: 4,
      rendaFamiliar: '1850.50',
      programaTransferencia: null,
      tipoMoradia: 'Alugada',
      motivoIngresso: null,
      responsaveis: [responsavel],
      projetos: [{ id: 3, nome: 'Reforço' }, { id: 5, nome: 'Teatro' }],
    })

    expect(entrada).not.toHaveProperty('cpf')
    expect(entrada).not.toHaveProperty('projetos')
    expect(entrada).toMatchObject({ sexo: 'F', identidadeRg: '123', rendaFamiliar: '1850.50', projetoIds: [3, 5] })
    expect(entrada.responsaveis).toEqual([responsavel])
  })

  it('funcionário: leva todos os campos lidos para o PUT, sem o CPF e com os projetos como ids', () => {
    const entrada = funcionarioParaEntrada({ ...pessoa, tipo: 'clt', cnpj: null, ctps: '0001', projetos: [{ id: 2, nome: 'P' }] })

    expect(entrada).not.toHaveProperty('cpf')
    expect(entrada).toMatchObject({ raca: 'Parda', enderecoCep: '90000000', tipo: 'clt', ctps: '0001', projetoIds: [2] })
  })
})

describe('participantes de atividade', () => {
  it('lista pela atividade, sob a chave da gestão', async () => {
    const recebidas = responder('get', '/participacoes-atividade/atividade/4', [])

    await lerParticipantes(4)

    expect(recebidas).toHaveLength(1)
    expect(participantesQueryOptions(4).queryKey).toEqual(['gestao', 'atividades', 4, 'participantes'])
  })

  it('adiciona com POST, sem presença', async () => {
    const recebidas = responder('post', '/participacoes-atividade/', { pessoaCpf: '11122233344' }, 201)

    await adicionarParticipante(4, '11122233344')

    expect(recebidas[0].corpo).toEqual({ pessoaCpf: '11122233344', atividadeId: 4 })
  })

  it('marca presença e ausência com PATCH na query string', async () => {
    const recebidas = responder('patch', '/participacoes-atividade/11122233344/4', { presenca: false })

    await marcarPresenca(4, '11122233344', true)
    await marcarPresenca(4, '11122233344', false)

    expect(recebidas.map((recebida) => recebida.query)).toEqual(['?presenca=true', '?presenca=false'])
    expect(recebidas[0].metodo).toBe('PATCH')
  })

  it('remove com DELETE, levando o motivo na query', async () => {
    const recebidas = responder('delete', '/participacoes-atividade/11122233344/4', null, 204)

    await removerParticipante(4, '11122233344', 'duplicado')

    expect(recebidas[0]).toMatchObject({ metodo: 'DELETE', query: '?reason=duplicado' })
  })
})

describe('exclusões', () => {
  it('atividade: DELETE pelo id, com o motivo na query', async () => {
    const recebidas = responder('delete', '/atividades/4', null, 204)

    await removerAtividade(4, 'cancelada')

    expect(recebidas[0]).toMatchObject({ metodo: 'DELETE', query: '?reason=cancelada' })
  })

  it('funcionário: DELETE pelo CPF, com o motivo na query', async () => {
    const recebidas = responder('delete', '/funcionarios/11122233344', null, 204)

    await removerFuncionario('11122233344', 'desligamento')

    expect(recebidas[0]).toMatchObject({ metodo: 'DELETE', query: '?reason=desligamento' })
  })
})
