import { useState, type ChangeEvent, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '../../../components/buttons/button/index.tsx'
import Card from '../../../components/cards/card/index.tsx'
import { Modal } from '../../../components/modals/modal/index.tsx'
import ConfirmDialog from '../../../components/modals/confirm-dialog/index.tsx'
import { PageHeader } from '../../../components/layout/page-header/index.tsx'
import { ActionBar } from '../../../components/layout/action-bar/index.tsx'
import Select from '../../../components/inputs/select/index.tsx'
import TextField from '../../../components/inputs/text-field/index.tsx'
import DataTable, { type DataTableColumn } from '../../../components/tables/data-table/index.tsx'
import StatusBadge, { type StatusBadgeColor } from '../../../components/badges/status-badge/index.tsx'
import ErrorState from '../../../components/feedback/error-state/index.tsx'
import { useToast } from '../../../components/feedback/toast/toast-context.ts'
import { mensagemDeErro } from '../../../api/client/index.ts'
import { usuarioQueryOptions } from '../../../api/services/auth/obter-usuario.ts'
import { usuariosQueryOptions } from '../../../api/services/auth/usuarios/listar-usuarios.ts'
import { criarUsuario } from '../../../api/services/auth/usuarios/criar-usuario.ts'
import { alterarSenha } from '../../../api/services/auth/usuarios/alterar-senha.ts'
import { alterarStatus } from '../../../api/services/auth/usuarios/alterar-status.ts'
import type { NovoUsuario } from '../../../api/services/auth/usuarios/types.ts'
import type { Papel, StatusDoUsuario, Usuario } from '../../../api/services/auth/types.ts'

/** Limites do auth-service (cadastro e troca de senha). O máximo é o do bcrypt, em bytes; o mínimo, contado em caracteres, é mais estrito que o do servidor. */
const SENHA_MINIMA = 6
const SENHA_MAXIMA_EM_BYTES = 72

const papelConfig: Record<Papel, { label: string; color: StatusBadgeColor }> = {
  admin: { label: 'Administrador', color: 'primary' },
  gestao: { label: 'Gestão', color: 'info' },
  financeiro: { label: 'Financeiro', color: 'secondary' },
}

const papelOptions = (['gestao', 'financeiro', 'admin'] as const).map((papel) => ({
  value: papel,
  label: papelConfig[papel].label,
}))

const statusConfig: Record<StatusDoUsuario, { label: string; color: StatusBadgeColor }> = {
  ativo: { label: 'Ativo', color: 'success' },
  inativo: { label: 'Inativo', color: 'neutral' },
  banido: { label: 'Banido', color: 'error' },
}

type CadastroState = {
  nome: string
  email: string
  papel: Papel
  senha: string
  confirmacao: string
}

const cadastroVazio: CadastroState = { nome: '', email: '', papel: 'gestao', senha: '', confirmacao: '' }

type SenhaState = { senha: string; confirmacao: string }

const senhaVazia: SenhaState = { senha: '', confirmacao: '' }

type Erros<T> = Partial<Record<keyof T, string>>

function validarSenha({ senha, confirmacao }: SenhaState): Erros<SenhaState> {
  const erros: Erros<SenhaState> = {}
  if (senha.length < SENHA_MINIMA) erros.senha = `A senha deve ter pelo menos ${SENHA_MINIMA} caracteres.`
  else if (new TextEncoder().encode(senha).length > SENHA_MAXIMA_EM_BYTES) {
    erros.senha = `A senha deve ter no máximo ${SENHA_MAXIMA_EM_BYTES} bytes (letras acentuadas contam 2).`
  }
  if (confirmacao !== senha) erros.confirmacao = 'As senhas não conferem.'
  return erros
}

function obterIniciais(nome: string): string {
  const partes = nome.trim().split(/[\s._-]+/).filter(Boolean)
  const primeira = partes[0]?.[0] ?? ''
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : ''
  return (primeira + ultima).toUpperCase()
}

function GestaoUsuarios() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const { data: euMesmo } = useQuery(usuarioQueryOptions())
  const usuariosQuery = useQuery(usuariosQueryOptions())
  const usuarios = usuariosQuery.data ?? []

  const [cadastroAberto, setCadastroAberto] = useState(false)
  const [cadastro, setCadastro] = useState<CadastroState>(cadastroVazio)
  const [errosCadastro, setErrosCadastro] = useState<Erros<CadastroState>>({})

  const [usuarioDaSenha, setUsuarioDaSenha] = useState<Usuario | null>(null)
  const [senha, setSenha] = useState<SenhaState>(senhaVazia)
  const [errosSenha, setErrosSenha] = useState<Erros<SenhaState>>({})

  const [usuarioParaDesativar, setUsuarioParaDesativar] = useState<Usuario | null>(null)

  const invalidarUsuarios = () => queryClient.invalidateQueries({ queryKey: usuariosQueryOptions().queryKey })
  const avisarErro = (padrao: string) => (erro: unknown) => showToast(mensagemDeErro(erro, padrao), 'error')

  const criar = useMutation({
    mutationFn: (dados: NovoUsuario) => criarUsuario(dados),
    onSuccess: async (novo) => {
      await invalidarUsuarios()
      setCadastroAberto(false)
      showToast(`Usuário ${novo.nome} cadastrado.`)
    },
    onError: avisarErro('Erro ao cadastrar usuário.'),
  })

  const trocarSenha = useMutation({
    mutationFn: ({ id, nova }: { id: number; nome: string; nova: string }) => alterarSenha(id, nova),
    onSuccess: (_, { nome }) => {
      setUsuarioDaSenha(null)
      showToast(`Senha de ${nome} alterada.`)
    },
    onError: avisarErro('Erro ao alterar a senha.'),
  })

  const trocarStatus = useMutation({
    mutationFn: ({ id, status }: { id: number; status: StatusDoUsuario }) => alterarStatus(id, status),
    onSuccess: async (usuario) => {
      await invalidarUsuarios()
      showToast(usuario.status === 'ativo' ? `${usuario.nome} reativado.` : `${usuario.nome} desativado.`)
    },
    onError: avisarErro('Erro ao alterar o status do usuário.'),
  })

  const abrirCadastro = () => {
    setCadastro(cadastroVazio)
    setErrosCadastro({})
    setCadastroAberto(true)
  }

  const abrirTrocaDeSenha = (usuario: Usuario) => {
    setSenha(senhaVazia)
    setErrosSenha({})
    setUsuarioDaSenha(usuario)
  }

  function campoDoCadastro<K extends keyof CadastroState>(campo: K) {
    return (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const valor = event.target.value as CadastroState[K]
      setCadastro((atual) => ({ ...atual, [campo]: valor }))
    }
  }

  function campoDaSenha<K extends keyof SenhaState>(campo: K) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const valor = event.target.value
      setSenha((atual) => ({ ...atual, [campo]: valor }))
    }
  }

  const enviarCadastro = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const erros: Erros<CadastroState> = validarSenha(cadastro)
    if (!cadastro.nome.trim()) erros.nome = 'Informe o nome de usuário.'
    if (!/^\S+@\S+\.\S+$/.test(cadastro.email.trim())) erros.email = 'Informe um e-mail válido.'
    setErrosCadastro(erros)
    if (Object.keys(erros).length > 0) return

    criar.mutate({ nome: cadastro.nome, email: cadastro.email, senha: cadastro.senha, papel: cadastro.papel })
  }

  const enviarSenha = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!usuarioDaSenha) return
    const erros = validarSenha(senha)
    setErrosSenha(erros)
    if (Object.keys(erros).length > 0) return

    trocarSenha.mutate({ id: usuarioDaSenha.id, nome: usuarioDaSenha.nome, nova: senha.senha })
  }

  const confirmarDesativacao = () => {
    if (!usuarioParaDesativar) return
    trocarStatus.mutate(
      { id: usuarioParaDesativar.id, status: 'inativo' },
      { onSettled: () => setUsuarioParaDesativar(null) },
    )
  }

  const ehEuMesmo = (usuario: Usuario) => usuario.id === euMesmo?.id

  const columns: DataTableColumn<Usuario>[] = [
    {
      key: 'nome',
      header: 'Usuário',
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-semibold text-primary">
            {obterIniciais(row.nome)}
          </span>
          <span className="font-semibold">{row.nome}</span>
          {ehEuMesmo(row) && <span className="text-xs text-base-content/60">(você)</span>}
        </div>
      ),
    },
    { key: 'email', header: 'E-mail' },
    {
      key: 'papeis',
      header: 'Papel',
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {row.papeis.map((papel) => (
            <StatusBadge key={papel} label={papelConfig[papel].label} color={papelConfig[papel].color} />
          ))}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge label={statusConfig[row.status].label} color={statusConfig[row.status].color} />,
    },
    {
      key: 'acoes',
      header: '',
      align: 'right',
      render: (row) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="ghost" onClick={() => abrirTrocaDeSenha(row)} aria-label={`Alterar senha de ${row.nome}`}>
            Alterar senha
          </Button>
          {row.status === 'ativo' ? (
            // Desativar a si mesmo trancaria o admin fora da tela.
            !ehEuMesmo(row) && (
              <Button
                size="sm"
                variant="ghost"
                className="hover:text-error"
                onClick={() => setUsuarioParaDesativar(row)}
                aria-label={`Desativar ${row.nome}`}
              >
                Desativar
              </Button>
            )
          ) : (
            <Button
              size="sm"
              variant="ghost"
              color="primary"
              disabled={trocarStatus.isPending}
              onClick={() => trocarStatus.mutate({ id: row.id, status: 'ativo' })}
              aria-label={`Reativar ${row.nome}`}
            >
              Reativar
            </Button>
          )}
        </div>
      ),
    },
  ]

  const trocandoAPropria = usuarioDaSenha !== null && ehEuMesmo(usuarioDaSenha)

  return (
    <main className="min-h-screen space-y-5 bg-base-100 px-4 py-6 sm:px-6">
      <PageHeader title="Usuários" subtitle="Contas de acesso à plataforma" />
      <div className="mt-2 justify-end">
        <ActionBar
          rightContent={
            <Button color="primary" onClick={abrirCadastro} className="self-start sm:self-auto">
              + Cadastrar
            </Button>
          }
        />
      </div>

      {usuariosQuery.isError ? (
        <ErrorState
          title="Não foi possível carregar os usuários"
          message={mensagemDeErro(usuariosQuery.error)}
          retrying={usuariosQuery.isFetching}
          onRetry={() => void usuariosQuery.refetch()}
        />
      ) : (
        <Card
          title={<span className="text-sm font-semibold uppercase tracking-wide">Usuários</span>}
          actions={<span className="text-sm text-base-content/60">{usuarios.length} usuários</span>}
        >
          <DataTable
            columns={columns}
            rows={usuarios}
            getRowId={(row) => row.id}
            loading={usuariosQuery.isPending}
            emptyMessage="Nenhum usuário cadastrado ainda."
          />
        </Card>
      )}

      {/* Os modais não fecham enquanto salvam: o fim de um salvamento antigo fecharia o próximo aberto. */}
      <Modal
        isOpen={cadastroAberto}
        onClose={() => setCadastroAberto(false)}
        travado={criar.isPending}
        title="Cadastrar Usuário"
      >
        <form className="flex flex-col gap-4" onSubmit={enviarCadastro} noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="Nome de usuário *"
              placeholder="maria.silva"
              autoComplete="off"
              value={cadastro.nome}
              onChange={campoDoCadastro('nome')}
              error={errosCadastro.nome}
            />
            <TextField
              label="E-mail *"
              type="email"
              placeholder="email@exemplo.com"
              autoComplete="off"
              value={cadastro.email}
              onChange={campoDoCadastro('email')}
              error={errosCadastro.email}
            />
          </div>

          <Select label="Papel" options={papelOptions} value={cadastro.papel} onChange={campoDoCadastro('papel')} />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="Senha *"
              type="password"
              autoComplete="new-password"
              value={cadastro.senha}
              onChange={campoDoCadastro('senha')}
              error={errosCadastro.senha}
              hint={`Mínimo de ${SENHA_MINIMA} caracteres.`}
            />
            <TextField
              label="Confirmar senha *"
              type="password"
              autoComplete="new-password"
              value={cadastro.confirmacao}
              onChange={campoDoCadastro('confirmacao')}
              error={errosCadastro.confirmacao}
            />
          </div>

          <div className="mt-2 flex gap-3">
            <Button type="submit" color="primary" className="flex-1" loading={criar.isPending}>
              Cadastrar
            </Button>
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              disabled={criar.isPending}
              onClick={() => setCadastroAberto(false)}
            >
              Cancelar
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={usuarioDaSenha !== null}
        onClose={() => setUsuarioDaSenha(null)}
        travado={trocarSenha.isPending}
        title={trocandoAPropria ? 'Alterar minha senha' : `Alterar senha de ${usuarioDaSenha?.nome ?? ''}`}
      >
        <form className="flex flex-col gap-4" onSubmit={enviarSenha} noValidate>
          <p className="text-sm text-base-content/70">
            {trocandoAPropria
              ? 'Você continua conectado nesta sessão. Use a nova senha no próximo login.'
              : 'A senha atual não é exibida. As sessões abertas desse usuário terminam quando o acesso atual expirar.'}
          </p>
          <TextField
            label="Nova senha *"
            type="password"
            autoComplete="new-password"
            value={senha.senha}
            onChange={campoDaSenha('senha')}
            error={errosSenha.senha}
            hint={`Mínimo de ${SENHA_MINIMA} caracteres.`}
          />
          <TextField
            label="Confirmar nova senha *"
            type="password"
            autoComplete="new-password"
            value={senha.confirmacao}
            onChange={campoDaSenha('confirmacao')}
            error={errosSenha.confirmacao}
          />
          <div className="mt-2 flex gap-3">
            <Button type="submit" color="primary" className="flex-1" loading={trocarSenha.isPending}>
              Salvar
            </Button>
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              disabled={trocarSenha.isPending}
              onClick={() => setUsuarioDaSenha(null)}
            >
              Cancelar
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={usuarioParaDesativar !== null}
        title="Desativar Usuário"
        message={
          <>
            Desativar <strong className="text-base-content">{usuarioParaDesativar?.nome}</strong>? A conta continua
            registrada e pode ser reativada depois.
          </>
        }
        cancelLabel="Cancelar"
        confirmLabel="Sim, desativar"
        tone="danger"
        loading={trocarStatus.isPending}
        onConfirm={confirmarDesativacao}
        onCancel={() => setUsuarioParaDesativar(null)}
      />
    </main>
  )
}

export default GestaoUsuarios
