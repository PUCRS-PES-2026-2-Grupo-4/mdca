import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import type { ChangeEvent } from 'react'
import { mensagemDeErro } from '../../../api/client/index.ts'
import type { StatusLancamento, TipoLancamento } from '../../../api/services/financeiro/lancamentos/types.ts'
import { exportarRelatorio } from '../../../api/services/financeiro/relatorios/exportar-relatorio.ts'
import type { ColunaDeRelatorio, FormatoDeRelatorio } from '../../../api/services/financeiro/relatorios/types.ts'
import { useToast } from '../../../components/feedback/toast/toast-context.ts'
import { PageHeader } from '../../../components/layout/page-header'
import { baixarArquivo } from '../../../lib/baixar-arquivo.ts'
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

const MODELOS_SALVOS = ['Prestação de contas mensal', 'Receitas por parceiro', 'Modelo 3', 'Modelo 4']

// Dados de exemplo só para a prévia.
const LANCAMENTOS = [
  { data: '22/08/2026', descricao: 'Contrato Dev — Sprint 14', tipo: 'Saída', valor: 28500, categoria: 'Serviços', projeto: 'Inclusão Digital', conta: 'Conta Principal', parceiro: 'Dev Studio', status: 'Pago', anexos: '1', recorrencia: 'Mensal' },
  { data: '18/08/2026', descricao: 'Licenças SaaS Ferramentas', tipo: 'Saída', valor: 4320, categoria: 'Infra', projeto: 'Geral', conta: 'Conta Principal', parceiro: '—', status: 'Pago', anexos: '0', recorrencia: 'Mensal' },
  { data: '15/08/2026', descricao: 'Patrocínio Projeto Futsal', tipo: 'Entrada', valor: 42000, categoria: 'Patrocínio', projeto: 'Futsal Comunitário', conta: 'Conta Projetos', parceiro: 'Empresa Alfa', status: 'Pago', anexos: '2', recorrencia: 'Não' },
  { data: '12/08/2026', descricao: 'Servidores AWS — Agosto', tipo: 'Saída', valor: 9870, categoria: 'Infra', projeto: 'Geral', conta: 'Conta Principal', parceiro: 'AWS', status: 'Pago', anexos: '1', recorrencia: 'Mensal' },
  { data: '28/08/2026', descricao: 'Uniformes — Futsal', tipo: 'Saída', valor: 3200, categoria: 'Material', projeto: 'Futsal Comunitário', conta: 'Conta Projetos', parceiro: 'Sport Mais', status: 'Pago', anexos: '1', recorrencia: 'Não' },
  { data: '30/08/2026', descricao: 'Doação Mensal Associados', tipo: 'Entrada', valor: 1800, categoria: 'Doações', projeto: 'Geral', conta: 'Conta Principal', parceiro: '—', status: 'Pago', anexos: '0', recorrencia: 'Mensal' },
]
const LIMITE_DA_PREVIA = 5

// Importação: colunas "detectadas" no arquivo (exemplo) e campos do sistema para onde mapear.
const COLUNAS_DO_ARQUIVO = ['Data', 'Histórico', 'Valor', 'Centro de custo', 'Tipo']
const CAMPOS_DO_SISTEMA = ['Data', 'Descrição', 'Valor', 'Projeto', 'Tipo', 'Categoria', 'Status']
const CAMPOS_OBRIGATORIOS = ['Data', 'Descrição', 'Valor']
const MAPEAMENTO_INICIAL: Record<string, string> = {
  Data: 'Data',
  Histórico: 'Descrição',
  Valor: 'Valor',
  'Centro de custo': 'Projeto',
  Tipo: 'Tipo',
}

// Linhas de exemplo para a revisão; as com `erro` não podem ser importadas.
const LINHAS_PARA_REVISAR: {
  descricao: string
  valor: string
  data: string
  projeto: string
  tipo: string
  erro?: string
}[] = [
  { descricao: 'Repasse FNDE', valor: '12000', data: '01/08/2026', projeto: 'Reforço Escolar', tipo: 'Entrada' },
  { descricao: 'Compra material', valor: '850', data: '03/08/2026', projeto: 'Geral', tipo: 'Saída' },
  { descricao: 'Doação avulsa', valor: '500', data: '07/08/2026', projeto: 'Futsal', tipo: 'Entrada' },
  { descricao: 'Energia elétrica', valor: '1.430,50', data: '10/08/2026', projeto: 'Geral', tipo: 'Saída', erro: 'Valor inválido' },
  { descricao: 'Honorários contador', valor: '3200', data: '15/08/2026', projeto: 'Geral', tipo: 'Saída' },
  { descricao: 'Patrocínio evento', valor: '5000', data: '22/08/2026', projeto: 'Eventos', tipo: 'Entrada' },
]

type Lancamento = (typeof LANCAMENTOS)[number]

const dinheiro = (v: number) => `R$ ${v.toLocaleString('pt-BR')}`

