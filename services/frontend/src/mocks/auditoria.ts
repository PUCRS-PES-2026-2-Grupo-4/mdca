/**
 * Log de auditoria do mock server (contrato 1.7): cada escrita num lançamento deixa
 * um registro com quem fez, quando e o que mudou. Os handlers de `handlers/transacoes.ts`
 * chamam `registrarAuditoria` depois de gravar.
 */
import { db } from './db.ts'
import { hoje } from './relogio.ts'
import type { AcaoDeAuditoria, LinhaTransacao, MudancaDeAuditoria } from './semente.ts'
import { dinheiro } from './serializar.ts'
import { buscarUsuarioPorId, lerToken, tokenDoCabecalho } from './usuarios.ts'

/** Quem fez a requisição, pelo `sub` do access token. */
function autorDe(request: Request) {
  const token = tokenDoCabecalho(request)
  const sub = token ? lerToken(token)?.sub : undefined
  if (!sub) return { userId: null, userName: 'não identificado', userEmail: '' }

  // Com o auth-service de verdade (`dev:auth`), o mock só conhece os usuários da própria semente.
  const usuario = buscarUsuarioPorId(Number(sub))
  if (!usuario) return { userId: Number(sub) || null, userName: `usuário ${sub}`, userEmail: '' }

  return { userId: usuario.id, userName: usuario.username, userEmail: usuario.email }
}

/** Agora, no fuso da ONG: a data é o "hoje" do mock, a hora é a do relógio. */
function agora(): string {
  const hora = new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Sao_Paulo', hour12: false })

  return `${hoje()}T${hora}-03:00`
}

function nomeDe(linhas: { id: number; name: string }[], id: number | null): string | null {
  if (id === null) return null

  return linhas.find((linha) => linha.id === id)?.name ?? String(id)
}

/** Os campos de um lançamento como aparecem no log: dinheiro em decimal e referências pelo nome. */
function camposDe(linha: LinhaTransacao): Record<string, string | null> {
  return {
    description: linha.description,
    type: linha.type,
    status: linha.status,
    amount: dinheiro(linha.amountCents),
    date: linha.date,
    category: nomeDe(db.categorias.listar(), linha.categoryId),
    project: nomeDe(db.projetos.listar(), linha.projectId),
    account: nomeDe(db.contas.listar(), linha.accountId),
    partner: nomeDe(db.parceiros.listar(), linha.partnerId),
    notes: linha.notes || null,
    recurrence: linha.recurrence?.frequency ?? null,
  }
}

/**
 * O que mudou de `antes` para `depois`, na ordem dos campos do formulário. Sem `antes`
 * (criado) cada campo vem de `null`; sem `depois` (excluído), vai para `null`.
 */
export function mudancasEntre(antes: LinhaTransacao | null, depois: LinhaTransacao | null): MudancaDeAuditoria[] {
  const vazio = (campos: Record<string, string | null>) =>
    Object.fromEntries(Object.keys(campos).map((campo) => [campo, null])) as Record<string, string | null>
  const de = antes ? camposDe(antes) : vazio(camposDe(depois!))
  const para = depois ? camposDe(depois) : vazio(de)

  return Object.keys(de)
    .filter((campo) => de[campo] !== para[campo])
    .map((campo) => ({ field: campo, from: de[campo], to: para[campo] }))
}

type Extras = { reason?: string; changes?: MudancaDeAuditoria[] }

export function registrarAuditoria(
  request: Request,
  action: AcaoDeAuditoria,
  linha: LinhaTransacao,
  { reason, changes = [] }: Extras = {},
): void {
  db.auditoria.inserir({
    at: agora(),
    ...autorDe(request),
    action,
    transactionId: linha.id,
    description: linha.description,
    reason: reason ?? null,
    changes,
  })
}
