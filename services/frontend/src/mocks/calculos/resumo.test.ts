import { describe, expect, it } from 'vitest'
import { db } from '../db.ts'
import type { LinhaTransacao } from '../semente.ts'
import { janelaDoOrcamento } from './orcamentos.ts'
import { proximasOcorrencias } from './recorrencias.ts'
import { calcularResumo } from './resumo.ts'
import { saldoPago, saldoProjetado } from './saldos.ts'

const HOJE = '2026-08-25'

function resumoDe(mes: string) {
  return calcularResumo(
    { transacoes: db.transacoes.listar(), orcamentos: db.orcamentos.listar(), projetos: db.projetos.listar() },
    mes,
    HOJE,
  )
}

describe('resumo da Visão geral', () => {
  it('agosto da semente: resultado, projeção e recorrências', () => {
    const resumo = resumoDe('2026-08')

    expect(resumo).toMatchObject({
      incomeCents: 9_120_000,
      expensesCents: 4_589_000,
      receivableCents: 800_000,
      payableCents: 4_260_000,
      projectedBalance30dCents: -1_948_000,
      activeRecurringCount: 7,
    })
  })

  it('a projeção e os próximos vencimentos não dependem do mês consultado; os últimos são do mês', () => {
    const agosto = resumoDe('2026-08')
    const julho = resumoDe('2026-07')

    expect(julho.projectedBalance30dCents).toBe(agosto.projectedBalance30dCents)
    expect(julho.latest.map((linha) => linha.id)).toEqual([74, 75, 76])
    expect(julho.upcoming.map((linha) => linha.id)).toEqual([79, 77, 78])
  })

  it('"últimos" só traz pagos até hoje; "próximos" só pendentes, do mais antigo', () => {
    const { latest, upcoming } = resumoDe('2026-08')

    expect(latest).toHaveLength(3)
    expect(latest.every((linha) => linha.date <= HOJE && linha.status === 'pago')).toBe(true)
    expect(upcoming.every((linha) => linha.status === 'pendente')).toBe(true)
    expect(upcoming.map((linha) => linha.date)).toEqual(['2026-08-05', '2026-08-24', '2026-08-26'])
  })

  it('"últimos" deixa de fora pendentes (atrasados ou do dia) e pagos com data futura (#293)', () => {
    const dados = { transacoes: db.transacoes.listar(), orcamentos: db.orcamentos.listar(), projetos: db.projetos.listar() }

    // 77 (pendente, 24/08) e 79 (pendente, atrasado) não entram; 90 e 91 ainda não aconteceram em 19/08.
    expect(calcularResumo(dados, '2026-08', '2026-08-24').latest.map((linha) => linha.id)).toEqual([91, 90, 89])
    expect(calcularResumo(dados, '2026-08', '2026-08-19').latest.map((linha) => linha.id)).toEqual([89, 88, 87])
  })

  it('"últimos" fica vazio quando nada foi pago até hoje', () => {
    const pendentes = db.transacoes.listar().filter((linha) => linha.status === 'pendente')

    expect(calcularResumo({ transacoes: pendentes, orcamentos: [], projetos: [] }, '2026-08', HOJE).latest).toEqual([])
  })

  it('categorias em ordem decrescente de valor', () => {
    const { expensesByCategory, incomeByCategory } = resumoDe('2026-08')

    expect(expensesByCategory).toEqual([
      { categoryId: 6, amountCents: 2_850_000 },
      { categoryId: 7, amountCents: 1_419_000 },
      { categoryId: 9, amountCents: 320_000 },
    ])
    expect(incomeByCategory.map((fatia) => fatia.categoryId)).toEqual([2, 3, 1, 4])
  })

  it('por projeto: só quem movimentou no mês, na ordem dos projetos', () => {
    expect(resumoDe('2026-08').byProject.map((linha) => linha.projectId)).toEqual([5, 1, 2, 3, 4])
    expect(resumoDe('2026-07').byProject).toEqual([
      { projectId: 5, incomeCents: 0, expensesCents: 3_480_000, receivableCents: 0, payableCents: 0 },
      { projectId: 1, incomeCents: 2_500_000, expensesCents: 0, receivableCents: 0, payableCents: 0 },
    ])
  })

  it('o uso do orçamento acompanha a janela do orçamento em torno do mês', () => {
    const inclusaoDigital = (mes: string) => resumoDe(mes).budgetUsage.find((uso) => uso.projectId === 3)

    expect(inclusaoDigital('2026-08')).toEqual({ projectId: 3, totalCents: 4_000_000, spentCents: 2_850_000 })
    expect(inclusaoDigital('2026-07')?.spentCents).toBe(0)
  })

  it('mês sem movimento devolve zeros e listas vazias', () => {
    const resumo = resumoDe('2025-01')

    expect(resumo).toMatchObject({ incomeCents: 0, expensesCents: 0, receivableCents: 0, payableCents: 0 })
    expect(resumo.byProject).toEqual([])
    expect(resumo.expensesByCategory).toEqual([])
  })
})

