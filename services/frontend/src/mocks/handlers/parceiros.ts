import { delay, http, HttpResponse } from 'msw'
import type {
  PartnerPageItemDto,
  PartnerPageResponseDto,
} from '../../api/services/financeiro/contrato.ts'
import { db } from '../db.ts'
import { hoje } from '../relogio.ts'
import { dinheiro } from '../serializar.ts'
import type { LinhaParceiro, LinhaTransacao } from '../semente.ts'
import { EntradaInvalida, validarPartnerInput } from '../validacao.ts'
import { erro, rota } from './rota.ts'

/** Uma contribuição é uma entrada paga ligada ao parceiro. Pendentes não entram nos totais. */
function contribuicoesDe(parceiroId: number): LinhaTransacao[] {
  return db.transacoes
    .listar()
    .filter(
      (linha) =>
        linha.partnerId === parceiroId && linha.type === 'entrada' && linha.status === 'pago',
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
}

function somarMeses(mes: string, passo: number): string {
  const [ano, numero] = mes.split('-').map(Number)
  const data = new Date(Date.UTC(ano, numero - 1 + passo, 1))

  return `${data.getUTCFullYear()}-${String(data.getUTCMonth() + 1).padStart(2, '0')}`
}

function nomeDeProjeto(id: number): string {
  return db.projetos.listar().find((projeto) => projeto.id === id)?.name ?? ''
}

function paraParceiroDaPagina(parceiro: LinhaParceiro): PartnerPageItemDto {
  const contribuicoes = contribuicoesDe(parceiro.id)
  const totalCents = contribuicoes.reduce((soma, linha) => soma + linha.amountCents, 0)
  const mesDeHoje = hoje().slice(0, 7)
  const meses = Array.from({ length: 6 }, (_, indice) => somarMeses(mesDeHoje, indice - 5))

  return {
    id: parceiro.id,
    name: parceiro.name,
    type: parceiro.type,
    email: parceiro.email,
    phone: parceiro.phone,
    recurring: contribuicoes.some((linha) => linha.recurrence !== null),
    total: dinheiro(totalCents),
    contributions: contribuicoes.length,
    lastContribution: contribuicoes[0]?.date ?? null,
    projects: [...new Set(contribuicoes.map((linha) => nomeDeProjeto(linha.projectId)))].filter(Boolean),
    contributionsByMonth: meses.map((mes) => ({
      month: mes,
      amount: dinheiro(
        contribuicoes
          .filter((linha) => linha.date.startsWith(mes))
          .reduce((soma, linha) => soma + linha.amountCents, 0),
      ),
    })),
    history: contribuicoes.map((linha) => ({
      id: linha.id,
      description: linha.description,
      amount: dinheiro(linha.amountCents),
      date: linha.date,
    })),
  }
}

export const parceiros = [
  // Contrato 1.6: a tela de Parceiros recebe os totais já calculados sobre os lançamentos.
  http.get(rota('/pages/parceiros'), async () => {
    await delay()

    const resposta: PartnerPageResponseDto = {
      partners: db.parceiros.listar().map(paraParceiroDaPagina),
    }

    return HttpResponse.json(resposta)
  }),

  // Contrato 2.3: cadastro pelo nome. Nome repetido é `409`, como em categorias.
  http.post(rota('/partners'), async ({ request }) => {
    await delay()

    try {
      const dados = validarPartnerInput(await request.json().catch(() => null))
      if (db.parceiros.listar().some((parceiro) => parceiro.name === dados.name)) {
        return erro(409, 'já existe um parceiro com esse nome')
      }

      const criado = db.parceiros.inserir({
        ...dados,
        type: 'Outro',
        email: '',
        phone: '',
      })

      // O contrato do `POST /partners` devolve só o lookup, não a linha da tela.
      return HttpResponse.json({ id: criado.id, name: criado.name }, { status: 201 })
    } catch (falha) {
      if (falha instanceof EntradaInvalida) return erro(falha.status, falha.message)
      throw falha
    }
  }),
]
