import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { redefinirSenha } from '../../api/services/auth/redefinir-senha.ts'
import Button from '../../components/buttons/button/index.tsx'
import TextField from '../../components/inputs/text-field/index.tsx'
import { mensagemDeFalha, TAMANHO_MINIMO_DA_SENHA, validarNovaSenha, type ErrosDaSenha } from './fluxo.ts'

type EtapaSenhaProps = {
  email: string
  token: string
  onRedefinida: () => void
  /** O token venceu ou já foi usado: só resta pedir outro código. */
  onRecomecar: () => void
}

/** Etapa 3: a senha nova, duas vezes. */
function EtapaSenha({ email, token, onRedefinida, onRecomecar }: EtapaSenhaProps) {
  const [senha, setSenha] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [erros, setErros] = useState<ErrosDaSenha>({})
  const [erro, setErro] = useState('')

  const redefinicao = useMutation({
    mutationFn: redefinirSenha,
    onSuccess: onRedefinida,
    onError: (falha) => setErro(mensagemDeFalha(falha)),
  })

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const encontrados = validarNovaSenha(senha, confirmacao)
    setErros(encontrados)
    setErro('')
    if (encontrados.senha || encontrados.confirmacao) return

    redefinicao.mutate({ token, senha })
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {/* Para o gerenciador de senhas saber de qual conta é a senha nova. */}
      <input type="email" autoComplete="username" value={email} readOnly hidden />

      <div className="space-y-2">
        <TextField
          id="nova-senha"
          label="Nova senha"
          type="password"
          autoComplete="new-password"
          placeholder="••••••••"
          hint={`Pelo menos ${TAMANHO_MINIMO_DA_SENHA} caracteres.`}
          value={senha}
          onChange={(event) => setSenha(event.target.value)}
          error={erros.senha}
          autoFocus
        />
        <TextField
          id="confirmar-nova-senha"
          label="Confirmar nova senha"
          type="password"
          autoComplete="new-password"
          placeholder="••••••••"
          value={confirmacao}
          onChange={(event) => setConfirmacao(event.target.value)}
          error={erros.confirmacao}
        />
      </div>

      {erro && (
        <div role="alert" className="space-y-2 text-center text-xs text-error">
          <p>{erro}</p>
          <button type="button" className="link link-hover text-base-content/60" onClick={onRecomecar}>
            Pedir um novo código
          </button>
        </div>
      )}

      <Button type="submit" color="primary" block loading={redefinicao.isPending}>
        Redefinir senha
      </Button>
    </form>
  )
}

export default EtapaSenha
