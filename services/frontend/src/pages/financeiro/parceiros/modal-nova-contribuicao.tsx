import { useState } from 'react'

const TIPOS = [
  { id: 'entrada', rotulo: '↑ Entrada' },
  { id: 'saida', rotulo: '↓ Saída' },
  { id: 'planejado', rotulo: '⏳ Planejado' },
]
const CATEGORIAS = ['Doações', 'Patrocínio', 'Editais', 'Serviços', 'Eventos', 'Pessoal', 'Infra', 'Marketing', 'Operações', 'Material']
const PROJETOS = ['Geral', 'Reforço Escolar', 'Futsal Comunitário', 'Inclusão Digital', 'Saúde em Movimento']
const CONTAS = ['Conta Corrente — Banco do Brasil', 'Conta Projetos', 'Caixa']
const STATUS = ['Pago', 'Pendente']

export type DadosContribuicao = {
  tipo: string
  descricao: string
  valor: number
  data: string
  categoria: string
  projeto: string
  status: string
  conta: string
  parceiro: string
  recorrente: boolean
  anexos: File[]
}

type Props = {
  parceiros: string[]
  parceiroInicial: string
  onFechar: () => void
  onSalvar: (dados: DadosContribuicao) => void
}

const rotulo = 'text-xs font-semibold uppercase tracking-widest text-base-content/50'
const campo = 'input input-bordered w-full rounded-xl bg-base-300/40'
const selectCls = 'select select-bordered w-full rounded-xl bg-base-300/40'

function dataValida(texto: string) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim())
  if (!m) return false
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]))
  return d.getFullYear() === Number(m[3]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[1])
}

function Escolha({ opcoes, valor, onChange }: { opcoes: { id: string; rotulo: string }[]; valor: string; onChange: (id: string) => void }) {
  return (
    <div className="flex gap-3">
      {opcoes.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className={`btn flex-1 cursor-pointer rounded-xl ${
            valor === o.id ? 'btn-outline border-secondary bg-secondary/20 text-secondary' : 'btn-outline border-base-300'
          }`}
        >
          {o.rotulo}
        </button>
      ))}
    </div>
  )
}

export function ModalNovaContribuicao({ parceiros, parceiroInicial, onFechar, onSalvar }: Props) {
  const [tipo, setTipo] = useState('entrada')
  const [descricao, setDescricao] = useState('')
  const [valor, setValor] = useState('')
  const [data, setData] = useState('')
  const [categoria, setCategoria] = useState(CATEGORIAS[0])
  const [projeto, setProjeto] = useState(PROJETOS[0])
  const [status, setStatus] = useState('Pago')
  const [conta, setConta] = useState(CONTAS[0])
  const [parceiro, setParceiro] = useState(parceiroInicial)
  const [recorrente, setRecorrente] = useState(false)
  const [anexos, setAnexos] = useState<File[]>([])
  const [erros, setErros] = useState<Record<string, string>>({})

  const salvar = () => {
    const novos: Record<string, string> = {}
    if (!descricao.trim()) novos.descricao = 'Informe a descrição.'
    if (!(Number(valor) > 0)) novos.valor = 'Informe um valor maior que zero.'
    if (!dataValida(data)) novos.data = 'Use o formato dd/mm/aaaa.'
    setErros(novos)
    if (Object.keys(novos).length > 0) return

    onSalvar({
      tipo, descricao: descricao.trim(), valor: Number(valor), data,
      categoria, projeto, status, conta, parceiro, recorrente, anexos,
    })
  }

  return (
    <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="titulo-nova-contribuicao">
      <div className="modal-box max-h-[90vh] max-w-2xl rounded-3xl bg-base-200 p-0">
        <header className="flex items-center justify-between border-b border-base-300 px-8 py-6">
          <h2 id="titulo-nova-contribuicao" className="text-2xl font-serif">Novo Lançamento</h2>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="cursor-pointer px-2 text-base-content/60 hover:text-base-content">✕</button>
        </header>

        <div className="space-y-5 px-8 py-6">
          <div className="space-y-2">
            <span className={rotulo}>Tipo *</span>
            <Escolha opcoes={TIPOS} valor={tipo} onChange={setTipo} />
          </div>

          <label className="block space-y-2">
            <span className={rotulo}>Descrição *</span>
            <input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder={`Ex: Doação mensal — ${parceiro}`} className={`${campo} ${erros.descricao ? 'input-error' : ''}`} />
            {erros.descricao && <p role="alert" className="text-sm text-error">{erros.descricao}</p>}
          </label>

          <div className="grid grid-cols-2 gap-4">
            <label className="block space-y-2">
              <span className={rotulo}>Valor (R$) *</span>
              <input type="number" min="0" step="0.01" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0" className={`${campo} ${erros.valor ? 'input-error' : ''}`} />
              {erros.valor && <p role="alert" className="text-sm text-error">{erros.valor}</p>}
            </label>
            <label className="block space-y-2">
              <span className={rotulo}>Data *</span>
              <input value={data} onChange={(e) => setData(e.target.value)} placeholder="DD/MM/AAAA" className={`${campo} ${erros.data ? 'input-error' : ''}`} />
              {erros.data && <p role="alert" className="text-sm text-error">{erros.data}</p>}
            </label>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <label className="block space-y-2">
              <span className={rotulo}>Categoria</span>
              <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className={selectCls}>
                {CATEGORIAS.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label className="block space-y-2">
              <span className={rotulo}>Projeto</span>
              <select value={projeto} onChange={(e) => setProjeto(e.target.value)} className={selectCls}>
                {PROJETOS.map((p) => <option key={p}>{p}</option>)}
              </select>
            </label>
          </div>

          <div className="space-y-2">
            <span className={rotulo}>Status</span>
            <Escolha opcoes={STATUS.map((s) => ({ id: s, rotulo: s }))} valor={status} onChange={setStatus} />
          </div>

          <label className="block space-y-2">
            <span className={rotulo}>Conta / Caixa</span>
            <select value={conta} onChange={(e) => setConta(e.target.value)} className={selectCls}>
              {CONTAS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>

          <label className="block space-y-2">
            <span className={rotulo}>Doador / Parceiro</span>
            <select value={parceiro} onChange={(e) => setParceiro(e.target.value)} className={selectCls}>
              {parceiros.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>

          <div className="space-y-2">
            <span className={rotulo}>Anexos</span>
            <label className="flex cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-base-300 px-4 py-6 text-center text-sm text-base-content/70">
              <input type="file" multiple className="hidden" onChange={(e) => setAnexos(Array.from(e.target.files ?? []))} />
              {anexos.length > 0 ? anexos.map((a) => a.name).join(', ') : 'Clique ou arraste NF, recibo ou comprovante'}
            </label>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-base-300 bg-base-300/20 px-5 py-4">
            <span>
              <span className="block font-semibold">Transação Recorrente</span>
              <span className="text-sm text-base-content/50">Gera pendências automaticamente</span>
            </span>
            <input type="checkbox" checked={recorrente} onChange={(e) => setRecorrente(e.target.checked)} className="toggle toggle-secondary" />
          </label>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={salvar} className="btn btn-secondary flex-1 cursor-pointer rounded-xl text-secondary-content">Salvar</button>
            <button type="button" onClick={onFechar} className="btn btn-outline flex-1 cursor-pointer rounded-xl border-base-300">Cancelar</button>
          </div>
        </div>
      </div>
    </div>
  )
}
