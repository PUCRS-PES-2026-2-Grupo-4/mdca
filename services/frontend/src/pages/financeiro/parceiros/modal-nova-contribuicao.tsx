import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { mensagemDeErro } from '../../../api/client/index.ts'
import { invalidarFinanceiro } from '../../../api/services/financeiro/invalidar.ts'
import { criarLancamento } from '../../../api/services/financeiro/lancamentos/criar-lancamento.ts'
import type { NovoLancamento } from '../../../api/services/financeiro/lancamentos/types.ts'
import { hojeQueryOptions } from '../../../api/services/financeiro/referencias/obter-hoje.ts'
import type { Parceiro } from '../../../api/services/financeiro/parceiros/types.ts'
import Button from '../../../components/buttons/button/index.tsx'
import ErrorState from '../../../components/feedback/error-state/index.tsx'
import { useToast } from '../../../components/feedback/toast/toast-context.ts'
import { useFecharNaTrocaDeSessao } from '../../../components/modals/fechar-na-troca-de-sessao.ts'
import {
  descreverAnexosComFalha,
  enviarAnexos,
} from '../lancamentos/components/lancamento-form/enviar-anexos.ts'
import LancamentoForm from '../lancamentos/components/lancamento-form/index.tsx'
import { useReferencias } from '../use-referencias.ts'

type Props = {
  parceiro: Parceiro
  onFechar: () => void
}

/**
 * "Nova contribuição" é um lançamento de entrada ligado ao parceiro: usa as mesmas
 * referências e o mesmo formulário de Lançamentos, e salva em `POST /transactions`.
 */
export function ModalNovaContribuicao({ parceiro, onFechar }: Props) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const { referencias, erro: erroDasReferencias, tentandoDeNovo, tentarDeNovo: tentarReferencias } = useReferencias()
  const hojeQuery = useQuery(hojeQueryOptions())

  const criar = useMutation({
    mutationFn: async ({ dados, arquivos }: { dados: NovoLancamento; arquivos: File[] }) => {
      const lancamento = await criarLancamento(dados)

      return { anexosComFalha: await enviarAnexos(lancamento.id, arquivos) }
    },
    onSuccess: async ({ anexosComFalha }) => {
      // A página de Parceiros recalcula os totais a partir dos lançamentos.
      await invalidarFinanceiro(queryClient)
      onFechar()
      if (anexosComFalha.length > 0) {
        showToast(
          `Contribuição registrada, mas ${descreverAnexosComFalha(anexosComFalha)} Edite o lançamento em Lançamentos para anexar de novo.`,
          'warning',
        )
        return
      }
      showToast('Contribuição registrada.')
    },
  })

  const erroAoCarregar = erroDasReferencias ?? (hojeQuery.isError ? hojeQuery.error : null)
  const carregando = !referencias || !hojeQuery.data

  // Outra aba entrou com outra sessão: fecha. Só conta como formulário depois de carregado (antes
  // é o esqueleto ou o erro).
  useFecharNaTrocaDeSessao(onFechar, { formulario: () => !erroAoCarregar && !carregando })

  const tentarDeNovo = () => {
    tentarReferencias()
    if (hojeQuery.isError) void hojeQuery.refetch()
  }

  return (
    <div
      className="modal modal-open"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-nova-contribuicao"
    >
      <div className="modal-box max-h-[90vh] max-w-2xl rounded-3xl bg-base-200 p-0">
        <header className="flex items-center justify-between border-b border-base-300 px-8 py-6">
          <h2 id="titulo-nova-contribuicao" className="text-2xl font-serif">
            Nova contribuição — {parceiro.nome}
          </h2>
          <button
            type="button"
            onClick={onFechar}
            // Fechar no meio do salvamento deixaria o fim dele fechar uma contribuição aberta depois.
            disabled={criar.isPending}
            aria-label="Fechar"
            className="cursor-pointer px-2 text-base-content/60 hover:text-base-content disabled:cursor-not-allowed disabled:opacity-40"
          >
            ✕
          </button>
        </header>

        <div className="space-y-5 px-8 py-6">
          {erroAoCarregar ? (
            <ErrorState
              title="Não foi possível carregar as opções"
              message={mensagemDeErro(erroAoCarregar)}
              retrying={tentandoDeNovo || hojeQuery.isFetching}
              onRetry={tentarDeNovo}
            />
          ) : carregando ? (
            <div className="space-y-3" aria-busy="true">
              <div className="skeleton h-10 w-full" />
              <div className="skeleton h-10 w-full" />
              <div className="skeleton h-10 w-full" />
            </div>
          ) : (
            <LancamentoForm
              referencias={referencias}
              parceiroIdInicial={parceiro.id}
              dataPadrao={hojeQuery.data}
              loading={criar.isPending}
              error={criar.error ? mensagemDeErro(criar.error) : undefined}
              onSubmit={(dados, arquivos) => criar.mutate({ dados, arquivos })}
              onCancel={onFechar}
            />
          )}

          {erroAoCarregar && (
            <Button variant="ghost" onClick={onFechar}>
              Fechar
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
