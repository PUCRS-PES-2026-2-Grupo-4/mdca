import type { DetailSection } from '../../../components/data-display/detail-list/index.tsx'
import type { PessoaFields } from '../../../api/services/gestao/pessoa.ts'
import { formatarCpf, isoParaBR } from '../../../lib/format.ts'

/** Data ISO para dd/mm/aaaa; sem valor fica vazio (a lista mostra o placeholder). */
export function dataOuVazio(iso: string | null): string {
  return iso ? isoParaBR(iso) : ''
}

/** Todos os campos de `pessoa`, em seções, para a linha expandida de Educandos e Equipe. */
export function secoesPessoa(pessoa: PessoaFields): DetailSection[] {
  return [
    {
      title: 'Dados pessoais',
      items: [
        { label: 'Nascimento', value: dataOuVazio(pessoa.nascimento) },
        { label: 'Sexo', value: pessoa.sexo },
        { label: 'Cor ou raça', value: pessoa.raca },
        { label: 'Estado civil', value: pessoa.estadoCivil },
        { label: 'Mãe', value: pessoa.nomeMae },
        { label: 'Pai', value: pessoa.nomePai },
      ],
    },
    {
      title: 'Contato e endereço',
      items: [
        { label: 'Celular', value: pessoa.celular },
        { label: 'Telefone fixo', value: pessoa.telefoneFixo },
        { label: 'E-mail', value: pessoa.email },
        { label: 'CEP', value: pessoa.enderecoCep },
        { label: 'Bairro', value: pessoa.enderecoBairro },
        { label: 'Número', value: pessoa.enderecoNumero },
      ],
    },
    {
      title: 'Documentos',
      items: [
        { label: 'CPF', value: formatarCpf(pessoa.cpf) },
        { label: 'RG', value: pessoa.identidadeRg },
        { label: 'Órgão emissor', value: pessoa.identidadeOrgao },
        { label: 'Emissão', value: dataOuVazio(pessoa.identidadeEmissao) },
        { label: 'PIS', value: pessoa.pis },
      ],
    },
    {
      title: 'Escolaridade',
      items: [
        { label: 'Nível', value: pessoa.escolaridadeNivel },
        { label: 'Instituição', value: pessoa.escolaridadeInstituicao },
        { label: 'Curso', value: pessoa.escolaridadeCurso },
      ],
    },
  ]
}
