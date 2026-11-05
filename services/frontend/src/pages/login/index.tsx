import { useMutation, useQueryClient } from '@tanstack/react-query'
import { getRouteApi, useRouter } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { ApiError, mensagemDeErro } from '../../api/client/index.ts'
import { entrar } from '../../api/services/auth/entrar.ts'
import { modulosPermitidos, moduloDoCaminho } from '../../api/services/auth/modulos.ts'
import { usuarioQueryOptions } from '../../api/services/auth/obter-usuario.ts'
import { sair } from '../../api/services/auth/sair.ts'
import type { Modulo } from '../../api/services/auth/types.ts'
import Logo from '../../components/brand/logo/index.tsx'
import Button from '../../components/buttons/button/index.tsx'
import Card from '../../components/cards/card/index.tsx'
import OptionCard from '../../components/cards/option-card/index.tsx'
import GridIcon from '../../components/icons/grid-icon/index.tsx'
import MoneyIcon from '../../components/icons/money-icon/index.tsx'
import TextField from '../../components/inputs/text-field/index.tsx'
import ThemeToggle from '../../components/toggles/theme-toggle/index.tsx'
import { useTheme } from '../../lib/use-theme.ts'
import { INICIO_DO_MODULO } from '../exigir-sessao.ts'
import './styles.css'

const rota = getRouteApi('/login')

const NOME_DO_MODULO: Record<Modulo, string> = {
  financeiro: 'Gestão Financeira',
  gestao: 'Gestão de Projetos',
}

/** Erro de quem entrou com a senha certa mas não tem papel para o módulo escolhido. */
class SemAcessoAoModulo extends Error {}

function Login() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const search = rota.useSearch()
  const [theme, setTheme] = useTheme()
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [modulo, setModulo] = useState<Modulo | null>(null)
  const [erro, setErro] = useState('')

  const acesso = useMutation({
    mutationFn: async (escolhido: Modulo) => {
      await entrar({ email, senha })
      // Pode haver dados de outro usuário no cache, de uma sessão anterior nesta aba.
      queryClient.clear()

      const usuario = await queryClient.fetchQuery(usuarioQueryOptions())
      if (!modulosPermitidos(usuario.papeis).includes(escolhido)) {
        await sair()
        throw new SemAcessoAoModulo(`Seu usuário não tem acesso ao módulo ${NOME_DO_MODULO[escolhido]}.`)
      }

      return escolhido
    },
    onSuccess: (escolhido) => {
      // Só volta para a URL de origem se ela for do módulo escolhido; senão, início do módulo.
      const origem = search.redirect
      const destino = origem && moduloDoCaminho(origem) === escolhido ? origem : INICIO_DO_MODULO[escolhido]

      router.history.push(destino)
    },
    onError: (falha) => {
      if (falha instanceof SemAcessoAoModulo) return setErro(falha.message)
      // O auth-service responde 400 quando o e-mail não tem formato válido: para quem digita, dá no mesmo.
      if (falha instanceof ApiError && (falha.status === 400 || falha.status === 401)) {
        return setErro('Credenciais inválidas.')
      }
      // 5xx no login é o auth-service (ou o proxy até ele) fora do ar.
      if (falha instanceof ApiError && falha.status >= 500) return setErro('Não foi possível falar com o servidor.')
      setErro(mensagemDeErro(falha))
    },
  })

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!email || !senha) {
      setErro('Preencha e-mail e senha.')
      return
    }
    if (!modulo) {
      setErro('Selecione o módulo de acesso.')
      return
    }

    setErro('')
    acesso.mutate(modulo)
  }

  const aviso = erro || (search.sessao === 'expirada' && !acesso.isPending ? 'Sua sessão expirou. Entre de novo.' : '')
  const corDoBotao = modulo === 'gestao' ? 'primary' : modulo === 'financeiro' ? 'secondary' : 'default'

  return (
    <main className="flex min-h-screen items-center justify-center bg-base-100 px-4 py-10">
      <div className="fixed top-5 right-6">
        <ThemeToggle theme={theme} onChange={setTheme} />
      </div>

      <div className="w-full max-w-md">
        <header className="mb-10 text-center">
          <Logo className="mb-5" />
          <h1 className="mb-1.5 text-3xl">Plataforma de Gestão</h1>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-base-content/50">
            Sistema Integrado
          </p>
        </header>

        <Card className="p-2">
          <form onSubmit={handleSubmit} noValidate>
            <div className="mb-6 space-y-2">
              <TextField
                label="E-mail"
                type="email"
                autoComplete="email"
                placeholder="usuario@empresa.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
              <TextField
                label="Senha"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                value={senha}
                onChange={(event) => setSenha(event.target.value)}
              />
            </div>

            <fieldset className="mb-6">
              <legend className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-base-content/50">
                Módulo de acesso
              </legend>
              <div role="radiogroup" className="grid grid-cols-2 gap-3">
                <OptionCard
                  icon={<GridIcon />}
                  eyebrow="Gestão de"
                  title="Projetos"
                  color="primary"
                  selected={modulo === 'gestao'}
                  onSelect={() => setModulo('gestao')}
                />
                <OptionCard
                  icon={<MoneyIcon />}
                  eyebrow="Gestão"
                  title="Financeira"
                  color="secondary"
                  selected={modulo === 'financeiro'}
                  onSelect={() => setModulo('financeiro')}
                />
              </div>
            </fieldset>

            {aviso && (
              <p role="alert" className="mb-4 text-center text-xs text-error">
                {aviso}
              </p>
            )}

            <Button
              type="submit"
              color={corDoBotao}
              block
              loading={acesso.isPending}
              className="uppercase tracking-[0.14em]"
            >
              Acessar
            </Button>

            <div className="mt-5 text-center">
              <a href="#" className="link link-hover text-xs text-base-content/50">
                Esqueceu a senha?
              </a>
            </div>
          </form>
        </Card>

        <p className="mt-8 text-center text-xs text-base-content/25">© 2026 · Plataforma de Gestão Integrada</p>
      </div>
    </main>
  )
}

export default Login
