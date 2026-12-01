import { useMutation, useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { mensagemDeErro } from '../../../api/client/index.ts'
import { lancamentosQueryOptions } from '../../../api/services/financeiro/lancamentos/listar-lancamentos.ts'
import type {
  FiltrosLancamentos,
  Lancamento,
  StatusLancamento,
  TipoLancamento,
} from '../../../api/services/financeiro/lancamentos/types.ts'
import { exportarRelatorio } from '../../../api/services/financeiro/relatorios/exportar-relatorio.ts'
import type { ColunaDeRelatorio, FormatoDeRelatorio } from '../../../api/services/financeiro/relatorios/types.ts'
import { useToast } from '../../../components/feedback/toast/toast-context.ts'
import { PageHeader } from '../../../components/layout/page-header'
import { baixarArquivo } from '../../../lib/baixar-arquivo.ts'
import {
  brParaIso,
  formatarMoeda,
  isoParaBR,
  mesDaData,
  mesPorExtensoDoMes,
  periodoDoMes,
} from '../../../lib/format.ts'
import { ComHoje } from '../com-hoje.tsx'
import { useReferencias } from '../use-referencias.ts'

type Opcao<T> = { valor: T; rotulo: string }

const TIPOS: Opcao<TipoLancamento>[] = [
  { valor: 'entrada', rotulo: 'Entrada' },
  { valor: 'saida', rotulo: 'Saída' },
  { valor: 'planejado', rotulo: 'Planejado' },
]
const STATUS: Opcao<StatusLancamento>[] = [
  { valor: 'pago', rotulo: 'Pago' },
  { valor: 'pendente', rotulo: 'Pendente' },
  { valor: 'cancelado', rotulo: 'Cancelado' },
]

const ROTULOS_POR_TIPO = Object.fromEntries(TIPOS.map((tipo) => [tipo.valor, tipo.rotulo])) as Record<
  TipoLancamento,
  string
>
const ROTULOS_POR_STATUS = Object.fromEntries(STATUS.map((status) => [status.valor, status.rotulo])) as Record<
  StatusLancamento,
  string
>
const ROTULOS_POR_FREQUENCIA = { mensal: 'Mensal', quinzenal: 'Quinzenal', semanal: 'Semanal' } as const

type Coluna = { chave: ColunaDeRelatorio; nome: string; ativa: boolean }

const COLUNAS_INICIAIS: Coluna[] = [
  { chave: 'data', nome: 'Data', ativa: true },
  { chave: 'descricao', nome: 'Descrição', ativa: true },
  { chave: 'tipo', nome: 'Tipo', ativa: true },
  { chave: 'valor', nome: 'Valor', ativa: true },
  { chave: 'categoria', nome: 'Categoria', ativa: true },
  { chave: 'projeto', nome: 'Projeto', ativa: true },
  { chave: 'conta', nome: 'Conta', ativa: false },
  { chave: 'parceiro', nome: 'Parceiro', ativa: false },
  { chave: 'status', nome: 'Status', ativa: true },
  { chave: 'anexos', nome: 'Anexos', ativa: false },
  { chave: 'recorrencia', nome: 'Recorrência', ativa: false },
]

const FORMATOS: { id: FormatoDeRelatorio | 'pdf'; rotulo: string; disponivel: boolean }[] = [
  { id: 'csv', rotulo: 'CSV', disponivel: true },
  { id: 'xlsx', rotulo: '.xlsx', disponivel: true },
  { id: 'pdf', rotulo: 'PDF', disponivel: false },
]

const LIMITE_DA_PREVIA = 5

const PASSOS_EXPORTAR = ['Critérios', 'Colunas', 'Formato']

// Converte "dd/mm/aaaa" em Date; devolve null se o texto não for uma data válida.
function lerData(texto: string): Date | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim())
  if (!m) return null
  const [, dia, mes, ano] = m
  const data = new Date(Number(ano), Number(mes) - 1, Number(dia))
  const confere =
    data.getFullYear() === Number(ano) && data.getMonth() === Number(mes) - 1 && data.getDate() === Number(dia)
  return confere ? data : null
}

