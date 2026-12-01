import { useState } from 'react'
import type { NovoParceiro } from '../../../api/services/financeiro/parceiros/types.ts'
import { useFecharNaTrocaDeSessao } from '../../../components/modals/fechar-na-troca-de-sessao.ts'

export type DadosNovoParceiro = NovoParceiro

type Props = {
  salvando: boolean
  erro?: string
  onFechar: () => void
  onSalvar: (dados: DadosNovoParceiro) => void
}

const rotulo = 'text-xs font-semibold uppercase tracking-widest text-base-content/50'
const campo = 'input input-bordered w-full rounded-xl bg-base-300/40'

export function ModalNovoParceiro({ salvando, erro, onFechar, onSalvar }: Props) {
  // Outra aba entrou com outra sessão: o formulário era do usuário anterior.
  useFecharNaTrocaDeSessao(onFechar)
  const [nome, setNome] = useState('')
  const [erroDoNome, setErroDoNome] = useState<string>()

  const salvar = () => {
    if (!nome.trim()) {
      setErroDoNome('Informe o nome do parceiro.')
      return
    }
    setErroDoNome(undefined)
    onSalvar({ nome: nome.trim() })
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
            maxLength={120}
            className={`${campo} ${erroDoNome || erro ? 'input-error' : ''}`}
            autoFocus
          />
          {erroDoNome && (
            <p role="alert" className="text-sm text-error">
              {erroDoNome}
            </p>
          )}
        </label>

        {/* O backend só recebe o nome; tipo, e-mail e telefone ficam para o cadastro completo. */}
        <p className="text-sm text-base-content/60">
          Tipo, e-mail e telefone podem ser completados depois.
        </p>

        {erro && (
          <p role="alert" className="text-sm text-error">
            {erro}
          </p>
        )}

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
