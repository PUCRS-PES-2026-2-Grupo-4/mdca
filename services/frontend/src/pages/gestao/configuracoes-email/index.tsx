import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { mensagemDeErro } from '../../../api/client/index.ts'
import {
  configuracaoSmtpQueryOptions,
  enviarEmailDeTeste,
  salvarConfiguracaoSmtp,
} from '../../../api/services/auth/smtp.ts'
import type { ConfiguracaoSmtp, SegurancaSmtp } from '../../../api/services/auth/types.ts'
import Button from '../../../components/buttons/button/index.tsx'
import Card from '../../../components/cards/card/index.tsx'
import ErrorState from '../../../components/feedback/error-state/index.tsx'
import { useToast } from '../../../components/feedback/toast/toast-context.ts'
import Select from '../../../components/inputs/select/index.tsx'
import TextField from '../../../components/inputs/text-field/index.tsx'
import { PageHeader } from '../../../components/layout/page-header/index.tsx'
import { isoParaDataHoraBr } from '../../../lib/format.ts'
import {
  formularioAlterado,
  OPCOES_DE_SEGURANCA,
  paraEntrada,
  paraFormulario,
  trocarSeguranca,
  validarFormulario,
  type ErrosDoFormulario,
  type FormularioSmtp,
} from './formulario.ts'

function FormularioDeSmtp({ configuracao }: { configuracao: ConfiguracaoSmtp }) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  // O que está salvo no servidor, para saber se o formulário tem alteração pendente.
  const [salvo, setSalvo] = useState(() => paraFormulario(configuracao))
  const [form, setForm] = useState(salvo)
  const [erros, setErros] = useState<ErrosDoFormulario>({})
  const alterado = formularioAlterado(form, salvo)

  const salvar = useMutation({
    mutationFn: salvarConfiguracaoSmtp,
    onSuccess: (nova) => {
      queryClient.setQueryData(configuracaoSmtpQueryOptions().queryKey, nova)
      const formulario = paraFormulario(nova)
      setSalvo(formulario)
      setForm(formulario)
      showToast('Configuração de e-mail salva.')
    },
    onError: (erro) => showToast(mensagemDeErro(erro, 'Erro ao salvar a configuração.'), 'error'),
  })

  const testar = useMutation({
    mutationFn: enviarEmailDeTeste,
    onSuccess: (mensagem) => showToast(mensagem),
    onError: (erro) => showToast(mensagemDeErro(erro, 'Não foi possível enviar o e-mail de teste.'), 'error'),
  })

  function atualizarCampo(campo: Exclude<keyof FormularioSmtp, 'seguranca'>) {
    return (event: ChangeEvent<HTMLInputElement>) => setForm((atual) => ({ ...atual, [campo]: event.target.value }))
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const encontrados = validarFormulario(form)
    setErros(encontrados)
    if (Object.keys(encontrados).length > 0) return

    salvar.mutate(paraEntrada(form))
  }

  // O teste usa a configuração salva: com alteração pendente ele não testaria o que está na tela.
  const motivoSemTeste = !configuracao.configurado
    ? 'Salve a configuração para poder enviar um e-mail de teste.'
    : alterado
      ? 'Salve as alterações antes de testar: o teste usa a configuração salva.'
      : ''

  return (
    <Card
      title={<span className="text-sm font-semibold uppercase tracking-wide">Servidor SMTP</span>}
      actions={
        configuracao.atualizadoEm && (
          <span className="text-sm text-base-content/60">
            Atualizado em {isoParaDataHoraBr(configuracao.atualizadoEm)}
          </span>
        )
      }
    >
      <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[2fr_1fr_1fr]">
          <TextField
            id="smtp-host"
            label="Servidor (host) *"
            placeholder="smtp.exemplo.com"
            autoComplete="off"
            value={form.host}
            onChange={atualizarCampo('host')}
            error={erros.host}
          />
          <TextField
            id="smtp-porta"
            label="Porta *"
            type="number"
            inputMode="numeric"
            min={1}
            max={65535}
            value={form.porta}
            onChange={atualizarCampo('porta')}
            error={erros.porta}
          />
          <Select
            id="smtp-seguranca"
            label="Segurança"
            options={OPCOES_DE_SEGURANCA}
            value={form.seguranca}
            onChange={(event) => setForm((atual) => trocarSeguranca(atual, event.target.value as SegurancaSmtp))}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField
            id="smtp-usuario"
            label="Usuário"
            placeholder="Deixe em branco se o servidor não pede login"
            autoComplete="off"
            value={form.usuario}
            onChange={atualizarCampo('usuario')}
          />
          <TextField
            id="smtp-senha"
            label="Senha"
            type="password"
            autoComplete="new-password"
            placeholder={configuracao.senhaSalva ? 'Senha salva — deixe em branco para manter' : ''}
            value={form.senha}
            onChange={atualizarCampo('senha')}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField
            id="smtp-remetente-email"
            label="E-mail do remetente *"
            type="email"
            placeholder="nao-responda@exemplo.com"
            value={form.remetenteEmail}
            onChange={atualizarCampo('remetenteEmail')}
            error={erros.remetenteEmail}
          />
          <TextField
            id="smtp-remetente-nome"
            label="Nome do remetente"
            placeholder="Plataforma de Gestão"
            value={form.remetenteNome}
            onChange={atualizarCampo('remetenteNome')}
          />
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Button type="submit" color="primary" loading={salvar.isPending}>
            Salvar
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={Boolean(motivoSemTeste) || salvar.isPending}
            loading={testar.isPending}
            onClick={() => testar.mutate()}
          >
            Enviar e-mail de teste
          </Button>
          {motivoSemTeste && <span className="text-xs text-base-content/60">{motivoSemTeste}</span>}
        </div>
      </form>
    </Card>
  )
}

/** Tela do admin: servidor SMTP que manda os códigos de recuperação de senha. */
function ConfiguracoesEmail() {
  const consulta = useQuery(configuracaoSmtpQueryOptions())

  return (
    <main className="min-h-screen space-y-5 bg-base-100 px-4 py-6 sm:px-6">
      <PageHeader
        title="Configurações de e-mail"
        subtitle="Servidor que envia os códigos de recuperação de senha"
      />

      {consulta.isError ? (
        <ErrorState
          title="Não foi possível carregar a configuração de e-mail"
          message={mensagemDeErro(consulta.error)}
          retrying={consulta.isFetching}
          onRetry={() => void consulta.refetch()}
        />
      ) : consulta.isPending ? (
        <div className="skeleton h-80 w-full" aria-label="Carregando" />
      ) : (
        <FormularioDeSmtp configuracao={consulta.data} />
      )}
    </main>
  )
}

export default ConfiguracoesEmail
