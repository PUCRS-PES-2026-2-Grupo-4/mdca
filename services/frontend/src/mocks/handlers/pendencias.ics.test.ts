import { describe, expect, it } from 'vitest'
import { armarFalha } from '../falhas.ts'

const BASE = 'http://localhost/api/financeiro/transactions/pending/export.ics'

const exportar = (query = '') => fetch(`${BASE}${query}`, { method: 'POST' })

const eventos = (calendario: string) => calendario.match(/BEGIN:VEVENT/g)?.length ?? 0

describe('mock server: POST /transactions/pending/export.ics (contrato 2.4)', () => {
  it('responde text/calendar para baixar, com o nome do arquivo', async () => {
    const resposta = await exportar()
    const calendario = await resposta.text()

    expect(resposta.status).toBe(200)
    expect(resposta.headers.get('Content-Type')).toContain('text/calendar')
    expect(resposta.headers.get('Content-Disposition')).toBe('attachment; filename="2026-08-25-30d-all.ics"')
    expect(calendario.startsWith('BEGIN:VCALENDAR')).toBe(true)
    expect(eventos(calendario)).toBe(7)
    expect(calendario).toContain('DTSTART;VALUE=DATE:20260805')
  })

  it('nomeia o arquivo com o período e o slug de cada projeto filtrado', async () => {
    const nome = async (query: string) => (await exportar(query)).headers.get('Content-Disposition')

    expect(await nome('?period=todas&projectId=1')).toBe('attachment; filename="2026-08-25-todas-reforco-escolar.ics"')
    expect(await nome('?projectId=4,99')).toBe('attachment; filename="2026-08-25-30d-saude-em-movimento-projeto-99.ics"')
  })

  it('não aceita GET', async () => {
    expect((await fetch(BASE)).status).toBe(501)
  })

  it('usa os mesmos filtros da busca', async () => {
    const texto = async (query: string) => (await exportar(query)).text()

    expect(eventos(await texto('?period=atrasadas'))).toBe(2)
    expect(eventos(await texto('?period=todas'))).toBe(8)
    expect(eventos(await texto('?period=todas&projectId=1'))).toBe(3)
    expect(eventos(await texto('?period=hoje'))).toBe(0)
  })

  it('parâmetro inválido é 400 em JSON, como na busca', async () => {
    const resposta = await exportar('?period=mes')

    expect(resposta.status).toBe(400)
    expect((await resposta.json()).error).toContain('period')
  })

  it('respeita a falha forçada', async () => {
    armarFalha({ metodo: 'POST', caminho: '/transactions/pending/export.ics', status: 500, vezes: 1 })

    expect((await exportar()).status).toBe(500)
  })
})
