import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { servidor } from '../../mocks/node.ts'
import { api } from './index.ts'
import { aoEncerrarSessao, encerrarSessao, gravarSessao, lerSessao, limparSessao, temSessao } from './sessao.ts'

const SESSAO = { accessToken: 'a', refreshToken: 'r' }

describe('sessão', () => {
  it('começa fechada', () => {
    expect(lerSessao()).toBeNull()
    expect(temSessao()).toBe(false)
  })

  it('guarda e apaga os tokens', () => {
    gravarSessao(SESSAO)
    expect(lerSessao()).toEqual(SESSAO)
    expect(temSessao()).toBe(true)

    limparSessao()
    expect(lerSessao()).toBeNull()
  })

  it('encerrar apaga a sessão e avisa quem está ouvindo', () => {
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    gravarSessao(SESSAO)

    encerrarSessao()

    expect(lerSessao()).toBeNull()
    expect(ouvinte).toHaveBeenCalledTimes(1)
    expect(ouvinte).toHaveBeenCalledWith('expirada')

    cancelar()
    encerrarSessao()
    expect(ouvinte).toHaveBeenCalledTimes(1)
  })

  it('limpar pelo botão de sair não dispara o aviso', () => {
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    gravarSessao(SESSAO)

    limparSessao()

    expect(ouvinte).not.toHaveBeenCalled()
    cancelar()
  })
})

/** `localStorage` de mentira: em Node não há um. */
class Armazenamento implements Storage {
  private readonly itens = new Map<string, string>()

  get length() {
    return this.itens.size
  }

  clear() {
    this.itens.clear()
  }

  getItem(chave: string) {
    return this.itens.get(chave) ?? null
  }

  key(indice: number) {
    return [...this.itens.keys()][indice] ?? null
  }

  removeItem(chave: string) {
    this.itens.delete(chave)
  }

  setItem(chave: string, valor: string) {
    this.itens.set(chave, valor)
  }
}

