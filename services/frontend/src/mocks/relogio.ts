/** O "hoje" do mock server: o protótipo se passa em 25/08/2026. */
export const HOJE_PADRAO = '2026-08-25'

let atual = HOJE_PADRAO

/** Data de hoje (ISO aaaa-mm-dd) para o mock server. Fixa, para as telas serem previsíveis. */
export function hoje(): string {
  return atual
}

/** Troca o "hoje" do mock: usado pelos testes e pelo `__mdcaMock.definirHoje` do navegador. */
export function definirHoje(iso: string): void {
  atual = iso
}

export function reiniciarRelogio(): void {
  atual = HOJE_PADRAO
}
