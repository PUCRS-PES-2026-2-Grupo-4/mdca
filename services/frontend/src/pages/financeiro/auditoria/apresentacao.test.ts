import { describe, expect, it } from 'vitest'
import { dataHora, descreverMudanca } from './apresentacao.ts'

// O Intl separa "R$" do número com espaço não separável; o teste compara com espaço comum.
const semNbsp = (texto: string) => texto.replace(/\s/g, ' ')

describe('apresentação da auditoria', () => {
  it('descreve cada mudança com o rótulo do campo e os valores formatados', () => {
    expect(semNbsp(descreverMudanca({ campo: 'valor', de: '4100.00', para: '4320.00' }))).toBe(
      'Valor: R$ 4.100,00 → R$ 4.320,00',
    )
    expect(descreverMudanca({ campo: 'data', de: '2026-08-18', para: '2026-08-20' })).toBe('Data: 18/08/2026 → 20/08/2026')
    expect(descreverMudanca({ campo: 'tipo', de: 'planejado', para: 'saida' })).toBe('Tipo: Planejado → Saída')
    expect(descreverMudanca({ campo: 'parceiro', de: null, para: 'Parceiro A' })).toBe('Parceiro: — → Parceiro A')
    expect(descreverMudanca({ campo: 'recorrencia', de: 'mensal', para: null })).toBe('Recorrência: Mensal → —')
  })

  it('mostra data e hora como foram registradas', () => {
    expect(dataHora('2026-08-25T14:32:10-03:00')).toBe('25/08/2026 14:32')
  })
})