function alternar<T>(lista: T[], item: T) {
  return lista.includes(item) ? lista.filter((i) => i !== item) : [...lista, item]
}

/** O valor de uma célula da prévia, como o arquivo exportado mostraria. */
function celula(lancamento: Lancamento, coluna: ColunaDeRelatorio): string {
  switch (coluna) {
    case 'data':
      return isoParaBR(lancamento.data)
    case 'descricao':
      return lancamento.descricao
    case 'tipo':
      return ROTULOS_POR_TIPO[lancamento.tipo]
    case 'valor':
      return formatarMoeda(lancamento.valor)
    case 'categoria':
      return lancamento.categoria
    case 'projeto':
      return lancamento.projeto
    case 'conta':
      return lancamento.conta
    case 'parceiro':
      return lancamento.parceiro || '—'
    case 'status':
      return ROTULOS_POR_STATUS[lancamento.status]
    case 'anexos':
      return String(lancamento.anexos.length)
    case 'recorrencia':
      return lancamento.frequencia ? ROTULOS_POR_FREQUENCIA[lancamento.frequencia] : 'Não'
  }
}

function Passos({ passos, atual }: { passos: string[]; atual: number }) {
  return (
    <div className="flex items-center gap-4 px-8 py-4 border-y border-base-300/60">
      {passos.map((passo, i) => {
        const ativo = i === atual
        const feito = i < atual
        return (
          <div key={passo} className="flex items-center gap-2">
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                ativo
                  ? 'bg-secondary text-secondary-content'
                  : feito
                    ? 'bg-secondary/30 text-secondary'
                    : 'bg-base-300/60 text-base-content/40'
              }`}
            >
              {i + 1}
            </span>
            <span
              className={`text-sm font-medium ${
                ativo ? 'text-secondary' : feito ? 'text-secondary/60' : 'text-base-content/40'
              }`}
            >
              {passo}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function MensagemDeErro({ texto }: { texto?: string }) {
  if (!texto) return null
  return (
    <p role="alert" className="text-sm text-error">
      {texto}
    </p>
  )
}

function Chip({ label, selecionado, onClick }: { label: string; selecionado: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-5 py-2 text-sm font-medium transition-colors ${
        selecionado
          ? 'bg-secondary text-secondary-content'
          : 'bg-base-300/60 text-base-content/70 hover:bg-base-300'
      }`}
    >
      {label}
    </button>
  )
}

function GrupoDeChips<T extends string | number>({
  titulo,
  itens,
  selecionados,
  onToggle,
  carregando = false,
}: {
  titulo: string
  itens: Opcao<T>[]
  selecionados: T[]
  onToggle: (item: T) => void
  carregando?: boolean
}) {
  return (
    <div className="space-y-3">
      <h3 className="text-xs font-semibold uppercase tracking-widest text-base-content/50">{titulo}</h3>
      <div className="flex flex-wrap gap-2">
        {carregando && <span className="text-sm text-base-content/50">Carregando…</span>}
        {itens.map((item) => (
          <Chip
            key={item.valor}
            label={item.rotulo}
            selecionado={selecionados.includes(item.valor)}
            onClick={() => onToggle(item.valor)}
          />
        ))}
      </div>
    </div>
  )
}

function CampoData({
  rotulo,
  valor,
  onChange,
  invalido,
}: {
  rotulo: string
  valor: string
  onChange: (valor: string) => void
  invalido: boolean
}) {
  return (
    <label className="flex-1 space-y-2">
      <span className="text-xs font-semibold uppercase tracking-widest text-base-content/50">{rotulo}</span>
      <input
        type="text"
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        placeholder="dd/mm/aaaa"
        className={`input input-bordered w-full rounded-xl bg-base-300/40 ${invalido ? 'input-error' : ''}`}
      />
    </label>
  )
}

type FinanceiroRelatoriosProps = {
  /** Data de hoje (ISO) segundo o backend: o período começa no mês dela. */
  hoje: string
}

export function FinanceiroRelatorios({ hoje }: FinanceiroRelatoriosProps) {
  const { showToast } = useToast()
  const [passo, setPasso] = useState(0)
  // O relatório abre no mês de hoje, como a Visão geral e os Lançamentos.
  const [de, setDe] = useState(() => isoParaBR(periodoDoMes(mesDaData(hoje)).inicio))
  const [ate, setAte] = useState(() => isoParaBR(periodoDoMes(mesDaData(hoje)).fim))
  const [projetos, setProjetos] = useState<number[]>([])
  const [categorias, setCategorias] = useState<number[]>([])
  const [tipos, setTipos] = useState<TipoLancamento[]>([])
  const [status, setStatus] = useState<StatusLancamento[]>(['pago'])
  const [colunas, setColunas] = useState<Coluna[]>(COLUNAS_INICIAIS)
  const [incluirTotais, setIncluirTotais] = useState(true)
  const [formato, setFormato] = useState<FormatoDeRelatorio>('csv')
  const [erroExportar, setErroExportar] = useState<string>()

  // Projetos e categorias vêm da API: o filtro manda ids.
  const referencias = useReferencias()
  const opcoesDeProjeto = (referencias.projetos ?? []).map((p) => ({ valor: p.id, rotulo: p.nome }))
  const opcoesDeCategoria = (referencias.categorias ?? []).map((c) => ({ valor: c.id, rotulo: c.nome }))
  const carregandoReferencias = !referencias.erro && (!referencias.projetos || !referencias.categorias)

  const dataDe = lerData(de)
  const dataAte = lerData(ate)

  const colunasAtivas = colunas.filter((c) => c.ativa)

  // A prévia usa a mesma busca dos lançamentos, com os filtros da tela.
  const filtrosDaPrevia: FiltrosLancamentos = useMemo(
    () => ({
      de: dataDe ? brParaIso(de) : undefined,
      ate: dataAte ? brParaIso(ate) : undefined,
      projetoIds: projetos,
      categoriaIds: categorias,
      tipos,
      status,
    }),
    [dataDe, dataAte, de, ate, projetos, categorias, tipos, status],
  )

  const previa = useQuery({
    ...lancamentosQueryOptions(filtrosDaPrevia),
    enabled: passo === 2 && Boolean(dataDe && dataAte),
  })
  const lancamentosDaPrevia = previa.data?.lancamentos ?? []
  const totalDaPrevia = previa.data?.total ?? 0
  const somarDaPrevia = (entrada: boolean) =>
    lancamentosDaPrevia
      .filter((lancamento) => (lancamento.tipo === 'entrada') === entrada)
      .reduce((soma, lancamento) => soma + lancamento.valor, 0)

  const exportar = useMutation({
    mutationFn: exportarRelatorio,
    onSuccess: ({ blob, nome }) => {
      baixarArquivo(blob, nome)
      showToast(`Relatório gerado: ${nome}`)
    },
    onError: (erro) => showToast(mensagemDeErro(erro), 'error'),
  })

  const alternarColuna = (nome: string) =>
    setColunas((l) => l.map((c) => (c.nome === nome ? { ...c, ativa: !c.ativa } : c)))

  const moverColuna = (indice: number, delta: -1 | 1) =>
    setColunas((l) => {
      const destino = indice + delta
      if (destino < 0 || destino >= l.length) return l
      const copia = [...l]
      ;[copia[indice], copia[destino]] = [copia[destino], copia[indice]]
      return copia
    })

  const aoExportar = () => {
    if (!dataDe || !dataAte) return
    exportar.mutate({
      formato,
      de: brParaIso(de),
      ate: brParaIso(ate),
      projetoIds: projetos,
      categoriaIds: categorias,
      tipos,
      status,
      colunas: colunasAtivas.map((c) => c.chave),
      incluirTotais,
    })
  }

  const avancarCriterios = () => {
    if (!dataDe || !dataAte) {
      setErroExportar('Informe as datas no formato dd/mm/aaaa.')
      return
    }
    if (dataDe > dataAte) {
      setErroExportar('A data inicial não pode ser maior que a final.')
      return
    }
    setErroExportar(undefined)
    setPasso(1)
  }

  const avancarColunas = () => {
    if (colunasAtivas.length === 0) {
      setErroExportar('Selecione pelo menos uma coluna.')
      return
    }
    setErroExportar(undefined)
    setPasso(2)
  }

  const voltar = () => {
    setErroExportar(undefined)
    setPasso((p) => Math.max(0, p - 1))
  }

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-10">
      <PageHeader title="Relatórios" subtitle={mesPorExtensoDoMes(mesDaData(hoje))} />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 items-start">
        {/* Exportar Relatório */}
        <section className="rounded-3xl border border-base-300 bg-base-200 overflow-hidden">
          <header className="px-8 pt-8 pb-6">
            <h2 className="text-2xl font-serif">Exportar Relatório</h2>
            <p className="text-sm text-base-content/50">Configure e exporte os lançamentos</p>
          </header>

          <Passos passos={PASSOS_EXPORTAR} atual={passo} />

          {passo === 0 && (
            <div className="p-8 space-y-8">
              <div className="flex gap-4">
                <CampoData rotulo="De" valor={de} onChange={setDe} invalido={!!erroExportar && !dataDe} />
                <CampoData rotulo="Até" valor={ate} onChange={setAte} invalido={!!erroExportar && !dataAte} />
              </div>

              <GrupoDeChips
                titulo="Projetos"
                itens={opcoesDeProjeto}
                selecionados={projetos}
                carregando={carregandoReferencias}
                onToggle={(i) => setProjetos((l) => alternar(l, i))}
              />
              <GrupoDeChips
                titulo="Categorias"
                itens={opcoesDeCategoria}
                selecionados={categorias}
                carregando={carregandoReferencias}
                onToggle={(i) => setCategorias((l) => alternar(l, i))}
              />
              {referencias.erro && (
                <p role="alert" className="text-sm text-error">
                  Não foi possível carregar projetos e categorias.{' '}
                  <button type="button" className="link" onClick={referencias.tentarDeNovo}>
                    Tentar de novo
                  </button>
                </p>
              )}
              <GrupoDeChips
                titulo="Tipo"
                itens={TIPOS}
                selecionados={tipos}
                onToggle={(i) => setTipos((l) => alternar(l, i))}
              />
              <GrupoDeChips
                titulo="Status"
                itens={STATUS}
                selecionados={status}
                onToggle={(i) => setStatus((l) => alternar(l, i))}
              />

              <MensagemDeErro texto={erroExportar} />

              <button
                type="button"
                onClick={avancarCriterios}
                className="btn btn-secondary text-secondary-content w-full rounded-xl"
              >
                Próximo →
              </button>
            </div>
          )}

          {passo === 1 && (
            <div className="p-8 space-y-4">
              <p className="text-sm text-base-content/50">Selecione e ordene as colunas do relatório</p>

              <ul className="space-y-2">
                {colunas.map((coluna, i) => (
                  <li key={coluna.nome} className="flex items-center gap-3 rounded-xl bg-base-300/40 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={coluna.ativa}
                      onChange={() => alternarColuna(coluna.nome)}
                      className="checkbox checkbox-secondary checkbox-sm"
                    />
                    <span className="flex-1 font-medium">{coluna.nome}</span>
                    <button
                      type="button"
                      aria-label={`Subir ${coluna.nome}`}
                      disabled={i === 0}
                      onClick={() => moverColuna(i, -1)}
                      className="px-2 text-base-content/60 hover:text-secondary disabled:opacity-30 disabled:hover:text-base-content/60"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      aria-label={`Descer ${coluna.nome}`}
                      disabled={i === colunas.length - 1}
                      onClick={() => moverColuna(i, 1)}
                      className="px-2 text-base-content/60 hover:text-secondary disabled:opacity-30 disabled:hover:text-base-content/60"
                    >
                      ↓
                    </button>
                  </li>
                ))}
              </ul>

              <label className="flex items-center gap-2 text-sm text-base-content/70">
                <input
                  type="checkbox"
                  checked={incluirTotais}
                  onChange={(e) => setIncluirTotais(e.target.checked)}
                  className="checkbox checkbox-secondary checkbox-xs"
                />
                Incluir totais por categoria e projeto no final
              </label>

              <MensagemDeErro texto={erroExportar} />

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={voltar}
                  className="btn btn-outline border-base-300 flex-1 rounded-xl"
                >
                  ← Voltar
                </button>
                <button
                  type="button"
                  onClick={avancarColunas}
                  className="btn btn-secondary text-secondary-content flex-1 rounded-xl"
                >
                  Próximo →
                </button>
              </div>
            </div>
          )}

          {passo === 2 && (
            <div className="p-8 space-y-6">
              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-widest text-base-content/50">Formato</h3>
                <div className="grid grid-cols-3 gap-3">
                  {FORMATOS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      disabled={!f.disponivel}
                      title={f.disponivel ? undefined : 'Em breve'}
                      onClick={() => {
                        if (f.id !== 'pdf') setFormato(f.id)
                      }}
                      className={`btn rounded-xl ${
                        formato === f.id
                          ? 'btn-secondary text-secondary-content'
                          : 'btn-outline border-base-300 text-base-content/60'
                      }`}
                    >
                      {f.rotulo}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-medium text-base-content/50">
                  {previa.isPending
                    ? 'Carregando prévia…'
                    : `Prévia (${Math.min(LIMITE_DA_PREVIA, totalDaPrevia)} de ${totalDaPrevia} lançamentos · entradas ${formatarMoeda(somarDaPrevia(true))} · saídas ${formatarMoeda(somarDaPrevia(false))})`}
                </h3>

                {previa.isError ? (
                  <p role="alert" className="text-sm text-error">
                    {mensagemDeErro(previa.error)}{' '}
                    <button type="button" className="link" onClick={() => void previa.refetch()}>
                      Tentar de novo
                    </button>
                  </p>
                ) : totalDaPrevia === 0 && !previa.isPending ? (
                  <p className="text-sm text-base-content/50">Nenhum lançamento encontrado com esses filtros.</p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-base-300">
                    <table className="table table-sm w-full whitespace-nowrap">
                      <thead>
                        <tr>
                          {colunasAtivas.map((c) => (
                            <th key={c.chave} className="text-base-content/50">
                              {c.nome}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {lancamentosDaPrevia.slice(0, LIMITE_DA_PREVIA).map((lancamento) => (
                          <tr key={lancamento.id}>
                            {colunasAtivas.map((c) => (
                              <td key={c.chave}>{celula(lancamento, c.chave)}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={voltar}
                  className="btn btn-outline border-base-300 rounded-xl"
                >
                  ← Voltar
                </button>
                <button
                  type="button"
                  onClick={aoExportar}
                  disabled={exportar.isPending}
                  className="btn btn-secondary text-secondary-content flex-1 rounded-xl"
                >
                  {exportar.isPending && <span className="loading loading-spinner loading-sm" />}
                  ⬇ Exportar
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Importar Lançamentos */}
        <section className="rounded-3xl border border-base-300 bg-base-200 overflow-hidden">
          <header className="px-8 pt-8 pb-6">
            <h2 className="text-2xl font-serif">Importar Lançamentos</h2>
            <p className="text-sm text-base-content/50">Importe de uma planilha .csv ou .xlsx</p>
          </header>

          <div className="p-8">
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-base-300 py-16 text-center">
              <span className="text-4xl">📂</span>
              <p className="font-medium text-base-content/70">Em breve</p>
              <p className="text-sm text-base-content/50">
                A importação de planilhas ainda não está disponível.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}

function FinanceiroRelatoriosRota() {
  return <ComHoje titulo="Relatórios">{(hoje) => <FinanceiroRelatorios hoje={hoje} />}</ComHoje>
}

export default FinanceiroRelatoriosRota
