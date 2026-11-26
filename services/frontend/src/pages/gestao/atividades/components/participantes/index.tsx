import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '../../../../../components/buttons/button/index.tsx'
import IconButton from '../../../../../components/buttons/icon-button/index.tsx'
import Select from '../../../../../components/inputs/select/index.tsx'
import ConfirmDialog from '../../../../../components/modals/confirm-dialog/index.tsx'
import { TrashIcon } from '../../../../../components/icons/trash-icon/index.tsx'
import { useToast } from '../../../../../components/feedback/toast/toast-context.ts'
import { mensagemDeErro } from '../../../../../api/client/index.ts'
import { participantesQueryOptions } from '../../../../../api/services/gestao/atividades/listar-participantes.ts'
import { adicionarParticipante } from '../../../../../api/services/gestao/atividades/adicionar-participante.ts'
import { marcarPresenca } from '../../../../../api/services/gestao/atividades/marcar-presenca.ts'
import { removerParticipante } from '../../../../../api/services/gestao/atividades/remover-participante.ts'
import type { ParticipanteAtividade } from '../../../../../api/services/gestao/atividades/types.ts'
import { educandosQueryOptions } from '../../../../../api/services/gestao/educandos/listar-educandos.ts'
import { invalidarGestao } from '../../../../../api/services/gestao/invalidar.ts'

type MarcadorProps = {
  participante: ParticipanteAtividade
  desabilitado: boolean
  onMarcar: (presenca: boolean) => void
}

/** Presente / Ausente: o participante começa ausente. */
function MarcadorDePresenca({ participante, desabilitado, onMarcar }: MarcadorProps) {
  const opcoes = [
    { valor: true, label: 'Presente', ativo: 'btn-success' },
    { valor: false, label: 'Ausente', ativo: 'btn-error' },
  ]

  return (
    <div className="join" role="group" aria-label={`Presença de ${participante.pessoaNome}`}>
      {opcoes.map((opcao) => {
        const marcado = participante.presenca === opcao.valor

        return (
          <button
            key={opcao.label}
            type="button"
            aria-pressed={marcado}
            disabled={desabilitado}
            onClick={() => !marcado && onMarcar(opcao.valor)}
            className={`join-item btn btn-xs ${marcado ? opcao.ativo : 'btn-outline'}`}
          >
            {opcao.label}
          </button>
        )
      })}
    </div>
  )
}

type ParticipantesProps = {
  atividadeId: number
  /** Projeto da atividade; `null` quando ela é avulsa. */
  projetoId: number | null
}

