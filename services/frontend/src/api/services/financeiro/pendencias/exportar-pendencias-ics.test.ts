import { describe, expect, it } from 'vitest'
import { armarFalha } from '../../../../mocks/falhas.ts'
import { exportarPendenciasIcs } from './exportar-pendencias-ics.ts'

describe('exportarPendenciasIcs', () => {
  it('devolve o arquivo com o nome que o servidor sugeriu', async () => {
    const { blob, nome } = await exportarPendenciasIcs({ periodo: '30d' })
    const calendario = await blob.text()

    expect(nome).toBe('pendencias-2026-08-25.ics')
    expect(blob.type).toContain('text/calendar')
    expect(calendario.match(/BEGIN:VEVENT/g)).toHaveLength(7)
  })

  it('exporta com os filtros da tela', async () => {
    const { blob } = await exportarPendenciasIcs({ periodo: 'todas', projetoIds: [1] })

    expect((await blob.text()).match(/BEGIN:VEVENT/g)).toHaveLength(3)
  })

  it('propaga o erro do servidor com a mensagem dele', async () => {
    armarFalha({ metodo: 'GET', caminho: '/transactions/pending/export.ics', status: 500, mensagem: 'fora do ar', vezes: 1 })

    await expect(exportarPendenciasIcs({ periodo: '30d' })).rejects.toMatchObject({ status: 500, message: 'fora do ar' })
  })
})
