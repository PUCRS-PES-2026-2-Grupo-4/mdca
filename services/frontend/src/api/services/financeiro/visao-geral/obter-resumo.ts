import { queryOptions } from '@tanstack/react-query'
import { HOJE_MOCK, lerLancamentos, lerProjetos, simularLatencia } from '../lancamentos/mock-db.ts'
import type { Lancamento } from '../lancamentos/types.ts'
import { lerOrcamentos } from '../orcamentos/mock-db.ts'

export type ResultadoDoMes = {
  entradas: number
  saidas: number
  saldo: number
  /** Soma dos pendentes do mês, de qualquer tipo. */
  planejado: number
  /** Saldo pago + pendentes e recorrências previstos para os próximos 30 dias. */
  saldoProjetado30d: number
}

export type FatiaPorCategoria = { categoriaId: number; categoria: string; valor: number; pct: number }

export type UsoDoOrcamento = { projetoId: number; projeto: string; total: number; gasto: number; pct: number }

export type ResultadoDoProjeto = {
  projetoId: number
  projeto: string
  receitas: number
  despesas: number
  saldo: number
  planejado: number
}

export type ResumoFinanceiro = {
  mes: string
  resultado: ResultadoDoMes
  ultimos: Lancamento[]
  recorrentesAtivos: number
  proximosVencimentos: Lancamento[]
  orcamentos: UsoDoOrcamento[]
  gastosPorCategoria: FatiaPorCategoria[]
  receitasPorCategoria: FatiaPorCategoria[]
  porProjeto: ResultadoDoProjeto[]
  totalPorProjeto: Omit<ResultadoDoProjeto, 'projetoId' | 'projeto'>
}

const DIAS_DA_PROJECAO = 30

