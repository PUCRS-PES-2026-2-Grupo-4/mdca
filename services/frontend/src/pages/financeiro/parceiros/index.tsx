import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import './styles.css'
import { mensagemDeErro } from '../../../api/client/index.ts'
import { invalidarFinanceiro } from '../../../api/services/financeiro/invalidar.ts'
import { criarParceiro } from '../../../api/services/financeiro/parceiros/criar-parceiro.ts'
import { parceirosDaPaginaQueryOptions } from '../../../api/services/financeiro/parceiros/listar-parceiros.ts'
import type { Parceiro } from '../../../api/services/financeiro/parceiros/types.ts'
import { useToast } from '../../../components/feedback/toast/toast-context.ts'
import ErrorState from '../../../components/feedback/error-state/index.tsx'
import { PageHeader } from '../../../components/layout/page-header'
import Card from '../../../components/cards/card/index.tsx'
import DataTable from '../../../components/tables/data-table/index.tsx'
import { ModalNovoParceiro } from './modal-novo-parceiro.tsx'
import type { DadosNovoParceiro } from './modal-novo-parceiro.tsx'
import { PainelParceiro } from './painel-parceiro.tsx'
import { ModalNovaContribuicao } from './modal-nova-contribuicao.tsx'

const iniciais = (nome: string) => nome.trim().slice(0, 2).toUpperCase()

function FinanceiroParceiros() {
  const queryClient = useQueryClient()
  const [contribuicaoAberta, setContribuicaoAberta] = useState(false)
  const [modalAberto, setModalAberto] = useState(false)
  const [selecionadoId, setSelecionadoId] = useState<number>()
  const { showToast } = useToast()

  const {
    data: parceiros,
    isPending,
    isError,
    error,
    isFetching,
    refetch,
  } = useQuery(parceirosDaPaginaQueryOptions())
  const lista = parceiros ?? []
  const selecionado = lista.find((parceiro) => parceiro.id === selecionadoId)

  const invalidar = () => invalidarFinanceiro(queryClient)

  const criar = useMutation({
    mutationFn: (data: DadosNovoParceiro) => criarParceiro({ nome: data.nome }),
    onSuccess: async () => {
      // A página recarrega com o parceiro novo; o lookup dos selects também, para
      // ele aparecer em "Doador / Parceiro" sem esperar a validade longa do cache.
      await Promise.all([
        invalidar(),
        queryClient.invalidateQueries({ queryKey: ['financeiro', 'referencias', 'parceiros'] }),
      ])
      setModalAberto(false)
      showToast('Parceiro criado.')
    },
  })

  const abrirCriacao = () => {
    criar.reset()
    setModalAberto(true)
  }

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-10">
      <div className="space-y-6">
        <PageHeader title="Parceiros" />

        <div
          className={`grid gap-6 items-start ${
            selecionado ? 'xl:grid-cols-[minmax(0,1fr)_22rem]' : ''
          }`}
        >
          <Card
            title="Parceiros e doadores"
            actions={
              <button
                onClick={abrirCriacao}
                className="btn btn-secondary text-secondary-content rounded-xl px-6"
              >
                + Novo Parceiro
              </button>
            }
          >
            {isError ? (
              <ErrorState
                title="Não foi possível carregar os parceiros"
                message={mensagemDeErro(error)}
                retrying={isFetching}
                onRetry={() => void refetch()}
              />
            ) : (
              <DataTable
                columns={[
                  {
                    key: 'nome',
                    header: 'Parceiro',
                    sortable: true,
                    render: (p: Parceiro) => (
                      <div className="flex items-center gap-3">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
                          {iniciais(p.nome)}
                        </span>
                        <div>
                          <div className="font-medium">{p.nome}</div>
                          {p.recorrente && (
                            <div className="text-xs text-success">↻ recorrente</div>
                          )}
                        </div>
                      </div>
                    ),
                  },
                  { key: 'tipo', header: 'Tipo' },
                  {
                    key: 'total',
                    header: 'Total contribuído',
                    align: 'left',
                    render: (p: Parceiro) => (
                      <span className="text-success font-medium">{p.total}</span>
                    ),
                  },
                  { key: 'contribuicoes', header: 'Contribuições', align: 'left' },
                  { key: 'ultima', header: 'Última', align: 'left' },
                  { key: 'projetos', header: 'Projetos' },
                  {
                    key: 'acao',
                    header: '',
                    render: () => (
                      <span className="text-success" aria-hidden>
                        ▷
                      </span>
                    ),
                  },
                ]}
                rows={lista}
                loading={isPending}
                getRowId={(p) => p.id}
                onRowClick={(p) => setSelecionadoId(p.id)}
                emptyMessage="Nenhum parceiro cadastrado."
                zebra
              />
            )}
          </Card>

          {selecionado && (
            <PainelParceiro
              parceiro={selecionado}
              onFechar={() => setSelecionadoId(undefined)}
              onNovaContribuicao={() => setContribuicaoAberta(true)}
            />
          )}
        </div>
      </div>

      {modalAberto && (
        <ModalNovoParceiro
          salvando={criar.isPending}
          erro={criar.error ? mensagemDeErro(criar.error) : undefined}
          onFechar={() => setModalAberto(false)}
          onSalvar={(dados) => criar.mutate(dados)}
        />
      )}

      {contribuicaoAberta && selecionado && (
        <ModalNovaContribuicao
          parceiro={selecionado}
          onFechar={() => setContribuicaoAberta(false)}
        />
      )}
    </div>
  )
}

export default FinanceiroParceiros
