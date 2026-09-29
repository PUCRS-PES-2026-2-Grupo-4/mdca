import { useNavigate } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import Logo from '../../components/brand/logo/index.tsx'
import Button from '../../components/buttons/button/index.tsx'
import Card from '../../components/cards/card/index.tsx'
import OptionCard from '../../components/cards/option-card/index.tsx'
import GridIcon from '../../components/icons/grid-icon/index.tsx'
import MoneyIcon from '../../components/icons/money-icon/index.tsx'
import TextField from '../../components/inputs/text-field/index.tsx'
import ThemeToggle from '../../components/toggles/theme-toggle/index.tsx'
import { useTheme } from '../../lib/use-theme.ts'
import './styles.css'

type Modulo = 'gestao' | 'financeiro'

function Login() {
  const navigate = useNavigate()
  const [theme, setTheme] = useTheme()
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [modulo, setModulo] = useState<Modulo | null>(null)
  const [erro, setErro] = useState('')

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
    navigate({ to: modulo === 'gestao' ? '/gestao/visao-geral' : '/financeiro/visao-geral' })
  }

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

            {erro && (
              <p role="alert" className="mb-4 text-center text-xs text-error">
                {erro}
              </p>
            )}

            <Button type="submit" color={corDoBotao} block className="uppercase tracking-[0.14em]">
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