// Datas ISO (aaaa-mm-dd) em UTC, para não depender do fuso de quem roda.
function paraData(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`)
}

function paraIso(data: Date): string {
  return data.toISOString().slice(0, 10)
}

function somarDias(iso: string, dias: number): string {
  const data = paraData(iso)
  data.setUTCDate(data.getUTCDate() + dias)

  return paraIso(data)
}

function somarMesesNaData(iso: string, meses: number): string {
  const data = paraData(iso)
  data.setUTCMonth(data.getUTCMonth() + meses)

  return paraIso(data)
}

/** Entrada soma; saída e planejado (despesa prevista) subtraem. */
function comSinal(lancamento: Lancamento): number {
  return lancamento.tipo === 'entrada' ? lancamento.valor : -lancamento.valor
}

function somar(lancamentos: Lancamento[]): number {
  return lancamentos.reduce((total, lancamento) => total + lancamento.valor, 0)
}

/** Datas das próximas ocorrências de um lançamento recorrente, depois de `desde` e até `ate`. */
function proximasOcorrencias(lancamento: Lancamento, desde: string, ate: string): string[] {
  if (!lancamento.recorrente || !lancamento.frequencia) return []

  const fim = lancamento.fimRecorrencia
  const limiteData = fim?.modo === 'data' && fim.valor ? fim.valor : ate
  const limiteOcorrencias = fim?.modo === 'ocorrencias' && fim.valor ? Number(fim.valor) : Infinity

  const datas: string[] = []
  let data = lancamento.data
  // A própria data do lançamento é a 1ª ocorrência.
  for (let ocorrencia = 2; ocorrencia <= limiteOcorrencias; ocorrencia += 1) {
    if (lancamento.frequencia === 'mensal') data = somarMesesNaData(lancamento.data, ocorrencia - 1)
    else data = somarDias(data, lancamento.frequencia === 'semanal' ? 7 : 14)

    if (data > ate || data > limiteData) break
    if (data > desde) datas.push(data)
  }

  return datas
}

/**
 * Recorrências repetidas no mock (ex.: a folha de julho e a de agosto) são a
 * mesma série; só a mais recente projeta o futuro.
 */
function ultimaDeCadaSerie(lancamentos: Lancamento[]): Lancamento[] {
  const series = new Map<string, Lancamento>()
  for (const lancamento of lancamentos) {
    if (!lancamento.recorrente || lancamento.status === 'cancelado') continue
    const chave = [lancamento.tipo, lancamento.categoriaId, lancamento.projetoId, lancamento.valor, lancamento.frequencia].join('|')
    const atual = series.get(chave)
    if (!atual || lancamento.data > atual.data) series.set(chave, lancamento)
  }

  return [...series.values()]
}

function porCategoria(lancamentos: Lancamento[]): FatiaPorCategoria[] {
  const total = somar(lancamentos)
  const fatias = new Map<number, FatiaPorCategoria>()
  for (const lancamento of lancamentos) {
    const fatia = fatias.get(lancamento.categoriaId) ?? {
      categoriaId: lancamento.categoriaId,
      categoria: lancamento.categoria,
      valor: 0,
      pct: 0,
    }
    fatia.valor += lancamento.valor
    fatias.set(lancamento.categoriaId, fatia)
  }

  return [...fatias.values()]
    .map((fatia) => ({ ...fatia, pct: total ? (fatia.valor / total) * 100 : 0 }))
    .sort((a, b) => b.valor - a.valor)
}

function calcularResumo(mes: string, hoje: string): ResumoFinanceiro {
  const ativos = lerLancamentos().filter((lancamento) => lancamento.status !== 'cancelado')
  const pagos = ativos.filter((lancamento) => lancamento.status === 'pago')
  const pendentes = ativos.filter((lancamento) => lancamento.status === 'pendente')

  const doMes = (lancamento: Lancamento) => lancamento.data.startsWith(mes)
  const entradasDoMes = pagos.filter((lancamento) => doMes(lancamento) && lancamento.tipo === 'entrada')
  const saidasDoMes = pagos.filter((lancamento) => doMes(lancamento) && lancamento.tipo === 'saida')
  const pendentesDoMes = pendentes.filter(doMes)

  const fimDaJanela = somarDias(hoje, DIAS_DA_PROJECAO)
  const saldoPago = pagos.reduce((total, lancamento) => total + comSinal(lancamento), 0)
  const pendentesNaJanela = pendentes
    .filter((lancamento) => lancamento.data >= hoje && lancamento.data <= fimDaJanela)
    .reduce((total, lancamento) => total + comSinal(lancamento), 0)
  const recorrenciasNaJanela = ultimaDeCadaSerie(ativos).reduce(
    (total, lancamento) =>
      total + proximasOcorrencias(lancamento, hoje, fimDaJanela).length * comSinal(lancamento),
    0,
  )

  const entradas = somar(entradasDoMes)
  const saidas = somar(saidasDoMes)

  const orcamentos = lerOrcamentos().map((orcamento) => {
    const gasto = somar(
      pagos.filter((lancamento) => lancamento.tipo === 'saida' && lancamento.projetoId === orcamento.projetoId),
    )

    return {
      projetoId: orcamento.projetoId,
      projeto: orcamento.title,
      total: orcamento.budgetAmount,
      gasto,
      pct: orcamento.budgetAmount ? (gasto / orcamento.budgetAmount) * 100 : 0,
    }
  })

  const porProjeto = lerProjetos().map((projeto) => {
    const doProjeto = (lancamento: Lancamento) => lancamento.projetoId === projeto.id
    const receitas = somar(entradasDoMes.filter(doProjeto))
    const despesas = somar(saidasDoMes.filter(doProjeto))

    return {
      projetoId: projeto.id,
      projeto: projeto.nome,
      receitas,
      despesas,
      saldo: receitas - despesas,
      planejado: somar(pendentesDoMes.filter(doProjeto)),
    }
  }).filter((linha) => linha.receitas || linha.despesas || linha.planejado)

  const totalPorProjeto = porProjeto.reduce(
    (total, linha) => ({
      receitas: total.receitas + linha.receitas,
      despesas: total.despesas + linha.despesas,
      saldo: total.saldo + linha.saldo,
      planejado: total.planejado + linha.planejado,
    }),
    { receitas: 0, despesas: 0, saldo: 0, planejado: 0 },
  )

  return {
    mes,
    resultado: {
      entradas,
      saidas,
      saldo: entradas - saidas,
      planejado: somar(pendentesDoMes),
      saldoProjetado30d: saldoPago + pendentesNaJanela + recorrenciasNaJanela,
    },
    // Só o que já aconteceu: lançamentos com data futura ficam em "próximos vencimentos".
    ultimos: ativos
      .filter((lancamento) => lancamento.data <= hoje)
      .sort((a, b) => b.data.localeCompare(a.data))
      .slice(0, 3),
    recorrentesAtivos: ultimaDeCadaSerie(ativos).length,
    proximosVencimentos: [...pendentes].sort((a, b) => a.data.localeCompare(b.data)).slice(0, 3),
    orcamentos,
    gastosPorCategoria: porCategoria(saidasDoMes),
    receitasPorCategoria: porCategoria(entradasDoMes),
    porProjeto,
    totalPorProjeto,
  }
}

// Futuro: GET /financeiro/resumo?mes=aaaa-mm
export async function obterResumoFinanceiro(mes: string): Promise<ResumoFinanceiro> {
  await simularLatencia()

  return calcularResumo(mes, HOJE_MOCK)
}

/**
 * A chave fica sob `['financeiro', 'lancamentos']` de propósito: toda mutação de
 * lançamento já invalida esse prefixo, então o resumo nunca fica velho.
 */
export function resumoFinanceiroQueryOptions(mes: string) {
  return queryOptions({
    queryKey: ['financeiro', 'lancamentos', 'resumo', mes] as const,
    queryFn: () => obterResumoFinanceiro(mes),
  })
}
