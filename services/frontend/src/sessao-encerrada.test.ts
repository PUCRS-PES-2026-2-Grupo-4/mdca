import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { describe, expect, it, vi } from 'vitest'
import { financeiroRoute } from './pages/financeiro/route.tsx'
import { gestaoRoute } from './pages/gestao/route.tsx'
import { exigeSessao, tratarFimDaSessao, type Roteador } from './sessao-encerrada.ts'

// Rotas com a mesma forma das do app. As de verdade não vêm inteiras: telas como a galeria de
// componentes podem importar Web Components, que não carregam em Node.
const raiz = createRootRoute()
const modulo = createRoute({ getParentRoute: () => raiz, path: 'modulo', staticData: { exigeSessao: true } })
const arvore = raiz.addChildren([
  createRoute({ getParentRoute: () => raiz, path: 'login' }),
  createRoute({ getParentRoute: () => raiz, path: 'componentes' }),
  modulo.addChildren([createRoute({ getParentRoute: () => modulo, path: 'tela' })]),
])
const rotas = createRouter({ routeTree: arvore })

/** Rotas casadas em `pathname`, como o roteador guarda em `state.matches`. */
function casadas(pathname: string) {
  return rotas.matchRoutes(pathname, {})
}

/** Roteador de mentira parado em `url` (em Node o de verdade não navega). Anota a ordem das chamadas. */
function aberto(url: string) {
  const [pathname] = url.split('?')
  const ordem: string[] = []
  const roteador = {
    state: { location: { href: url }, matches: casadas(pathname) },
    navigate: vi.fn<Roteador['navigate']>(async () => {
      ordem.push('navigate')
    }),
    invalidate: vi.fn<Roteador['invalidate']>(async () => {
      ordem.push('invalidate')
    }),
  } satisfies Roteador
  const cache = {
    clear: vi.fn(() => ordem.push('clear')),
    resetQueries: vi.fn(async () => {
      ordem.push('resetQueries')
    }),
  }

  return { roteador, cache, ordem }
}

/** Código-fonte do app, sem executar (algumas telas importam Web Components, que não carregam em Node). */
const FONTES = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./**/*.test.*'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

describe('exigeSessao', () => {
  it('as rotas de layout dos módulos pedem sessão', () => {
    expect(financeiroRoute.options.staticData?.exigeSessao).toBe(true)
    expect(gestaoRoute.options.staticData?.exigeSessao).toBe(true)
  })

  it('a guarda de sessão só entra numa rota pelo protegidaPor, que põe a marca junto', () => {
    // O que vem antes de cada `exigirSessao(`, sem espaços nem quebras de linha.
    const usos = Object.entries(FONTES).flatMap(([arquivo, fonte]) =>
      [...fonte.matchAll(/exigirSessao\(/g)].map(({ index }) => ({
        arquivo,
        antes: fonte.slice(Math.max(0, index - 60), index).replace(/\s+/g, ''),
      })),
    )
    // A definição (`export function exigirSessao(`) não é um uso.
    const naRota = usos.filter(({ antes }) => !antes.endsWith('exportfunction'))

    expect(naRota.filter(({ arquivo }) => arquivo.includes('/route.tsx')).length).toBeGreaterThanOrEqual(2)
    expect(naRota.filter(({ antes }) => !antes.endsWith('protegidaPor('))).toEqual([])
  })

  it('pede sessão quando alguma rota casada pede', () => {
    expect(exigeSessao(casadas('/modulo'))).toBe(true)
    expect(exigeSessao(casadas('/modulo/tela'))).toBe(true)
    expect(exigeSessao(casadas('/login'))).toBe(false)
    expect(exigeSessao(casadas('/componentes'))).toBe(false)
    expect(exigeSessao(casadas('/nao-existe'))).toBe(false)
  })
})

describe('tratarFimDaSessao', () => {
  it('expirou: vai ao login com o aviso e a volta para onde estava, e só então limpa o cache', async () => {
    const { roteador, cache, ordem } = aberto('/modulo/tela?mes=2026-08')

    await tratarFimDaSessao('expirada', roteador, cache)

    expect(roteador.navigate).toHaveBeenCalledTimes(1)
    expect(roteador.navigate).toHaveBeenCalledWith({
      to: '/login',
      search: { redirect: '/modulo/tela?mes=2026-08', sessao: 'expirada' },
    })
    expect(ordem).toEqual(['navigate', 'clear'])
  })

  it('saiu em outra aba: vai ao login sem aviso e sem volta, e limpa o cache', async () => {
    const { roteador, cache, ordem } = aberto('/modulo/tela')

    await tratarFimDaSessao('saiu', roteador, cache)

    expect(roteador.navigate).toHaveBeenCalledWith({ to: '/login', search: {} })
    expect(ordem).toEqual(['navigate', 'clear'])
  })

  it.each(['/componentes', '/login?redirect=%2Fmodulo', '/nao-existe'])(
    'em %s, que não pede sessão, fica onde está e não segue login de outra aba',
    async (url) => {
      const { roteador, cache, ordem } = aberto(url)

      await tratarFimDaSessao('expirada', roteador, cache)
      await tratarFimDaSessao('saiu', roteador, cache)
      await tratarFimDaSessao('trocada', roteador, cache)

      expect(ordem).toEqual([])
    },
  )

  it('trocada numa tela de módulo: zera o cache e roda as guardas de novo, sem ir ao login', async () => {
    const { roteador, cache, ordem } = aberto('/modulo/tela')

    await tratarFimDaSessao('trocada', roteador, cache)

    expect(ordem).toEqual(['resetQueries', 'invalidate'])
  })
})
