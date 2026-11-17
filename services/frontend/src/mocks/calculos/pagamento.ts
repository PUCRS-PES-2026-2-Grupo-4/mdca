import type { LinhaTransacao } from '../semente.ts'
import { somarDias, somarMesesNaData } from './datas.ts'

type Recorrencia = NonNullable<LinhaTransacao['recurrence']>

export type Pagamento = {
  /** A transação efetiva, paga, que herda tudo da pendência. */
  paga: Omit<LinhaTransacao, 'id'>
  /** Como a pendência fica: `null` quando ela foi consumida. */
  pendente: Pick<LinhaTransacao, 'date' | 'recurrence'> | null
}

function proximaData(data: string, frequencia: Recorrencia['frequency']): string {
  if (frequencia === 'mensal') return somarMesesNaData(data, 1)

  return somarDias(data, frequencia === 'semanal' ? 7 : 14)
}

/** A próxima ocorrência da série, ou `null` se a recorrência acabou nesta. */
function proximaOcorrencia(pendente: LinhaTransacao): Pagamento['pendente'] {
  if (!pendente.recurrence) return null

  const { frequency, end } = pendente.recurrence
  const data = proximaData(pendente.date, frequency)
  if (end.mode === 'data' && end.value && data > end.value) return null
  if (end.mode === 'ocorrencias') {
    const restantes = Number(end.value) - 1
    if (!(restantes >= 1)) return null

    return { date: data, recurrence: { frequency, end: { mode: 'ocorrencias', value: String(restantes) } } }
  }

  return { date: data, recurrence: pendente.recurrence }
}

/**
 * Registrar o pagamento de uma pendência (contrato 2.1) não é só trocar o status: nasce
 * uma transação paga na data do pagamento, e um planejado, ao ser pago, vira saída.
 * A pendência avulsa é consumida; a recorrente passa para a próxima ocorrência.
 */
export function registrarPagamento(pendente: LinhaTransacao, data: string): Pagamento {
  const dados: Omit<LinhaTransacao, 'id'> & { id?: number } = { ...pendente }
  delete dados.id

  return {
    paga: { ...dados, status: 'pago', date: data, type: pendente.type === 'planejado' ? 'saida' : pendente.type },
    pendente: proximaOcorrencia(pendente),
  }
}
