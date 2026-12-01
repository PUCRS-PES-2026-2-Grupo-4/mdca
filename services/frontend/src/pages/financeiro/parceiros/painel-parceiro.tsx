import type { Parceiro } from '../../../api/services/financeiro/parceiros/types.ts'

type Props = {
  parceiro: Parceiro
  onFechar: () => void
  onNovaContribuicao: () => void
}

const MESES_PADRAO = ['mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.']
const rotulo = 'text-xs font-semibold uppercase tracking-widest text-base-content/50'

function Info({ titulo, valor }: { titulo: string; valor?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-sm text-base-content/50">{titulo}</p>
      <p className="truncate font-semibold">{valor || '—'}</p>
    </div>
  )
}

export function PainelParceiro({ parceiro, onFechar, onNovaContribuicao }: Props) {
  const meses =
    parceiro.contribuicoesPorMes ?? MESES_PADRAO.map((mes) => ({ mes, valor: 0 }))
  const maior = Math.max(...meses.map((m) => m.valor), 1)
  const historico = parceiro.historico ?? []

  return (
    <aside className="rounded-3xl border border-base-300 bg-base-200" aria-label={`Detalhes de ${parceiro.nome}`}>
      <header className="flex items-center justify-between border-b border-base-300 px-6 py-5">
        <h2 className="text-lg font-serif">{parceiro.nome}</h2>
        <button
          type="button"
          onClick={onFechar}
          aria-label="Fechar painel"
          className="px-2 text-base-content/60 hover:text-base-content"
        >
          ✕
        </button>
      </header>

      <div className="space-y-6 p-6">
        <div>
          <p className="text-sm text-base-content/50">Total contribuído</p>
          <p className="text-3xl font-serif text-secondary">{parceiro.total}</p>
          <p className="text-sm text-base-content/50">{parceiro.contribuicoes} contribuições</p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Info titulo="Tipo" valor={parceiro.tipo} />
          <Info titulo="Recorrente" valor={parceiro.recorrente ? 'Sim' : 'Não'} />
          <Info titulo="E-mail" valor={parceiro.email} />
          <Info titulo="Telefone" valor={parceiro.telefone} />
        </div>

        <div className="space-y-3">
          <h3 className={rotulo}>Contribuições por mês</h3>
          <div className="flex items-end gap-3">
            {meses.map((m) => (
              <div key={m.mes} className="flex flex-1 flex-col items-center gap-1">
                {/* Trilha de altura fixa: sem ela o % da barra vira auto e só o minHeight vale. */}
                <div className="flex h-20 w-full items-end">
                  <div
                    className="w-full rounded-t bg-secondary"
                    style={{ height: `${(m.valor / maior) * 100}%`, minHeight: 2 }}
                    title={`${m.mes}: R$ ${m.valor.toLocaleString('pt-BR')}`}
                  />
                </div>
                <span className="text-[10px] text-base-content/50">{m.mes}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <h3 className={rotulo}>Histórico</h3>
          {historico.length === 0 ? (
            <p className="text-sm text-base-content/50">Nenhuma contribuição registrada.</p>
          ) : (
            <ul className="space-y-2">
              {historico.map((h) => (
                <li
                  key={`${h.data}-${h.descricao}`}
                  className="flex items-center justify-between rounded-xl bg-base-300/40 px-4 py-3 text-sm"
                >
                  <span>
                    <span className="font-medium">{h.descricao}</span>
                    <span className="block text-base-content/50">{h.data}</span>
                  </span>
                  <span className="font-medium text-success">{h.valor}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <button
          type="button"
          onClick={onNovaContribuicao}
          className="btn btn-secondary w-full rounded-xl text-secondary-content"
        >
          + Nova contribuição
        </button>
      </div>
    </aside>
  )
}
