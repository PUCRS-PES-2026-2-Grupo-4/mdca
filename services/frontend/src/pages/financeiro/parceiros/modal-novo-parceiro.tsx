import { useState } from 'react'

const TIPOS_PARCEIRO = ['Empresa', 'Igreja', 'Pessoa física', 'Outro']

export type DadosNovoParceiro = {
  nome: string
  tipo: string
  email: string
  telefone: string
}

type Props = {
  salvando: boolean
  onFechar: () => void
  onSalvar: (dados: DadosNovoParceiro) => void
}

const rotulo = 'text-xs font-semibold uppercase tracking-widest text-base-content/50'
const campo = 'input input-bordered w-full rounded-xl bg-base-300/40'

export function ModalNovoParceiro({ salvando, onFechar, onSalvar }: Props) {
  const [nome, setNome] = useState('')
  const [tipo, setTipo] = useState(TIPOS_PARCEIRO[0])
  const [email, setEmail] = useState('')
  const [telefone, setTelefone] = useState('')
  const [erro, setErro] = useState<string>()

  const salvar = () => {
    if (!nome.trim()) {
      setErro('Informe o nome do parceiro.')
      return
    }
    setErro(undefined)
    onSalvar({ nome, tipo, email, telefone })
  }

  return (
    <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="titulo-novo-parceiro">
      <div className="modal-box space-y-5 rounded-3xl bg-base-200 p-8">
        <h2 id="titulo-novo-parceiro" className="text-2xl font-serif">
          Novo Parceiro
        </h2>

        <label className="block space-y-2">
          <span className={rotulo}>Nome *</span>
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Nome do parceiro"
            className={`${campo} ${erro ? 'input-error' : ''}`}
            autoFocus
          />
          {erro && (
            <p role="alert" className="text-sm text-error">
              {erro}
            </p>
          )}
        </label>

        <label className="block space-y-2">
          <span className={rotulo}>Tipo</span>
          <select
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
            className="select select-bordered w-full rounded-xl bg-base-300/40"
          >
            {TIPOS_PARCEIRO.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-2">
          <span className={rotulo}>E-mail</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="email@exemplo.com"
            className={campo}
          />
        </label>

        <label className="block space-y-2">
          <span className={rotulo}>Telefone</span>
          <input
            type="tel"
            value={telefone}
            onChange={(e) => setTelefone(e.target.value)}
            placeholder="(00) 00000-0000"
            className={campo}
          />
        </label>

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={salvar}
            disabled={salvando}
            className="btn btn-secondary text-secondary-content flex-1 rounded-xl"
          >
            {salvando ? 'Salvando...' : 'Salvar'}
          </button>
          <button
            type="button"
            onClick={onFechar}
            disabled={salvando}
            className="btn btn-outline border-base-300 flex-1 rounded-xl"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  )
}
