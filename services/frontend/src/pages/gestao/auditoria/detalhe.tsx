import type { ReactNode } from 'react'

import type { RegistroDeAuditoria } from '../../../api/services/gestao/auditoria/types.ts'
import StatusBadge from '../../../components/badges/status-badge/index.tsx'
import { Modal } from '../../../components/modals/modal/index.tsx'
import { ACOES, dataHora, formatarValor } from './apresentacao.ts'

type Props = {
  registro: RegistroDeAuditoria | null
  onClose: () => void
}

function Item({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-base-content/60">{rotulo}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  )
}

/** O registro inteiro: quem, quando, o motivo e o antes → depois de cada campo. */
function DetalheDoRegistro({ registro, onClose }: Props) {
  const acao = registro ? ACOES.find((item) => item.value === registro.acao) : undefined

  return (
    <Modal isOpen={registro !== null} onClose={onClose} title="Detalhe do registro">
      {registro && acao && (
        <div className="flex flex-col gap-5" data-testid="detalhe-auditoria">
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Item rotulo="Ação">
              <StatusBadge label={acao.label} color={acao.cor} variant={acao.variante} />
            </Item>
            <Item rotulo="Data/Hora">
              <span className="tabular-nums">{dataHora(registro.quando)}</span>
            </Item>
            <Item rotulo="Usuário">
              <p className="font-medium">{registro.usuario.nome}</p>
              {registro.usuario.email && <p className="text-xs text-base-content/60">{registro.usuario.email}</p>}
            </Item>
            <Item rotulo="Cadastro">
              <p className="text-xs text-base-content/60">
                {registro.entidade.rotulo} ·<span className="tabular-nums">{registro.entidade.id}</span>
              </p>
              <p className={registro.entidade.excluido ? 'line-through text-base-content/60' : ''}>
                {registro.entidade.descricao}
              </p>
            </Item>
            {registro.motivo && (
              <div className="sm:col-span-2">
                <Item rotulo="Motivo">{registro.motivo}</Item>
              </div>
            )}
          </dl>

          <section aria-labelledby="mudancas-titulo">
            <h4 id="mudancas-titulo" className="mb-2 font-semibold">
              O que mudou
            </h4>
            {registro.mudancas.length === 0 ? (
              <p className="text-sm text-base-content/60">Nenhum campo registrado nesta ação.</p>
            ) : (
              <div className="overflow-x-auto rounded-box border border-base-300">
                <table className="table table-sm">
                  <thead>
                    <tr>
                      <th scope="col">Campo</th>
                      <th scope="col">Antes</th>
                      <th scope="col">
                        <span className="sr-only">para</span>
                      </th>
                      <th scope="col">Depois</th>
                    </tr>
                  </thead>
                  <tbody>
                    {registro.mudancas.map(({ campo, rotulo, de, para }) => (
                      <tr key={campo}>
                        <th scope="row" className="font-medium">
                          {rotulo}
                        </th>
                        <td className={de === null ? 'text-base-content/40' : 'text-base-content/70'}>{formatarValor(campo, de)}</td>
                        <td aria-hidden="true" className="text-base-content/40">
                          →
                        </td>
                        <td className={para === null ? 'text-base-content/40' : 'font-medium'}>{formatarValor(campo, para)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </Modal>
  )
}

export default DetalheDoRegistro