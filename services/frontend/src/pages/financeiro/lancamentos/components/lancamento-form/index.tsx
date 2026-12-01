import { useEffect, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import type {
  Frequencia,
  Lancamento,
  NovoLancamento,
  StatusLancamento,
  TipoLancamento,
} from '../../../../../api/services/financeiro/lancamentos/types.ts'
import type {
  Categoria,
  ContaDeReferencia,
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
import { useNovaCategoria } from './use-nova-categoria.ts'

export type LancamentoFormProps = {
  initial?: Lancamento
  /** Categorias, projetos, contas e parceiros que os selects oferecem. */
  referencias: Referencias
  /** Parceiro já escolhido ao abrir o formulário (ex.: a partir da tela de Parceiros). */
  parceiroIdInicial?: number
  /** Data sugerida ao criar: o dia de hoje, ou o início do mês que está aberto. */
  dataPadrao: string
  /** `arquivos` só vem ao criar: são os anexos escolhidos, para enviar depois que o lançamento existir. */
  onSubmit: (dados: NovoLancamento, arquivos: File[]) => void
  onCancel: () => void
  loading?: boolean
  /** Erro da última tentativa de salvar (ex.: o backend recusou algum campo). */
  error?: string
  /**
   * Avisa quando um anexo começa ou termina de subir ou sair (só ao editar, quando valem na
   * hora), para quem abriu o formulário não deixar fechar no meio.
   */
  onOcupadoChange?: (ocupado: boolean) => void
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

/** Valor da opção extra do select de categoria, que abre o cadastro na hora. */
const NOVA_CATEGORIA = 'nova'

const paraOpcoes = (itens: Referencia[]) => itens.map((item) => ({ value: String(item.id), label: item.nome }))

/** Entrada usa categoria de receita; saída e planejado, de despesa. */
function categoriasDoTipo(categorias: Categoria[], tipo: TipoLancamento): Categoria[] {
  const tipoDaCategoria = tipo === 'entrada' ? 'receita' : 'despesa'

  return categorias.filter((categoria) => categoria.tipo === tipoDaCategoria)
}

/** Todo lançamento usa uma conta do próprio projeto: o backend recusa as de outro (`422`). */
function contasDoProjeto(contas: ContaDeReferencia[], projetoId: number): ContaDeReferencia[] {
  return contas.filter((conta) => conta.projetoId === projetoId)
}

function estadoInicial(
  initial: Lancamento | undefined,
  dataPadrao: string,
  referencias: Referencias,
  parceiroIdInicial?: number,
): NovoLancamento {
  const tipo = initial?.tipo ?? 'entrada'
  const projetoId = initial?.projetoId ?? referencias.projetos[0]?.id ?? 0

  return {
    descricao: initial?.descricao ?? '',
    tipo,
    valor: initial?.valor ?? 0,
    data: initial?.data ?? dataPadrao,
    categoriaId: initial?.categoriaId ?? categoriasDoTipo(referencias.categorias, tipo)[0]?.id ?? 0,
    projetoId,
    contaId: initial?.contaId ?? contasDoProjeto(referencias.contas, projetoId)[0]?.id ?? 0,
    parceiroId: initial?.parceiroId ?? parceiroIdInicial,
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
  parceiroIdInicial,
  dataPadrao,
  onSubmit,
  onCancel,
  loading = false,
  error,
  onOcupadoChange,
}: LancamentoFormProps) {
  const [form, setForm] = useState<NovoLancamento>(() =>
    estadoInicial(initial, dataPadrao, referencias, parceiroIdInicial),
  )
  const [erros, setErros] = useState<{
    descricao?: string
    valor?: string
    data?: string
    categoria?: string
    conta?: string
  }>({})
  const anexos = useAnexos(initial)
  useEffect(() => onOcupadoChange?.(anexos.ocupado), [anexos.ocupado, onOcupadoChange])
  const novaCategoria = useNovaCategoria((categoria) => {
    setForm((atual) => ({ ...atual, categoriaId: categoria.id }))
    setErros((atuais) => ({ ...atuais, categoria: undefined }))
  })

  const categorias = categoriasDoTipo(referencias.categorias, form.tipo)
  const contas = contasDoProjeto(referencias.contas, form.projetoId)
  const tipoDaCategoria = form.tipo === 'entrada' ? 'receita' : 'despesa'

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

  // A conta acompanha o projeto: se a escolhida é de outro, passa para a primeira do projeto novo.
  const alterarProjeto = (valor: string) => {
    const projetoId = Number(valor)
    const proximasContas = contasDoProjeto(referencias.contas, projetoId)
    setForm((atual) => ({
      ...atual,
      projetoId,
      contaId: proximasContas.some((conta) => conta.id === atual.contaId)
        ? atual.contaId
        : (proximasContas[0]?.id ?? 0),
    }))
    setErros((atuais) => ({ ...atuais, conta: undefined }))
  }

  const alterarCategoria = (valor: string) => {
    if (valor === NOVA_CATEGORIA) novaCategoria.abrir()
    else alterar('categoriaId', Number(valor))
  }

  // Dentro do <form>, Enter enviaria o lançamento e Esc fecharia o modal: aqui valem só para a categoria.
  const teclaNaNovaCategoria = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      novaCategoria.salvar(tipoDaCategoria)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      novaCategoria.fechar()
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const novosErros: typeof erros = {}
    if (!form.descricao.trim()) novosErros.descricao = 'Adicione uma descrição.'
    if (!form.valor) novosErros.valor = 'Informe um valor maior que zero.'
    if (!form.data) novosErros.data = 'Informe a data.'
    if (!categorias.some((categoria) => categoria.id === form.categoriaId)) novosErros.categoria = 'Escolha uma categoria.'
    if (!contas.some((conta) => conta.id === form.contaId)) novosErros.conta = 'Escolha uma conta deste projeto.'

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
        maxLength={200}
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
        {novaCategoria.aberto ? (
          <div>
            <TextField
              label="Nova categoria"
              name="nova-categoria"
              placeholder="Ex: Transporte"
              autoFocus
              value={novaCategoria.nome}
              error={novaCategoria.erro}
              hint={`Entra como categoria de ${tipoDaCategoria}.`}
              onChange={(event) => novaCategoria.alterarNome(event.target.value)}
              onKeyDown={teclaNaNovaCategoria}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={novaCategoria.fechar}>
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                color="secondary"
                loading={novaCategoria.salvando}
                onClick={() => novaCategoria.salvar(tipoDaCategoria)}
              >
                Cadastrar
              </Button>
            </div>
          </div>
        ) : (
          <Select
            label="Categoria"
            name="categoria"
            placeholder={categorias.length === 0 ? 'Nenhuma categoria' : undefined}
            options={[...paraOpcoes(categorias), { value: NOVA_CATEGORIA, label: '+ Cadastrar nova categoria' }]}
            value={categorias.length === 0 ? '' : String(form.categoriaId)}
            error={erros.categoria}
            onChange={(event) => alterarCategoria(event.target.value)}
          />
        )}
        <Select
          label="Projeto"
          name="projeto"
          options={paraOpcoes(referencias.projetos)}
          value={String(form.projetoId)}
          onChange={(event) => alterarProjeto(event.target.value)}
        />
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <Select
          label="Conta / Caixa"
          name="conta"
          placeholder={contas.length === 0 ? 'Nenhuma conta neste projeto' : undefined}
          options={paraOpcoes(contas)}
          value={contas.length === 0 ? '' : String(form.contaId)}
          error={erros.conta}
          onChange={(event) => {
            alterar('contaId', Number(event.target.value))
            setErros((atuais) => ({ ...atuais, conta: undefined }))
          }}
          hint={
            contas.length === 0 && !erros.conta
              ? 'Este projeto ainda não tem conta: cadastre em Financeiro → Contas.'
              : undefined
          }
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
        {/* Fechar no meio de um salvamento ou de um anexo subindo perderia o resultado dele. */}
        <Button type="button" variant="ghost" onClick={onCancel} disabled={loading || anexos.ocupado}>
          Cancelar
        </Button>
        {/* Com o cadastro de categoria aberto, salvar levaria a categoria anterior. */}
        <Button type="submit" color="secondary" loading={loading} disabled={anexos.ocupado || novaCategoria.aberto}>
          Salvar
        </Button>
      </div>
    </form>
  )
}

export default LancamentoForm
