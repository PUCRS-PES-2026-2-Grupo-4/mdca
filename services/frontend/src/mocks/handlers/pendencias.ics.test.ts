import { describe, expect, it } from 'vitest'
import { armarFalha } from '../falhas.ts'

const BASE = 'http://localhost/api/financeiro/transactions/pending/export.ics'

const eventos = (calendario: string) => calendario.match(/BEGIN:VEVENT/g)?.length ?? 0

describe('mock server: GET /transactions/pending/export.ics (contrato 2.4)', () => {
  it('responde text/calendar para baixar, com o nome do arquivo', async () => {
    const resposta = await fetch(BASE)
    const calendario = await resposta.text()

    expect(resposta.status).toBe(200)
    expect(resposta.headers.get('Content-Type')).toContain('text/calendar')
    expect(resposta.headers.get('Content-Disposition')).toBe('attachment; filename="pendencias-2026-08-25.ics"')
    expect(calendario.startsWith('BEGIN:VCALENDAR')).toBe(true)
    expect(eventos(calendario)).toBe(7)
    expect(calendario).toContain('DTSTART;VALUE=DATE:20260805')
  })

  it('usa os mesmos filtros da busca', async () => {
    const texto = async (query: string) => (await fetch(`${BASE}${query}`)).text()

    expect(eventos(await texto('?period=atrasadas'))).toBe(2)
    expect(eventos(await texto('?period=todas'))).toBe(8)
    expect(eventos(await texto('?period=todas&projectId=1'))).toBe(3)
    expect(eventos(await texto('?period=hoje'))).toBe(0)
  })

  it('parâmetro inválido é 400 em JSON, como na busca', async () => {
    const resposta = await fetch(`${BASE}?period=mes`)

    expect(resposta.status).toBe(400)
    expect((await resposta.json()).error).toContain('period')
  })

  it('respeita a falha forçada', async () => {
    armarFalha({ metodo: 'GET', caminho: '/transactions/pending/export.ics', status: 500, vezes: 1 })

    expect((await fetch(BASE)).status).toBe(500)
  })
})