describe('saldos', () => {
  it('saldo pago soma entradas e subtrai saídas pagas de todos os meses', () => {
    expect(saldoPago(db.transacoes.listar())).toBe(3_551_000)
  })

  it('a projeção cresce com a janela: pendentes vencidos entram em todos os marcos', () => {
    const linhas = db.transacoes.listar()

    expect(saldoProjetado(linhas, HOJE, 0)).toBe(1_151_000)
    expect(saldoProjetado(linhas, HOJE, 7)).toBe(-109_000)
    expect(saldoProjetado(linhas, HOJE, 14)).toBe(-2_389_000)
    expect(saldoProjetado(linhas, HOJE, 30)).toBe(-1_948_000)
  })
})

describe('recorrências', () => {
  const base: LinhaTransacao = {
    id: 1,
    description: 'Recorrente',
    type: 'saida',
    status: 'pago',
    amountCents: 100,
    date: '2026-08-05',
    categoryId: 6,
    projectId: 5,
    accountId: 1,
    partnerId: null,
    notes: '',
    recurrence: { frequency: 'mensal', end: { mode: 'nunca' } },
    cancelReason: null,
  }

  it('mensal projeta o mesmo dia dos meses seguintes, depois de "desde"', () => {
    expect(proximasOcorrencias(base, '2026-08-25', '2026-10-31')).toEqual(['2026-09-05', '2026-10-05'])
  })

  it('semanal e quinzenal andam de 7 e de 14 dias', () => {
    const semanal = { ...base, recurrence: { ...base.recurrence!, frequency: 'semanal' as const } }
    const quinzenal = { ...base, recurrence: { ...base.recurrence!, frequency: 'quinzenal' as const } }

    expect(proximasOcorrencias(semanal, '2026-08-05', '2026-08-26')).toEqual(['2026-08-12', '2026-08-19', '2026-08-26'])
    expect(proximasOcorrencias(quinzenal, '2026-08-05', '2026-09-05')).toEqual(['2026-08-19', '2026-09-02'])
  })

  it('respeita o fim por data e por número de ocorrências', () => {
    const ateData = { ...base, recurrence: { ...base.recurrence!, end: { mode: 'data' as const, value: '2026-09-30' } } }
    const duasVezes = { ...base, recurrence: { ...base.recurrence!, end: { mode: 'ocorrencias' as const, value: '2' } } }

    expect(proximasOcorrencias(ateData, '2026-08-25', '2026-12-31')).toEqual(['2026-09-05'])
    expect(proximasOcorrencias(duasVezes, '2026-08-25', '2026-12-31')).toEqual(['2026-09-05'])
    expect(proximasOcorrencias({ ...base, recurrence: null }, '2026-08-25', '2026-12-31')).toEqual([])
  })
})

describe('janela do orçamento', () => {
  it('mensal, semestral e anual em torno do mês', () => {
    expect(janelaDoOrcamento('Mensal', '2026-08')).toEqual({ de: '2026-08-01', ate: '2026-08-31' })
    expect(janelaDoOrcamento('Semestral', '2026-08')).toEqual({ de: '2026-07-01', ate: '2026-12-31' })
    expect(janelaDoOrcamento('Semestral', '2026-03')).toEqual({ de: '2026-01-01', ate: '2026-06-30' })
    expect(janelaDoOrcamento('Anual', '2026-08')).toEqual({ de: '2026-01-01', ate: '2026-12-31' })
  })
})
