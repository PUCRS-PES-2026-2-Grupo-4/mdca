import type { ToastItem, ToastOptions, ToastTone } from './toast-context.ts'

/** Confirmações curtas (sucesso, informação) somem neste tempo, salvo outro no provider. */
export const DURACAO_CURTA = 3000

const MS_POR_CARACTERE = 60
const DURACAO_MINIMA_DE_AVISO = 6000
const DURACAO_MAXIMA_DE_AVISO = 15000

/**
 * Aviso e erro pedem leitura: o tempo cresce com o texto (60 ms por caractere), entre 6 e 15 s.
 * Sucesso e informação ficam no tempo curto.
 */
export function duracaoPadrao(message: string, tone: ToastTone, curta = DURACAO_CURTA): number {
  if (tone !== 'warning' && tone !== 'error') return curta

  return Math.min(DURACAO_MAXIMA_DE_AVISO, Math.max(DURACAO_MINIMA_DE_AVISO, message.length * MS_POR_CARACTERE))
}

/** O que segura o toast na tela: o ponteiro em cima, ou o foco num elemento dele. */
export type MotivoDePausa = 'ponteiro' | 'foco'

type Cronometro = {
  restante: number
  inicio: number
  timer?: ReturnType<typeof setTimeout>
  pausas: Set<MotivoDePausa>
}

/**
 * Fila de toasts sem React: cada um some sozinho depois da sua duração, o relógio para
 * enquanto houver um motivo de pausa e recomeça de onde parou. `aoMudar` recebe a lista.
 */
export function criarFilaDeToasts(aoMudar: (toasts: ToastItem[]) => void, duracaoCurta = DURACAO_CURTA) {
  let toasts: ToastItem[] = []
  let proximoId = 1
  const cronometros = new Map<number, Cronometro>()

  const publicar = () => aoMudar(toasts)

  function correr(id: number, cronometro: Cronometro) {
    cronometro.inicio = Date.now()
    cronometro.timer = setTimeout(() => fechar(id), cronometro.restante)
  }

  function mostrar(message: string, tone: ToastTone = 'success', opcoes: ToastOptions = {}): number {
    const id = proximoId++
    toasts = [...toasts, { id, message, tone }]
    const cronometro: Cronometro = {
      restante: opcoes.duration ?? duracaoPadrao(message, tone, duracaoCurta),
      inicio: 0,
      pausas: new Set(),
    }
    cronometros.set(id, cronometro)
    correr(id, cronometro)
    publicar()

    return id
  }

  function fechar(id: number) {
    const cronometro = cronometros.get(id)
    if (!cronometro) return
    clearTimeout(cronometro.timer)
    cronometros.delete(id)
    toasts = toasts.filter((toast) => toast.id !== id)
    publicar()
  }

  function pausar(id: number, motivo: MotivoDePausa) {
    const cronometro = cronometros.get(id)
    if (!cronometro) return
    if (cronometro.pausas.size === 0) {
      clearTimeout(cronometro.timer)
      cronometro.restante -= Date.now() - cronometro.inicio
    }
    cronometro.pausas.add(motivo)
  }

  function retomar(id: number, motivo: MotivoDePausa) {
    const cronometro = cronometros.get(id)
    if (!cronometro || !cronometro.pausas.delete(motivo)) return
    if (cronometro.pausas.size === 0) correr(id, cronometro)
  }

  /** Para todos os relógios (o provider saiu da tela). */
  function descartar() {
    cronometros.forEach((cronometro) => clearTimeout(cronometro.timer))
    cronometros.clear()
    toasts = []
  }

  return { mostrar, fechar, pausar, retomar, descartar }
}

export type FilaDeToasts = ReturnType<typeof criarFilaDeToasts>
