import type { LancamentoResumido } from '../lancamentos/types.ts'

export type PeriodoDePendencias = 'atrasadas' | 'hoje' | '7d' | '30d' | 'todas'

export type FiltrosDePendencias = {
  periodo: PeriodoDePendencias
  /** Vazio ou ausente: todos os projetos. */
  projetoIds?: number[]
}

/** Pendências de um mesmo vencimento; as que já venceram ficam juntas num grupo só. */
export type GrupoDePendencias = {
  /** Data ISO do vencimento, ou `atrasadas`. */
  chave: string
  atrasadas: boolean
  itens: LancamentoResumido[]
}

export type MetricasDePendencias = {
  /** Saldo do que já foi pago. */
  saldoAtual: number
  aReceber: number
  aPagar: number
  saldoProjetado30d: number
}

export type PontoDaProjecao = {
  /** `atrasadas`, `hoje`, `+7d`, `+14d` ou `+30d`. */
  marco: string
  saldo: number
}

export type BuscaDePendencias = {
  /** Data de hoje segundo o backend, em ISO: é ela que separa "venceu" de "vence". */
  hoje: string
  total: number
  grupos: GrupoDePendencias[]
  metricas: MetricasDePendencias
  projecao: PontoDaProjecao[]
}
