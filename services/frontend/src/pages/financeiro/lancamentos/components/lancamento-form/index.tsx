import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  CATEGORIAS_DESPESA,
  CATEGORIAS_RECEITA,
  CONTAS,
  PARCEIROS,
  PROJETOS,
  type Frequencia,
  type Lancamento,
  type NovoLancamento,
  type StatusLancamento,
  type TipoLancamento,
} from '../../../../../api/services/financeiro/lancamentos/types.ts'
import Button from '../../../../../components/buttons/button/index.tsx'
import CurrencyField from '../../../../../components/inputs/currency-field/index.tsx'
import DateField from '../../../../../components/inputs/date-field/index.tsx'
import FileInput from '../../../../../components/inputs/file-input/index.tsx'
import SegmentedControl from '../../../../../components/inputs/segmented-control/index.tsx'
import Select from '../../../../../components/inputs/select/index.tsx'
import Switch from '../../../../../components/inputs/switch/index.tsx'
import TextField from '../../../../../components/inputs/text-field/index.tsx'

export type LancamentoFormProps = {
  initial?: Lancamento
  /** Data sugerida ao criar: o dia de hoje, ou o início do mês que está aberto. */
  dataPadrao: string
  onSubmit: (dados: NovoLancamento) => void
  onCancel: () => void
  loading?: boolean
}

const TIPOS = [
  { value: 'entrada', label: '↑ Entrada' },
  { value: 'saida', label: '↓ Saída' },
  { value: 'planejado', label: '⏳ Planejado' },
]

const STATUS = [
  { value: 'pendente', label: 'Pendente' },
  { value: 'pago', label: 'Pago' },
]

const FREQUENCIAS = [
  { value: 'mensal', label: 'Mensal' },
  { value: 'quinzenal', label: 'Quinzenal' },
  { value: 'semanal', label: 'Semanal' },
]

const FINS_RECORRENCIA = [
  { value: 'nunca', label: 'Nunca' },
  { value: 'ocorrencias', label: 'Após N ocorrências' },
  { value: 'data', label: 'Em uma data' },
]

const paraOpcoes = (valores: string[]) => valores.map((valor) => ({ value: valor, label: valor }))

function estadoInicial(initial: Lancamento | undefined, dataPadrao: string): NovoLancamento {
  return {
    descricao: initial?.descricao ?? '',
    tipo: initial?.tipo ?? 'entrada',
    valor: initial?.valor ?? 0,
    data: initial?.data ?? dataPadrao,
    categoria: initial?.categoria ?? CATEGORIAS_RECEITA[0],
    projeto: initial?.projeto ?? PROJETOS[0],
    conta: initial?.conta ?? CONTAS[0],
    parceiro: initial?.parceiro,
    anexos: initial?.anexos ?? [],
    recorrente: initial?.recorrente ?? false,
    frequencia: initial?.frequencia ?? 'mensal',
    fimRecorrencia: initial?.fimRecorrencia ?? { modo: 'nunca' },
    status: initial?.status ?? 'pendente',
  }
}

