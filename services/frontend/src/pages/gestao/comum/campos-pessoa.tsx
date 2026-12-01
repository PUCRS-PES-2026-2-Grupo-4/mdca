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

  return (
    <>
      <FormSection title="Dados pessoais" description="Sexo, cor ou raça, estado civil e filiação" collapsible>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Select label="Sexo" options={opcoesComAtual(SEXOS, valores.sexo)} {...campo('sexo')} />
          <Select label="Cor ou raça" options={opcoesComAtual(RACAS, valores.raca)} {...campo('raca')} />
          <TextField label="Estado civil" suggestions={ESTADOS_CIVIS} {...campo('estadoCivil')} />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label="Nome da mãe" placeholder="Nome completo" {...campo('nomeMae')} />
          <TextField label="Nome do pai" placeholder="Nome completo" {...campo('nomePai')} />
        </div>
      </FormSection>

      <FormSection title="Documentos" description="RG e PIS" collapsible>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <TextField label="RG" {...campo('identidadeRg')} />
          <TextField label="Órgão emissor" placeholder="SSP/RS" {...campo('identidadeOrgao')} />
          <TextField label="Data de emissão" type="date" {...campo('identidadeEmissao')} />
        </div>
        <TextField label="PIS" {...campo('pis')} />
      </FormSection>

      <FormSection title="Endereço e telefone fixo" collapsible>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <TextField label="CEP" placeholder="00000-000" {...campo('enderecoCep')} />
          <TextField label="Bairro" {...campo('enderecoBairro')} />
          <TextField label="Número" placeholder="Nº" {...campo('enderecoNumero')} />
        </div>
        <TextField label="Telefone fixo" placeholder="(00) 0000-0000" {...campo('telefoneFixo')} />
      </FormSection>

      <FormSection title="Escolaridade" collapsible>
        <TextField label="Nível" suggestions={ESCOLARIDADES} {...campo('escolaridadeNivel')} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label="Instituição" {...campo('escolaridadeInstituicao')} />
          <TextField label="Curso" {...campo('escolaridadeCurso')} />
        </div>
      </FormSection>
    </>
  )
}
