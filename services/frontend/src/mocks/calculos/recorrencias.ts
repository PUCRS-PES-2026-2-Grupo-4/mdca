import type { LinhaTransacao } from '../semente.ts'
import { somarDias, somarMesesNaData } from './datas.ts'

/** Datas das próximas ocorrências de uma transação recorrente, depois de `desde` e até `ate`. */
export function proximasOcorrencias(linha: LinhaTransacao, desde: string, ate: string): string[] {
  if (!linha.recurrence) return []

  const { frequency, end } = linha.recurrence
  const limiteData = end.mode === 'data' && end.value ? end.value : ate
  const limiteOcorrencias = end.mode === 'ocorrencias' && end.value ? Number(end.value) : Infinity

  const datas: string[] = []
  let data = linha.date
  // A própria data da transação é a 1ª ocorrência.
  for (let ocorrencia = 2; ocorrencia <= limiteOcorrencias; ocorrencia += 1) {
    if (frequency === 'mensal') data = somarMesesNaData(linha.date, ocorrencia - 1)
    else data = somarDias(data, frequency === 'semanal' ? 7 : 14)

    if (data > ate || data > limiteData) break
    if (data > desde) datas.push(data)
  }

  return datas
}

/**
 * Recorrências repetidas na semente (ex.: a folha de julho e a de agosto) são a
 * mesma série; só a mais recente projeta o futuro.
 */
export function ultimaDeCadaSerie(linhas: LinhaTransacao[]): LinhaTransacao[] {
  const series = new Map<string, LinhaTransacao>()
  for (const linha of linhas) {
    if (!linha.recurrence || linha.status === 'cancelado') continue
    const chave = [linha.type, linha.categoryId, linha.projectId, linha.amountCents, linha.recurrence.frequency].join('|')
    const atual = series.get(chave)
    if (!atual || linha.date > atual.date) series.set(chave, linha)
  }

  return [...series.values()]
}
