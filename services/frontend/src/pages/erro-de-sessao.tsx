import { useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { mensagemDeErro } from '../api/client/index.ts'
import ErrorState from '../components/feedback/error-state/index.tsx'

/** Tela das rotas de módulo quando não deu para conferir a sessão (ex.: auth-service fora do ar). */
function ErroDeSessao({ error, reset }: ErrorComponentProps) {
  const router = useRouter()

  return (
    <main className="flex min-h-screen items-center justify-center bg-base-100 p-6">
      <ErrorState
        title="Não foi possível conferir o seu acesso"
        message={mensagemDeErro(error)}
        onRetry={() => {
          reset()
          void router.invalidate()
        }}
      />
    </main>
  )
}

export default ErroDeSessao
