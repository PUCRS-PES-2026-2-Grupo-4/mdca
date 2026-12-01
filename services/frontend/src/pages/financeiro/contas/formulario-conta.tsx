import { useId, useState, type ChangeEvent, type FormEvent } from 'react'
import { LIMITES_DA_CONTA, type DadosDaConta, type NovaConta } from '../../../api/services/financeiro/contas/types.ts'
import type { Referencia } from '../../../api/services/financeiro/referencias/types.ts'
import Button from '../../../components/buttons/button/index.tsx'
import Select from '../../../components/inputs/select/index.tsx'
import TextField from '../../../components/inputs/text-field/index.tsx'

type Campos = DadosDaConta & { projetoId: string }

type Erros = Partial<Record<keyof Campos, string>>

const VAZIO: Campos = { projetoId: '', nome: '', banco: '', agencia: '', numero: '' }

const OBRIGATORIOS: [keyof Campos, string][] = [
  ['projetoId', 'Escolha o projeto da conta.'],
  ['nome', 'Informe o nome da conta.'],
  ['banco', 'Informe o banco.'],
  ['agencia', 'Informe a agência.'],
  ['numero', 'Informe o número da conta.'],
]

type Props = {
  projetos: Referencia[]
  /** Na edição, os dados atuais; o projeto fica travado, porque a conta não muda de projeto. */
  inicial?: NovaConta
  /** Na criação, o projeto já escolhido no filtro da tela. */
  projetoSugerido?: number
  salvando: boolean
  erro?: string
  onSalvar: (dados: NovaConta) => void
  onCancelar: () => void
}

export function FormularioConta({ projetos, inicial, projetoSugerido, salvando, erro, onSalvar, onCancelar }: Props) {
  const editando = inicial !== undefined
  // Os modais de criar e de editar ficam montados juntos: cada formulário tem ids próprios.
  const id = useId()
  const [form, setForm] = useState<Campos>(() =>
    inicial
      ? { ...inicial, projetoId: String(inicial.projetoId) }
      : { ...VAZIO, projetoId: projetoSugerido ? String(projetoSugerido) : '' },
  )
  const [erros, setErros] = useState<Erros>({})

  const alterar = (campo: keyof Campos) => (evento: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm((atual) => ({ ...atual, [campo]: evento.target.value }))
    setErros((atuais) => ({ ...atuais, [campo]: undefined }))
  }

  const enviar = (evento: FormEvent) => {
    evento.preventDefault()
    const faltando: Erros = {}
    for (const [campo, mensagem] of OBRIGATORIOS) {
      if (!form[campo].trim()) faltando[campo] = mensagem
    }
    setErros(faltando)
    if (Object.keys(faltando).length > 0) return

    onSalvar({ ...form, projetoId: Number(form.projetoId) })
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={enviar} noValidate>
      <Select
        label="Projeto *"
        id={`${id}-projetoId`}
        name="projetoId"
        placeholder="Selecione um projeto"
        options={projetos.map((projeto) => ({ value: String(projeto.id), label: projeto.nome }))}
        value={form.projetoId}
        onChange={alterar('projetoId')}
        error={erros.projetoId}
        disabled={editando}
        hint={editando ? 'Uma conta não muda de projeto.' : undefined}
      />

      <TextField
        label="Nome da conta *"
        id={`${id}-nome`}
        name="nome"
        placeholder="Ex: Conta corrente — Banco do Brasil"
        maxLength={LIMITES_DA_CONTA.nome}
        value={form.nome}
        onChange={alterar('nome')}
        error={erros.nome}
        autoFocus
      />

      <TextField
        label="Banco *"
        id={`${id}-banco`}
        name="banco"
        placeholder="Ex: Banco do Brasil"
        maxLength={LIMITES_DA_CONTA.banco}
        value={form.banco}
        onChange={alterar('banco')}
        error={erros.banco}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField
          label="Agência *"
          id={`${id}-agencia`}
          name="agencia"
          placeholder="Ex: 1234-5"
          maxLength={LIMITES_DA_CONTA.agencia}
          value={form.agencia}
          onChange={alterar('agencia')}
          error={erros.agencia}
        />
        <TextField
          label="Número *"
          id={`${id}-numero`}
          name="numero"
          placeholder="Ex: 67890-1"
          maxLength={LIMITES_DA_CONTA.numero}
          value={form.numero}
          onChange={alterar('numero')}
          error={erros.numero}
        />
      </div>

      <p className="text-sm text-base-content/60">
        Para dinheiro em espécie, cadastre um caixa: por exemplo, banco <strong>Caixa interno</strong>, agência{' '}
        <strong>0000</strong> e número <strong>0001</strong>.
      </p>

      {erro && (
        <p role="alert" className="text-sm text-error">
          {erro}
        </p>
      )}

      <div className="mt-2 flex gap-3">
        <Button type="submit" color="secondary" className="flex-1" loading={salvando}>
          Salvar
        </Button>
        <Button type="button" variant="outline" className="flex-1" onClick={onCancelar} disabled={salvando}>
          Cancelar
        </Button>
      </div>
    </form>
  )
}
