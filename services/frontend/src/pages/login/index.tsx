import { useMutation, useQueryClient } from '@tanstack/react-query'
import { getRouteApi, Link, useRouter } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { ApiError, mensagemDeErro } from '../../api/client/index.ts'
import { entrar } from '../../api/services/auth/entrar.ts'
import { modulosPermitidos, moduloDoCaminho } from '../../api/services/auth/modulos.ts'
import { usuarioQueryOptions } from '../../api/services/auth/obter-usuario.ts'
import { sair } from '../../api/services/auth/sair.ts'
import type { Modulo } from '../../api/services/auth/types.ts'
import Button from '../../components/buttons/button/index.tsx'
import OptionCard from '../../components/cards/option-card/index.tsx'
import GridIcon from '../../components/icons/grid-icon/index.tsx'
import MoneyIcon from '../../components/icons/money-icon/index.tsx'
import TextField from '../../components/inputs/text-field/index.tsx'
import AuthLayout from '../../components/layout/auth-layout/index.tsx'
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
  const senhaRedefinida = search.senha === 'redefinida' && !acesso.isPending
  const corDoBotao = modulo === 'gestao' ? 'primary' : modulo === 'financeiro' ? 'secondary' : 'default'

  return (
    <AuthLayout>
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
        {!aviso && senhaRedefinida && (
          <p role="status" className="mb-4 text-center text-xs text-success">
            Senha redefinida. Entre com a nova senha.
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
          <Link to="/recuperar-senha" className="link link-hover text-xs text-base-content/50">
            Esqueci minha senha
          </Link>
        </div>
      </form>
    </AuthLayout>
  )
}

export default Login