/** Lista de participantes de uma atividade, com presença, aberta abaixo da linha da tabela. */
function ParticipantesDaAtividade({ atividadeId, projetoId }: ParticipantesProps) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [adicionando, setAdicionando] = useState(false)
  const [cpfSelecionado, setCpfSelecionado] = useState('')
  const [participanteParaRemover, setParticipanteParaRemover] = useState<ParticipanteAtividade | null>(null)

  const participantesQuery = useQuery(participantesQueryOptions(atividadeId))
  const participantes = participantesQuery.data ?? []
  const { data: educandos = [] } = useQuery(educandosQueryOptions())

  // Mesma regra do backend: só educandos, e do projeto da atividade quando ela tem um.
  // Inativos ficam fora da lista (o backend aceitaria).
  const inscritos = new Set(participantes.map((participante) => participante.pessoaCpf))
  const educandoOptions = educandos
    .filter(
      (educando) =>
        educando.status === 'ativo' &&
        !inscritos.has(educando.cpf) &&
        (projetoId === null || educando.projetos.some((projeto) => projeto.id === projetoId)),
    )
    .map((educando) => ({ value: educando.cpf, label: educando.nome }))

  const avisarErro = (padrao: string) => (erro: unknown) => showToast(mensagemDeErro(erro, padrao), 'error')

  const fecharAdicao = () => {
    setAdicionando(false)
    setCpfSelecionado('')
  }

  const adicionar = useMutation({
    mutationFn: (cpf: string) => adicionarParticipante(atividadeId, cpf),
    onSuccess: async () => {
      await invalidarGestao(queryClient)
      fecharAdicao()
    },
    onError: avisarErro('Erro ao adicionar participante.'),
  })

  const marcar = useMutation({
    mutationFn: ({ cpf, presenca }: { cpf: string; presenca: boolean }) => marcarPresenca(atividadeId, cpf, presenca),
    onSuccess: () => invalidarGestao(queryClient),
    onError: avisarErro('Erro ao registrar presença.'),
  })

  const remover = useMutation({
    mutationFn: ({ cpf, motivo }: { cpf: string; motivo: string }) => removerParticipante(atividadeId, cpf, motivo),
    onSuccess: () => invalidarGestao(queryClient),
    onError: avisarErro('Erro ao remover participante.'),
  })

  const confirmarRemocao = (motivo: string) => {
    if (!participanteParaRemover) return
    remover.mutate(
      { cpf: participanteParaRemover.pessoaCpf, motivo },
      { onSettled: () => setParticipanteParaRemover(null) },
    )
  }

  if (participantesQuery.isPending) {
    return <p className="px-6 py-3 text-sm text-base-content/60">Carregando participantes…</p>
  }

  if (participantesQuery.isError) {
    return (
      <p className="px-6 py-3 text-sm text-error">
        Não foi possível carregar os participantes: {mensagemDeErro(participantesQuery.error)}{' '}
        <button type="button" className="link" onClick={() => void participantesQuery.refetch()}>
          Tentar de novo
        </button>
      </p>
    )
  }

  return (
    <>
      <ul className="divide-y divide-base-300 px-6 py-1" aria-label="Participantes">
        {participantes.length === 0 && (
          <li className="py-2 text-sm text-base-content/60">Nenhum participante ainda.</li>
        )}

        {participantes.map((participante) => (
          <li key={participante.pessoaCpf} className="flex items-center justify-between gap-3 py-2">
            <span className="text-sm">{participante.pessoaNome}</span>
            <div className="flex items-center gap-2">
              <MarcadorDePresenca
                participante={participante}
                desabilitado={marcar.isPending && marcar.variables?.cpf === participante.pessoaCpf}
                onMarcar={(presenca) => marcar.mutate({ cpf: participante.pessoaCpf, presenca })}
              />
              <IconButton
                icon={<TrashIcon className="h-4 w-4" />}
                label={`Remover ${participante.pessoaNome}`}
                size="sm"
                className="hover:text-error"
                disabled={remover.isPending && remover.variables?.cpf === participante.pessoaCpf}
                onClick={() => setParticipanteParaRemover(participante)}
              />
            </div>
          </li>
        ))}

        <li className="py-2">
          {adicionando ? (
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                if (cpfSelecionado) adicionar.mutate(cpfSelecionado)
              }}
            >
              <div className="w-80 max-w-full">
                <Select
                  label={projetoId === null ? 'Educando' : 'Educando do projeto'}
                  size="sm"
                  placeholder={educandoOptions.length ? 'Selecione um educando' : 'Nenhum educando disponível'}
                  options={educandoOptions}
                  value={cpfSelecionado}
                  onChange={(event) => setCpfSelecionado(event.target.value)}
                />
              </div>
              <Button type="submit" size="sm" color="primary" disabled={!cpfSelecionado} loading={adicionar.isPending}>
                Adicionar
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={fecharAdicao}>
                Cancelar
              </Button>
            </form>
          ) : (
            <Button type="button" size="sm" variant="ghost" onClick={() => setAdicionando(true)}>
              + Adicionar participante
            </Button>
          )}
        </li>
      </ul>

      <ConfirmDialog
        isOpen={participanteParaRemover !== null}
        title="Remover participante"
        message={
          <>
            Remover <strong className="text-base-content">{participanteParaRemover?.pessoaNome}</strong> desta
            atividade? A presença registrada sai junto. O motivo fica registrado na auditoria.
          </>
        }
        cancelLabel="Cancelar"
        confirmLabel="Remover"
        tone="danger"
        requireReason
        reasonPlaceholder="Ex: inscrição por engano"
        loading={remover.isPending}
        onConfirm={confirmarRemocao}
        onCancel={() => setParticipanteParaRemover(null)}
      />
    </>
  )
}

export default ParticipantesDaAtividade
