import { describe, expect, it } from 'vitest'
import type { PessoaFields } from '../../../api/services/gestao/pessoa.ts'
import {
  CAMPOS_PESSOA,
  camposPessoaDe,
  camposPessoaParaEntrada,
  camposPessoaVazios,
  opcoesComAtual,
} from './pessoa-formulario.ts'

const pessoa: PessoaFields = {
  cpf: '11122233344',
  nome: 'Maria',
  nascimento: '2013-04-18',
  sexo: 'Feminino',
  raca: 'Parda',
  estadoCivil: null,
  telefoneFixo: null,
  celular: '51999998888',
  email: null,
  identidadeRg: '123',
  identidadeEmissao: '2020-01-10',
  identidadeOrgao: 'SSP/RS',
  pis: null,
  enderecoCep: '90000000',
  enderecoBairro: 'Centro',
  enderecoNumero: '100',
  nomePai: null,
  nomeMae: 'Joana',
  escolaridadeNivel: 'Ensino Fundamental Completo',
  escolaridadeInstituicao: null,
  escolaridadeCurso: null,
}

describe('campos de pessoa no formulário', () => {
  it('lê os campos com null como texto vazio e volta para o corpo sem perder nada', () => {
    const form = camposPessoaDe(pessoa)

    expect(form.estadoCivil).toBe('')
    expect(form.nomeMae).toBe('Joana')
    expect(camposPessoaParaEntrada(form)).toEqual(
      Object.fromEntries(CAMPOS_PESSOA.map((campo) => [campo, pessoa[campo]])),
    )
  })

  it('apara o texto e manda vazio como null', () => {
    const entrada = camposPessoaParaEntrada({ ...camposPessoaVazios(), nomePai: '  José ', pis: '   ' })

    expect(entrada.nomePai).toBe('José')
    expect(entrada.pis).toBeNull()
    expect(entrada.sexo).toBeNull()
  })

  it('não leva os campos da identificação de cada tela', () => {
    for (const campo of ['cpf', 'nome', 'nascimento', 'celular', 'email']) {
      expect(CAMPOS_PESSOA).not.toContain(campo)
    }
  })
})

describe('opcoesComAtual', () => {
  it('começa com "Não informado" e mantém um valor salvo fora da lista', () => {
    expect(opcoesComAtual(['Branca', 'Parda'], 'Parda').map((opcao) => opcao.value)).toEqual(['', 'Branca', 'Parda'])
    expect(opcoesComAtual(['Branca'], 'Outra').map((opcao) => opcao.value)).toEqual(['', 'Branca', 'Outra'])
  })
})
