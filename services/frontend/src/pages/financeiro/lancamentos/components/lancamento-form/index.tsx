import { useState } from 'react'
import type { FormEvent } from 'react'
import type {
  Frequencia,
  Lancamento,
  NovoLancamento,
  StatusLancamento,
  TipoLancamento,
} from '../../../../../api/services/financeiro/lancamentos/types.ts'
import type {
  Categoria,
  Referencia,
  Referencias,
} from '../../../../../api/services/financeiro/referencias/types.ts'
import Button from '../../../../../components/buttons/button/index.tsx'
import CurrencyField from '../../../../../components/inputs/currency-field/index.tsx'
import DateField from '../../../../../components/inputs/date-field/index.tsx'
import FileInput from '../../../../../components/inputs/file-input/index.tsx'
import SegmentedControl from '../../../../../components/inputs/segmented-control/index.tsx'
import Select from '../../../../../components/inputs/select/index.tsx'
import Switch from '../../../../../components/inputs/switch/index.tsx'
import TextField from '../../../../../components/inputs/text-field/index.tsx'
import { useAnexos } from './use-anexos.ts'

export type LancamentoFormProps = {
  initial?: Lancamento
  /** Categorias, projetos, contas e parceiros que os selects oferecem. */
  referencias: Referencias
  /** Data sugerida ao criar: o dia de hoje, ou o início do mês que está aberto. */
  dataPadrao: string
  /** `arquivos` só vem ao criar: são os anexos escolhidos, para enviar depois que o lançamento existir. */
  onSubmit: (dados: NovoLancamento, arquivos: File[]) => void
  onCancel: () => void
  loading?: boolean
  /** Erro da última tentativa de salvar (ex.: o backend recusou algum campo). */
  error?: string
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

const paraOpcoes = (itens: Referencia[]) => itens.map((item) => ({ value: String(item.id), label: item.nome }))

/** Entrada usa categoria de receita; saída e planejado, de despesa. */
function categoriasDoTipo(categorias: Categoria[], tipo: TipoLancamento): Categoria[] {
  const tipoDaCategoria = tipo === 'entrada' ? 'receita' : 'despesa'

  return categorias.filter((categoria) => categoria.tipo === tipoDaCategoria)
}

function estadoInicial(
  initial: Lancamento | undefined,
  dataPadrao: string,
  referencias: Referencias,
): NovoLancamento {
  const tipo = initial?.tipo ?? 'entrada'

  return {
    descricao: initial?.descricao ?? '',
    tipo,
    valor: initial?.valor ?? 0,
    data: initial?.data ?? dataPadrao,
    categoriaId: initial?.categoriaId ?? categoriasDoTipo(referencias.categorias, tipo)[0]?.id ?? 0,
    projetoId: initial?.projetoId ?? referencias.projetos[0]?.id ?? 0,
    contaId: initial?.contaId ?? referencias.contas[0]?.id ?? 0,
    parceiroId: initial?.parceiroId,
    recorrente: initial?.recorrente ?? false,
    frequencia: initial?.frequencia ?? 'mensal',
    fimRecorrencia: initial?.fimRecorrencia ?? { modo: 'nunca' },
    status: initial?.status ?? 'pendente',
  }
}

/**
 * Formulário de lançamento. Monta o dado e devolve; quem salva é a página.
 * A exceção são os anexos de um lançamento que já existe: sobem e saem na hora (veja `use-anexos.ts`).
 */
function LancamentoForm({
  initial,
  referencias,
  dataPadrao,
  onSubmit,
  onCancel,
  loading = false,
  error,
}: LancamentoFormProps) {
  const [form, setForm] = useState<NovoLancamento>(() => estadoInicial(initial, dataPadrao, referencias))
  const [erros, setErros] = useState<{ descricao?: string; valor?: string; data?: string }>({})
  const anexos = useAnexos(initial)

  const categorias = categoriasDoTipo(referencias.categorias, form.tipo)

  const alterar = <Campo extends keyof NovoLancamento>(campo: Campo, valor: NovoLancamento[Campo]) => {
    setForm((atual) => ({ ...atual, [campo]: valor }))
  }

  const alterarTipo = (valor: string) => {
    const tipo = valor as TipoLancamento
    const proximasCategorias = categoriasDoTipo(referencias.categorias, tipo)
    setForm((atual) => ({
      ...atual,
      tipo,
      categoriaId: proximasCategorias.some((categoria) => categoria.id === atual.categoriaId)
        ? atual.categoriaId
        : (proximasCategorias[0]?.id ?? 0),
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

    onSubmit({ ...form, descricao: form.descricao.trim() }, anexos.naFila)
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
          value={String(form.categoriaId)}
          onChange={(event) => alterar('categoriaId', Number(event.target.value))}
        />
        <Select
          label="Projeto"
          name="projeto"
          options={paraOpcoes(referencias.projetos)}
          value={String(form.projetoId)}
          onChange={(event) => alterar('projetoId', Number(event.target.value))}
        />
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <Select
          label="Conta / Caixa"
          name="conta"
          options={paraOpcoes(referencias.contas)}
          value={String(form.contaId)}
          onChange={(event) => alterar('contaId', Number(event.target.value))}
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
        options={paraOpcoes(referencias.parceiros)}
        value={form.parceiroId === undefined ? '' : String(form.parceiroId)}
        onChange={(event) => alterar('parceiroId', event.target.value ? Number(event.target.value) : undefined)}
      />

      <FileInput
        label="Anexos"
        name="anexos"
        accept=".pdf,.png,.jpg,.jpeg"
        files={anexos.itens.map((item) => ({
          id: item.chave,
          name: item.nome,
          href: item.url,
          status: item.estado === 'enviando' ? 'uploading' : item.estado === 'erro' ? 'error' : undefined,
          message: item.mensagem,
        }))}
        hint={
          initial
            ? 'Nota fiscal, comprovante ou contrato (PDF, PNG ou JPG). Anexar e remover valem na hora.'
            : 'Nota fiscal, comprovante ou contrato (PDF, PNG ou JPG). Enviados ao salvar.'
        }
        onAdd={anexos.adicionar}
        onRemove={(chave) => void anexos.remover(chave)}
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

      {error && (
        <p role="alert" className="mt-2 rounded-field border border-error/40 bg-error/10 px-3 py-2 text-sm text-error">
          Não foi possível salvar: {error}
        </p>
      )}

      <div className="mt-4 flex justify-end gap-2">
        {/* Sem `type`, um botão dentro de <form> é de envio: cancelar tentaria salvar. */}
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" color="secondary" loading={loading} disabled={anexos.ocupado}>
          Salvar
        </Button>
      </div>
    </form>
  )
}

export default LancamentoForm