/** Formulário de lançamento. Só monta o dado e devolve; quem salva é a página. */
function LancamentoForm({ initial, dataPadrao, onSubmit, onCancel, loading = false }: LancamentoFormProps) {
  const [form, setForm] = useState<NovoLancamento>(() => estadoInicial(initial, dataPadrao))
  const [erros, setErros] = useState<{ descricao?: string; valor?: string; data?: string }>({})

  const categorias = form.tipo === 'entrada' ? CATEGORIAS_RECEITA : CATEGORIAS_DESPESA

  const alterar = <Campo extends keyof NovoLancamento>(campo: Campo, valor: NovoLancamento[Campo]) => {
    setForm((atual) => ({ ...atual, [campo]: valor }))
  }

  const alterarTipo = (tipo: string) => {
    const proximasCategorias = tipo === 'entrada' ? CATEGORIAS_RECEITA : CATEGORIAS_DESPESA
    setForm((atual) => ({
      ...atual,
      tipo: tipo as TipoLancamento,
      categoria: proximasCategorias.includes(atual.categoria) ? atual.categoria : proximasCategorias[0],
    }))
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const novosErros: typeof erros = {}
    if (!form.descricao.trim()) novosErros.descricao = 'Adicione uma descrição.'
    if (!form.valor) novosErros.valor = 'Informe um valor maior que zero.'
    if (!form.data) novosErros.data = 'Informe a data.'

    setErros(novosErros)
    if (Object.keys(novosErros).length > 0) return

    onSubmit({ ...form, descricao: form.descricao.trim() })
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-2">
      <SegmentedControl
        name="tipo"
        label="Tipo"
        options={TIPOS}
        value={form.tipo}
        color="secondary"
        onChange={alterarTipo}
      />

      <TextField
        label="Descrição"
        name="descricao"
        placeholder="Ex: Doação mensal — Parceiro A"
        value={form.descricao}
        error={erros.descricao}
        onChange={(event) => alterar('descricao', event.target.value)}
      />

      <div className="grid gap-2 sm:grid-cols-2">
        <CurrencyField
          label="Valor"
          name="valor"
          value={form.valor}
          error={erros.valor}
          onChange={(valor) => alterar('valor', valor)}
        />
        <DateField
          label="Data"
          name="data"
          value={form.data}
          error={erros.data}
          onChange={(data) => alterar('data', data)}
        />
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <Select
          label="Categoria"
          name="categoria"
          options={paraOpcoes(categorias)}
          value={form.categoria}
          onChange={(event) => alterar('categoria', event.target.value)}
        />
        <Select
          label="Projeto"
          name="projeto"
          options={paraOpcoes(PROJETOS)}
          value={form.projeto}
          onChange={(event) => alterar('projeto', event.target.value)}
        />
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <Select
          label="Conta / Caixa"
          name="conta"
          options={paraOpcoes(CONTAS)}
          value={form.conta}
          onChange={(event) => alterar('conta', event.target.value)}
        />
        <Select
          label="Status"
          name="status"
          options={STATUS}
          value={form.status}
          onChange={(event) => alterar('status', event.target.value as StatusLancamento)}
        />
      </div>

      <Select
        label="Doador / Parceiro"
        name="parceiro"
        placeholder="Nenhum"
        options={paraOpcoes(PARCEIROS)}
        value={form.parceiro ?? ''}
        onChange={(event) => alterar('parceiro', event.target.value || undefined)}
      />

      <FileInput
        label="Anexos"
        name="anexos"
        files={form.anexos}
        hint="Nota fiscal, comprovante ou contrato."
        onAdd={(arquivos) =>
          alterar('anexos', [...form.anexos, ...Array.from(arquivos).map((arquivo) => arquivo.name)])
        }
        onRemove={(nome) => alterar('anexos', form.anexos.filter((anexo) => anexo !== nome))}
      />

      <div className="rounded-box border border-base-300 bg-base-300/40 p-4">
        <Switch
          label="Transação recorrente"
          name="recorrente"
          color="secondary"
          hint="Gera pendências automaticamente."
          checked={form.recorrente}
          onChange={(event) => alterar('recorrente', event.target.checked)}
        />

        {form.recorrente && (
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <Select
              label="Frequência"
              name="frequencia"
              options={FREQUENCIAS}
              value={form.frequencia ?? 'mensal'}
              onChange={(event) => alterar('frequencia', event.target.value as Frequencia)}
            />
            <Select
              label="Termina"
              name="fim-recorrencia"
              options={FINS_RECORRENCIA}
              value={form.fimRecorrencia?.modo ?? 'nunca'}
              onChange={(event) =>
                alterar('fimRecorrencia', {
                  modo: event.target.value as 'nunca' | 'ocorrencias' | 'data',
                  valor: undefined,
                })
              }
            />
            {form.fimRecorrencia?.modo === 'ocorrencias' && (
              <TextField
                label="Ocorrências"
                name="ocorrencias"
                type="number"
                min={1}
                value={form.fimRecorrencia.valor ?? ''}
                onChange={(event) =>
                  alterar('fimRecorrencia', { modo: 'ocorrencias', valor: event.target.value })
                }
              />
            )}
            {form.fimRecorrencia?.modo === 'data' && (
              <DateField
                label="Data final"
                name="data-final"
                value={form.fimRecorrencia.valor ?? ''}
                onChange={(data) => alterar('fimRecorrencia', { modo: 'data', valor: data })}
              />
            )}
          </div>
        )}
      </div>

      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" color="secondary" loading={loading}>
          Salvar
        </Button>
      </div>
    </form>
  )
}

export default LancamentoForm
