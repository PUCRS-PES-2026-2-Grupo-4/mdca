import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ToastProvider from './index.tsx'
import { criarFilaDeToasts, duracaoPadrao } from './fila-de-toasts.ts'
import type { ToastItem } from './toast-context.ts'

function montarFila(duracaoCurta?: number) {
  let atuais: ToastItem[] = []
  const fila = criarFilaDeToasts((toasts) => {
    atuais = toasts
  }, duracaoCurta)

  return { fila, mensagens: () => atuais.map((toast) => toast.message) }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('duracaoPadrao', () => {
  it('sucesso e informação ficam 3 s, ou o tempo curto do provider', () => {
    expect(duracaoPadrao('Lançamento criado.', 'success')).toBe(3000)
    expect(duracaoPadrao('x'.repeat(300), 'info')).toBe(3000)
    expect(duracaoPadrao('Lançamento criado.', 'success', 5000)).toBe(5000)
  })

  it('aviso e erro ficam no mínimo 6 s, crescem 60 ms por caractere e param em 15 s', () => {
    expect(duracaoPadrao('Falhou.', 'warning')).toBe(6000)
    expect(duracaoPadrao('x'.repeat(150), 'error')).toBe(9000)
    expect(duracaoPadrao('x'.repeat(1000), 'warning')).toBe(15000)
  })
})

describe('criarFilaDeToasts', () => {
  it('sucesso some em 3 s', () => {
    const { fila, mensagens } = montarFila()
    fila.mostrar('Lançamento criado.')

    vi.advanceTimersByTime(2999)
    expect(mensagens()).toEqual(['Lançamento criado.'])
    vi.advanceTimersByTime(1)
    expect(mensagens()).toEqual([])
  })

  it('aviso curto fica pelo menos 6 s', () => {
    const { fila, mensagens } = montarFila()
    fila.mostrar('Falhou.', 'warning')

    vi.advanceTimersByTime(5999)
    expect(mensagens()).toEqual(['Falhou.'])
    vi.advanceTimersByTime(1)
    expect(mensagens()).toEqual([])
  })

  it('aviso longo fica mais que o curto', () => {
    const { fila, mensagens } = montarFila()
    const longo = 'x'.repeat(200) // 12 s
    fila.mostrar('Falhou.', 'warning')
    fila.mostrar(longo, 'warning')

    vi.advanceTimersByTime(6000)
    expect(mensagens()).toEqual([longo])
    vi.advanceTimersByTime(5999)
    expect(mensagens()).toEqual([longo])
    vi.advanceTimersByTime(1)
    expect(mensagens()).toEqual([])
  })

  it('respeita a duração pedida em showToast', () => {
    const { fila, mensagens } = montarFila()
    fila.mostrar('Salvo.', 'success', { duration: 10000 })

    vi.advanceTimersByTime(9999)
    expect(mensagens()).toEqual(['Salvo.'])
    vi.advanceTimersByTime(1)
    expect(mensagens()).toEqual([])
  })

  it('fechar tira o toast na hora e só ele', () => {
    const { fila, mensagens } = montarFila()
    const id = fila.mostrar('Primeiro.')
    fila.mostrar('Segundo.')

    fila.fechar(id)

    expect(mensagens()).toEqual(['Segundo.'])
    // O relógio do fechado não dispara depois.
    vi.advanceTimersByTime(3000)
    expect(mensagens()).toEqual([])
  })

  it('o ponteiro em cima pausa, e ao sair o relógio continua de onde parou', () => {
    const { fila, mensagens } = montarFila()
    const id = fila.mostrar('Falhou.', 'warning')

    vi.advanceTimersByTime(4000)
    fila.pausar(id, 'ponteiro')
    vi.advanceTimersByTime(60000)
    expect(mensagens()).toEqual(['Falhou.'])

    fila.retomar(id, 'ponteiro')
    vi.advanceTimersByTime(1999)
    expect(mensagens()).toEqual(['Falhou.'])
    vi.advanceTimersByTime(1)
    expect(mensagens()).toEqual([])
  })

  it('o foco também pausa, e só retoma quando ponteiro e foco saem', () => {
    const { fila, mensagens } = montarFila()
    const id = fila.mostrar('Lançamento criado.')

    fila.pausar(id, 'foco')
    fila.pausar(id, 'ponteiro')
    fila.retomar(id, 'ponteiro')
    vi.advanceTimersByTime(60000)
    expect(mensagens()).toEqual(['Lançamento criado.'])

    fila.retomar(id, 'foco')
    vi.advanceTimersByTime(3000)
    expect(mensagens()).toEqual([])
  })

  it('retomar sem ter pausado não muda o relógio', () => {
    const { fila, mensagens } = montarFila()
    const id = fila.mostrar('Lançamento criado.')

    vi.advanceTimersByTime(2000)
    fila.retomar(id, 'ponteiro')
    vi.advanceTimersByTime(1000)
    expect(mensagens()).toEqual([])
  })

  it('descartar para todos os relógios', () => {
    const { fila, mensagens } = montarFila()
    fila.mostrar('Lançamento criado.')

    fila.descartar()
    vi.advanceTimersByTime(3000)

    expect(vi.getTimerCount()).toBe(0)
    // O provider já saiu da tela: nada é publicado depois.
    expect(mensagens()).toEqual(['Lançamento criado.'])
  })
})

describe('ToastProvider', () => {
  it('a região dos toasts continua sendo um status educado (aria-live polite)', () => {
    const html = renderToStaticMarkup(createElement(ToastProvider, null, 'conteúdo'))

    expect(html).toContain('role="status"')
    expect(html).toContain('aria-live="polite"')
  })
})
