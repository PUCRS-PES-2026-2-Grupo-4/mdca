import type { ChangeEvent } from 'react'
import FormSection from '../../../components/forms/form-section/index.tsx'
import Select from '../../../components/inputs/select/index.tsx'
import TextField from '../../../components/inputs/text-field/index.tsx'
import {
  ESCOLARIDADES,
  ESTADOS_CIVIS,
  RACAS,
  SEXOS,
  opcoesComAtual,
  LIMITES_PESSOA,
  type CampoPessoa,
  type CamposPessoaForm,
} from './pessoa-formulario.ts'

type CamposPessoaProps = {
  valores: CamposPessoaForm
  onChange: (campo: CampoPessoa, valor: string) => void
}

/** Seções opcionais (fechadas) com os campos de `pessoa`, comuns a Educandos e Equipe. */
export function CamposPessoa({ valores, onChange }: CamposPessoaProps) {
  const campo = (nome: CampoPessoa) => ({
    value: valores[nome],
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => onChange(nome, event.target.value),
  })
  // Campo de texto: com o tamanho máximo do backend.
  const texto = (nome: CampoPessoa) => ({ ...campo(nome), maxLength: LIMITES_PESSOA[nome] })

  return (
    <>
      <FormSection title="Dados pessoais" description="Sexo, cor ou raça, estado civil e filiação" collapsible>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Select label="Sexo" options={opcoesComAtual(SEXOS, valores.sexo)} {...campo('sexo')} />
          <Select label="Cor ou raça" options={opcoesComAtual(RACAS, valores.raca)} {...campo('raca')} />
          <TextField label="Estado civil" suggestions={ESTADOS_CIVIS} {...texto('estadoCivil')} />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label="Nome da mãe" placeholder="Nome completo" {...texto('nomeMae')} />
          <TextField label="Nome do pai" placeholder="Nome completo" {...texto('nomePai')} />
        </div>
      </FormSection>

      <FormSection title="Documentos" description="RG e PIS" collapsible>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <TextField label="RG" {...texto('identidadeRg')} />
          <TextField label="Órgão emissor" placeholder="SSP/RS" {...texto('identidadeOrgao')} />
          <TextField label="Data de emissão" type="date" {...texto('identidadeEmissao')} />
        </div>
        <TextField label="PIS" {...texto('pis')} />
      </FormSection>

      <FormSection title="Endereço e telefone fixo" collapsible>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <TextField label="CEP" placeholder="00000-000" {...texto('enderecoCep')} />
          <TextField label="Bairro" {...texto('enderecoBairro')} />
          <TextField label="Número" placeholder="Nº" {...texto('enderecoNumero')} />
        </div>
        <TextField label="Telefone fixo" placeholder="(00) 0000-0000" {...texto('telefoneFixo')} />
      </FormSection>

      <FormSection title="Escolaridade" collapsible>
        <TextField label="Nível" suggestions={ESCOLARIDADES} {...texto('escolaridadeNivel')} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label="Instituição" {...texto('escolaridadeInstituicao')} />
          <TextField label="Curso" {...texto('escolaridadeCurso')} />
        </div>
      </FormSection>
    </>
  )
}
