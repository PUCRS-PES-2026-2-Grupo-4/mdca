import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import './styles.css'
import { invalidarFinanceiro } from '../../../api/services/financeiro/invalidar.ts'
import { criarParceiro } from '../../../api/services/financeiro/parceiros/criar-parceiro.ts'
import type { NovoParceiro, Parceiro } from '../../../api/services/financeiro/parceiros/types.ts'
import { useToast } from '../../../components/feedback/toast/toast-context.ts'
import { PageHeader } from '../../../components/layout/page-header'
import Card from '../../../components/cards/card/index.tsx'
import DataTable from '../../../components/tables/data-table/index.tsx'
import { ModalNovoParceiro } from './modal-novo-parceiro.tsx'
import type { DadosNovoParceiro } from './modal-novo-parceiro.tsx'
import { PainelParceiro } from './painel-parceiro.tsx'
import { ModalNovaContribuicao } from './modal-nova-contribuicao.tsx'

const iniciais = (nome: string) => nome.trim().slice(0, 2).toUpperCase()

type ParceiroFormData = DadosNovoParceiro

function paraNovoParceiro(data: ParceiroFormData): NovoParceiro {
  return {
    nome: data.nome.trim(),
    tipo: data.tipo,
    email: data.email.trim(),
    telefone: data.telefone.trim(),
    recorrente: false,
    projetos: '',
  }
}

const PARCEIROS: Parceiro[] = [
  {
    id: 1,
    nome: 'Parceiro A',
    recorrente: true,
    tipo: 'Empresa',
    total: 'R$ 15.000',
    contribuicoes: 1,
    ultima: '20/08/2026',
    projetos: 'Reforço Escolar',
  },
  {
    id: 2,
    nome: 'Igreja São José',
    recorrente: true,
    tipo: 'Igreja',
    total: 'R$ 1.200',
    contribuicoes: 1,
    ultima: '05/08/2026',
    projetos: 'Geral',
  },
]

function FinanceiroParceiros() {
  const queryClient = useQueryClient()
  const [contribuicaoAberta, setContribuicaoAberta] = useState(false)
  const [modalAberto, setModalAberto] = useState(false)
  const [selecionadoId, setSelecionadoId] = useState<number>()
  const selecionado = PARCEIROS.find((p) => p.id === selecionadoId)
  const { showToast } = useToast()

  const invalidar = () => invalidarFinanceiro(queryClient)

  const criar = useMutation({
    mutationFn: (data: ParceiroFormData) => criarParceiro(paraNovoParceiro(data)),
    onSuccess: async () => {
      await invalidar()
      setModalAberto(false)
      showToast('Parceiro criado.')
    },
    onError: () => showToast('Não foi possível criar o parceiro.', 'error'),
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
              rows={PARCEIROS}
              getRowId={(p) => p.id}
              onRowClick={(p) => setSelecionadoId(p.id)}
              zebra
            />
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
          onFechar={() => setModalAberto(false)}
          onSalvar={(dados) => criar.mutate(dados)}
        />
      )}

      {contribuicaoAberta && selecionado && (
        <ModalNovaContribuicao
          parceiros={PARCEIROS.map((p) => p.nome)}
          parceiroInicial={selecionado.nome}
          onFechar={() => setContribuicaoAberta(false)}
          onSalvar={() => {
            setContribuicaoAberta(false)
            showToast('Contribuição registrada.')
          }}
        />
      )}
    </div>
  )
}

export default FinanceiroParceiros
