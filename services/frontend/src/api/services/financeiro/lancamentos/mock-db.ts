import { HOJE_PADRAO } from '../../../../mocks/relogio.ts'

/**
 * TEMPORÁRIO: o "hoje" das telas ainda vem do mock (o protótipo se passa em
 * 25/08/2026). Sai quando elas passarem a ler a data da API.
 */
export const HOJE_MOCK = HOJE_PADRAO

/** Simula a latência de rede nos services de orçamento, que ainda não falam HTTP. */
export function simularLatencia(ms = 250): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
