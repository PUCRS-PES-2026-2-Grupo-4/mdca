/**
 * Conversões entre o que trafega na API e o que as telas usam, comuns a todos os
 * recursos do financeiro. As regras de cada recurso ficam no `adaptar-*.ts` dele.
 */

/** Dinheiro da API (`"1500.50"`) para número. */
export function paraNumero(decimal: string): number {
  const numero = Number(decimal)

  return Number.isFinite(numero) ? numero : 0
}

/** Número para o dinheiro da API: string decimal com duas casas. */
export function paraDecimal(valor: number): string {
  return valor.toFixed(2)
}

/**
 * Data da API para ISO `aaaa-mm-dd`. O contrato usa esse formato, mas o Go serializa
 * `time.Time` como RFC 3339 (`2026-08-25T00:00:00Z`): aceita os dois.
 */
export function paraDataIso(data: string): string {
  return data.slice(0, 10)
}