describe('sessão mudada em outra aba', () => {
  const CHAVE = 'mdca:sessao'
  let local: Armazenamento
  let janela: EventTarget

  beforeEach(() => {
    local = new Armazenamento()
    janela = new EventTarget()
    vi.stubGlobal('localStorage', local)
    vi.stubGlobal('addEventListener', janela.addEventListener.bind(janela))
    vi.stubGlobal('removeEventListener', janela.removeEventListener.bind(janela))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  /**
   * Faz `mudar` como se fosse outra aba: o `localStorage` é o mesmo, e o navegador manda o evento
   * `storage` só para as outras abas. Devolve esse evento, para despachar com os ouvintes já ligados.
   */
  function emOutraAba(mudar: () => void, storageArea: Storage = local, chave = CHAVE): Event {
    const oldValue = local.getItem(chave)
    mudar()

    return Object.assign(new Event('storage'), { key: chave, oldValue, newValue: local.getItem(chave), storageArea })
  }

  it('saiu em outra aba: avisa que o usuário saiu', () => {
    gravarSessao(SESSAO)
    const evento = emOutraAba(limparSessao)
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    try {
      janela.dispatchEvent(evento)

      expect(ouvinte).toHaveBeenCalledTimes(1)
      expect(ouvinte).toHaveBeenCalledWith('saiu')
      expect(lerSessao()).toBeNull()
    } finally {
      cancelar()
    }
  })

  it('sessão expirada em outra aba: avisa que expirou', () => {
    gravarSessao(SESSAO)
    const evento = emOutraAba(encerrarSessao)
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    try {
      janela.dispatchEvent(evento)

      expect(ouvinte).toHaveBeenCalledTimes(1)
      expect(ouvinte).toHaveBeenCalledWith('expirada')
      expect(lerSessao()).toBeNull()
      expect(temSessao()).toBe(false)
    } finally {
      cancelar()
    }
  })

  it('sair depois que a sessão já expirou não avisa de novo', () => {
    gravarSessao(SESSAO)
    encerrarSessao()
    const evento = emOutraAba(limparSessao)
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    try {
      janela.dispatchEvent(evento)

      expect(ouvinte).not.toHaveBeenCalled()
    } finally {
      cancelar()
    }
  })

  /** Anota o `Authorization` de cada `GET /teste/sessao`. */
  function anotarTokens(): (string | null)[] {
    const recebidos: (string | null)[] = []
    servidor.use(
      http.get('http://localhost/api/teste/sessao', ({ request }) => {
        recebidos.push(request.headers.get('Authorization'))
        return HttpResponse.json({ ok: true })
      }),
    )
    return recebidos
  }

  it('token renovado em outra aba não avisa, e a próxima requisição usa o novo', async () => {
    const recebidos = anotarTokens()
    gravarSessao(SESSAO)
    // Como a renovação do cliente: mesmo refresh token, access token novo.
    const evento = emOutraAba(() => gravarSessao({ ...SESSAO, accessToken: 'renovado' }))
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    try {
      janela.dispatchEvent(evento)
      await api.get('/teste/sessao')

      expect(ouvinte).not.toHaveBeenCalled()
      expect(recebidos).toEqual(['Bearer renovado'])
    } finally {
      cancelar()
    }
  })

  it('login de novo em outra aba avisa que a sessão foi trocada, e a próxima requisição usa a nova', async () => {
    const recebidos = anotarTokens()
    gravarSessao(SESSAO)
    const evento = emOutraAba(() => gravarSessao({ accessToken: 'outro', refreshToken: 'r2' }))
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    try {
      janela.dispatchEvent(evento)
      await api.get('/teste/sessao')

      expect(ouvinte).toHaveBeenCalledTimes(1)
      expect(ouvinte).toHaveBeenCalledWith('trocada')
      expect(recebidos).toEqual(['Bearer outro'])
    } finally {
      cancelar()
    }
  })

  it('login em outra aba sem sessão antes nesta não avisa', () => {
    encerrarSessao()
    const depoisDeExpirar = emOutraAba(() => gravarSessao(SESSAO))
    limparSessao()
    const depoisDeSair = emOutraAba(() => gravarSessao(SESSAO))
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    try {
      janela.dispatchEvent(depoisDeExpirar)
      janela.dispatchEvent(depoisDeSair)

      expect(ouvinte).not.toHaveBeenCalled()
    } finally {
      cancelar()
    }
  })

  it('outra chave ou outro armazenamento não avisa', () => {
    gravarSessao(SESSAO)
    const outraChave = emOutraAba(() => local.removeItem('tema'), local, 'tema')
    const doSessionStorage = emOutraAba(limparSessao, new Armazenamento())
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    try {
      janela.dispatchEvent(outraChave)
      janela.dispatchEvent(doSessionStorage)

      expect(ouvinte).not.toHaveBeenCalled()
    } finally {
      cancelar()
    }
  })

  /** Evento que `localStorage.clear()` numa aba manda para as outras: sem chave e sem valores. */
  function tudoApagado(storageArea: Storage = local): Event {
    return Object.assign(new Event('storage'), { key: null, oldValue: null, newValue: null, storageArea })
  }

  it('armazenamento apagado em outra aba: avisa que o usuário saiu', () => {
    gravarSessao(SESSAO)
    local.clear()
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    try {
      janela.dispatchEvent(tudoApagado())

      expect(ouvinte).toHaveBeenCalledTimes(1)
      expect(ouvinte).toHaveBeenCalledWith('saiu')
      expect(lerSessao()).toBeNull()
    } finally {
      cancelar()
    }
  })

  it('armazenamento apagado sem levar a sessão não avisa', () => {
    gravarSessao(SESSAO)
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    try {
      // Outro armazenamento (`sessionStorage`) apagado, ou a sessão já gravada de novo.
      janela.dispatchEvent(tudoApagado(new Armazenamento()))
      janela.dispatchEvent(tudoApagado())

      expect(ouvinte).not.toHaveBeenCalled()
      expect(lerSessao()).toEqual(SESSAO)
    } finally {
      cancelar()
    }
  })

  it('sem espaço para a marca de expirada: apaga a sessão e avisa mesmo assim', () => {
    gravarSessao(SESSAO)
    vi.spyOn(local, 'setItem').mockImplementation(() => {
      throw new DOMException('cheio', 'QuotaExceededError')
    })
    const ouvinte = vi.fn()
    const cancelar = aoEncerrarSessao(ouvinte)
    try {
      encerrarSessao()

      expect(local.getItem(CHAVE)).toBeNull()
      expect(lerSessao()).toBeNull()
      expect(ouvinte).toHaveBeenCalledTimes(1)
      expect(ouvinte).toHaveBeenCalledWith('expirada')
    } finally {
      cancelar()
    }
  })

  it('escuta o evento só enquanto alguém ouve o fim da sessão', () => {
    const ligar = vi.fn(janela.addEventListener.bind(janela))
    const desligar = vi.fn(janela.removeEventListener.bind(janela))
    vi.stubGlobal('addEventListener', ligar)
    vi.stubGlobal('removeEventListener', desligar)

    const cancelarUm = aoEncerrarSessao(vi.fn())
    const cancelarOutro = aoEncerrarSessao(vi.fn())
    expect(ligar).toHaveBeenCalledTimes(1)
    expect(ligar).toHaveBeenCalledWith('storage', expect.any(Function))

    cancelarUm()
    expect(desligar).not.toHaveBeenCalled()
    cancelarOutro()
    expect(desligar).toHaveBeenCalledTimes(1)
    expect(desligar).toHaveBeenCalledWith('storage', ligar.mock.calls[0][1])
  })
})