function celula(l: Lancamento, coluna: string): string {
  switch (coluna) {
    case 'Data': return l.data
    case 'Descrição': return l.descricao
    case 'Tipo': return l.tipo
    case 'Valor': return dinheiro(l.valor)
    case 'Categoria': return l.categoria
    case 'Projeto': return l.projeto
    case 'Conta': return l.conta
    case 'Parceiro': return l.parceiro
    case 'Status': return l.status
    case 'Anexos': return l.anexos
    case 'Recorrência': return l.recorrencia
    default: return ''
  }
}

const PASSOS_EXPORTAR = ['Critérios', 'Colunas', 'Formato']
const PASSOS_IMPORTAR = ['Arquivo', 'Mapear', 'Revisar']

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

// "dd/mm/aaaa" (já validado por lerData) → "aaaa-mm-dd", o formato da API.
function paraIso(texto: string): string {
  return texto.trim().split('/').reverse().join('-')
}

function alternar<T>(lista: T[], item: T) {
  return lista.includes(item) ? lista.filter((i) => i !== item) : [...lista, item]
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

export default function FinanceiroRelatorios() {
  // Exportar
  const { showToast } = useToast()
  const [passo, setPasso] = useState(0)
  const [de, setDe] = useState('01/08/2026')
  const [ate, setAte] = useState('31/08/2026')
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

  const exportar = useMutation({
    mutationFn: exportarRelatorio,
    onSuccess: ({ blob, nome }) => {
      baixarArquivo(blob, nome)
      showToast(`Relatório gerado: ${nome}`)
    },
    onError: (erro) => showToast(mensagemDeErro(erro), 'error'),
  })


  const colunasAtivas = colunas.filter((c) => c.ativa)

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

  // Importar
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [erroImportar, setErroImportar] = useState<string>()
  const [passoImportar, setPassoImportar] = useState(0)
  const [mapeamento, setMapeamento] = useState<Record<string, string>>(MAPEAMENTO_INICIAL)
  const [ignoradas, setIgnoradas] = useState<string[]>([])

  const dataDe = lerData(de)
  const dataAte = lerData(ate)

  const aoExportar = () => {
    if (!dataDe || !dataAte) return
    exportar.mutate({
      formato,
      de: paraIso(de),
      ate: paraIso(ate),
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

  const aoEscolherArquivo = (e: ChangeEvent<HTMLInputElement>) => {
    const escolhido = e.target.files?.[0]
    e.target.value = '' // permite escolher o mesmo arquivo de novo depois de um erro
    if (!escolhido) return

    const extensaoValida = /\.(csv|xlsx)$/i.test(escolhido.name)
    if (!extensaoValida) {
      setArquivo(null)
      setErroImportar('Formato não suportado. Envie um arquivo .csv ou .xlsx.')
      return
    }
    if (escolhido.size === 0) {
      setArquivo(null)
      setErroImportar('O arquivo está vazio.')
      return
    }
    setErroImportar(undefined)
    setArquivo(escolhido)
    setPassoImportar(1)
  }

  const voltarImportar = () => {
    setErroImportar(undefined)
    setPassoImportar((p) => Math.max(0, p - 1))
  }

  const revisarImportacao = () => {
    const mapeados = Object.values(mapeamento)
    const faltando = CAMPOS_OBRIGATORIOS.filter((campo) => !mapeados.includes(campo))
    if (faltando.length > 0) {
      setErroImportar(`Mapeie uma coluna para: ${faltando.join(', ')}.`)
      return
    }
    setErroImportar(undefined)
    setPassoImportar(2)
  }

  const importar = () => {
  showToast(`${quantidadeParaImportar} lançamentos importados.`)
  setArquivo(null)
  setIgnoradas([])
  setPassoImportar(0)
  }

  const alternarIgnorada = (descricao: string) => setIgnoradas((l) => alternar(l, descricao))

  const quantidadeParaImportar = LINHAS_PARA_REVISAR.filter((l) => !l.erro).length

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-10">
      <PageHeader title="Relatórios" subtitle="Agosto 2026" />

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
                      onClick={() => f.id !== 'pdf' && setFormato(f.id)}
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
                  Prévia ({Math.min(LIMITE_DA_PREVIA, LANCAMENTOS.length)} de {LANCAMENTOS.length} lançamentos · total{' '}
                  {dinheiro(LANCAMENTOS.reduce((soma, l) => soma + l.valor, 0))})
                </h3>
                <div className="overflow-x-auto rounded-xl border border-base-300">
                  <table className="table table-sm w-full whitespace-nowrap">
                    <thead>
                      <tr>
                        {colunasAtivas.map((c) => (
                          <th key={c.nome} className="text-base-content/50">
                            {c.nome}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {LANCAMENTOS.slice(0, LIMITE_DA_PREVIA).map((l) => (
                        <tr key={`${l.data}-${l.descricao}`}>
                          {colunasAtivas.map((c) => (
                            <td key={c.nome}>{celula(l, c.nome)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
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

              <div className="space-y-3">
                <h3 className="text-sm font-medium text-base-content/50">Modelos salvos</h3>
                <ul className="space-y-2">
                  {MODELOS_SALVOS.map((modelo) => (
                     <li
                       key={modelo}
                       className="flex items-center justify-between rounded-xl bg-base-300/40 px-4 py-3"
                     >
                       <span className="font-medium">{modelo}</span>
                  <button
                    type="button"
                    onClick={() => showToast(`Modelo "${modelo}" carregado.`)}
                    className="btn btn-secondary btn-xs text-secondary-content rounded-lg"
                   >
                    Usar
                  </button>
                </li>
                  ))}
                </ul>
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

          <Passos passos={PASSOS_IMPORTAR} atual={passoImportar} />

          {passoImportar === 0 && (
          <div className="p-8 space-y-4">
            <label
              className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed py-16 text-center ${
                erroImportar ? 'border-error' : 'border-base-300'
              }`}
            >
              <input type="file" accept=".csv,.xlsx" onChange={aoEscolherArquivo} className="hidden" />
              <span className="text-4xl">📂</span>
              {arquivo ? (
                <p className="font-medium text-secondary">{arquivo.name}</p>
              ) : (
                <>
                  <p className="font-medium text-base-content/70">Clique para selecionar .csv ou .xlsx</p>
                  <p className="text-sm text-base-content/50">ou arraste o arquivo aqui</p>
                </>
              )}
            </label>

            <MensagemDeErro texto={erroImportar} />

            <button type="button" className="btn btn-outline border-base-300 w-full rounded-xl">
              ⬇ Baixar planilha modelo
            </button>
          </div>
          )}

          {passoImportar === 1 && (
            <div className="p-8 space-y-4">
              <p className="text-sm text-base-content/50">
                Mapeie as colunas detectadas no arquivo para os campos do sistema
              </p>

              <ul className="space-y-3">
                {COLUNAS_DO_ARQUIVO.map((coluna) => (
                  <li key={coluna} className="flex items-center gap-4">
                    <span className="w-36 shrink-0 text-sm font-semibold">{coluna}</span>
                    <span className="text-base-content/40">→</span>
                    <select
                      value={mapeamento[coluna]}
                      onChange={(e) => setMapeamento((m) => ({ ...m, [coluna]: e.target.value }))}
                      className="select select-bordered flex-1 rounded-xl bg-base-300/40"
                    >
                      {CAMPOS_DO_SISTEMA.map((campo) => (
                        <option key={campo} value={campo}>
                          {campo}
                        </option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>

              <MensagemDeErro texto={erroImportar} />

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={voltarImportar}
                  className="btn btn-outline border-base-300 flex-1 rounded-xl"
                >
                  ← Voltar
                </button>
                <button
                  type="button"
                  onClick={revisarImportacao}
                  className="btn btn-secondary text-secondary-content flex-1 rounded-xl"
                >
                  Revisar →
                </button>
              </div>
            </div>
          )}

          {passoImportar === 2 && (
            <div className="p-8 space-y-4">
              <p className="text-sm text-base-content/50">
                Revise antes de importar. Marque as linhas com erro para ignorar.
              </p>

              <ul className="space-y-3">
                {LINHAS_PARA_REVISAR.map((linha) => {
                  const ignorada = ignoradas.includes(linha.descricao)
                  return (
                    <li
                      key={linha.descricao}
                      className={`flex gap-3 rounded-xl border px-4 py-3 ${
                        linha.erro ? 'border-error/40 bg-error/10' : 'border-base-300 bg-base-300/40'
                      } ${ignorada ? 'opacity-50' : ''}`}
                    >
                      {linha.erro && (
                        <input
                          type="checkbox"
                          checked={ignorada}
                          onChange={() => alternarIgnorada(linha.descricao)}
                          aria-label={`Ignorar ${linha.descricao}`}
                          className="checkbox checkbox-error checkbox-sm mt-1"
                        />
                      )}
                      <div className="space-y-0.5">
                        <p className="text-sm font-semibold">
                          {linha.descricao} · R$ {linha.valor} · {linha.data}
                        </p>
                        <p className="text-sm text-base-content/50">
                          {linha.projeto} · {linha.tipo}
                        </p>
                        {linha.erro && <p className="text-sm font-medium text-error">⚠ {linha.erro}</p>}
                      </div>
                    </li>
                  )
                })}
              </ul>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={voltarImportar}
                  className="btn btn-outline border-base-300 flex-1 rounded-xl"
                >
                  ← Voltar
                  <button
                    type="button"
                    onClick={importar}
                    disabled={quantidadeParaImportar === 0}
                    className="btn btn-secondary text-secondary-content flex-1 rounded-xl"
                   >
                    Importar {quantidadeParaImportar} lançamentos
                  </button>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
