import { Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useReducer } from 'react'
import AuthLayout from '../../components/layout/auth-layout/index.tsx'
import EtapaCodigo from './etapa-codigo.tsx'
import EtapaEmail from './etapa-email.tsx'
import EtapaSenha from './etapa-senha.tsx'
import { contando, ESTADO_INICIAL, ETAPAS, recuperacaoReducer, segundosDeEspera, type Etapa } from './fluxo.ts'

const CABECALHO: Record<Etapa, { titulo: string; texto: string }> = {
  email: {
    titulo: 'Recuperar senha',
    texto: 'Informe o e-mail da sua conta. Se ele estiver cadastrado, enviaremos um código de 6 dígitos.',
  },
  codigo: { titulo: 'Digite o código', texto: 'Enviamos um código de 6 dígitos para' },
  senha: { titulo: 'Crie uma nova senha', texto: 'Depois de salvar, entre com a senha nova.' },
}

function RecuperarSenha() {
  const navigate = useNavigate()
  const [estado, despachar] = useReducer(recuperacaoReducer, ESTADO_INICIAL)
  const relogioLigado = contando(estado)

  // A contagem até poder pedir outro código: só corre enquanto houver espera.
  useEffect(() => {
    if (!relogioLigado) return

    const intervalo = setInterval(() => despachar({ tipo: 'tique', agora: Date.now() }), 1000)
    return () => clearInterval(intervalo)
  }, [relogioLigado])

  const codigoEnviado = (email: string, aguardarSegundos: number) =>
    despachar({ tipo: 'codigo-enviado', email, aguardarSegundos, agora: Date.now() })
  const aguardar = (email: string, aguardarSegundos: number) =>
    despachar({ tipo: 'aguardar', email, aguardarSegundos, agora: Date.now() })
  const trocarEmail = () => despachar({ tipo: 'trocar-email' })

  const { titulo, texto } = CABECALHO[estado.etapa]
  const indiceAtual = ETAPAS.findIndex(({ etapa }) => etapa === estado.etapa)

  return (
    <AuthLayout>
      <ul className="steps mb-4 w-full text-xs" aria-label="Etapas">
        {ETAPAS.map(({ etapa, rotulo }, indice) => (
          <li
            key={etapa}
            className={`step ${indice <= indiceAtual ? 'step-primary' : ''}`}
            aria-current={indice === indiceAtual ? 'step' : undefined}
          >
            {rotulo}
          </li>
        ))}
      </ul>

      <header className="mb-4 space-y-1">
        <h2 className="text-xl">{titulo}</h2>
        <p className="text-sm text-base-content/60">
          {texto}
          {estado.etapa === 'codigo' && (
            <>
              {' '}
              <strong className="text-base-content">{estado.email}</strong>, se ele estiver cadastrado.
            </>
          )}
        </p>
      </header>

      {estado.etapa === 'email' && (
        <EtapaEmail
          emailInicial={estado.email}
          segundosDeEspera={(email) => segundosDeEspera(estado, email)}
          onEnviado={codigoEnviado}
          onAguardar={aguardar}
          onJaTenhoCodigo={(email) => despachar({ tipo: 'ja-tenho-codigo', email })}
        />
      )}
      {estado.etapa === 'codigo' && (
        <EtapaCodigo
          email={estado.email}
          segundosParaReenviar={segundosDeEspera(estado, estado.email)}
          onVerificado={(token) => despachar({ tipo: 'codigo-verificado', token })}
          onReenviado={codigoEnviado}
          onAguardar={aguardar}
          onTrocarEmail={trocarEmail}
        />
      )}
      {estado.etapa === 'senha' && estado.token && (
        <EtapaSenha
          email={estado.email}
          token={estado.token}
          onRedefinida={() => void navigate({ to: '/login', search: { senha: 'redefinida' } })}
          onRecomecar={trocarEmail}
        />
      )}

      <div className="mt-5 text-center">
        <Link to="/login" className="link link-hover text-xs text-base-content/50">
          Voltar para o login
        </Link>
      </div>
    </AuthLayout>
  )
}

export default RecuperarSenha
