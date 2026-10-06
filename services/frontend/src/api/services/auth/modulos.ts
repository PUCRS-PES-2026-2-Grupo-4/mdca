import type { Modulo, Papel } from './types.ts'

const MODULOS_DO_PAPEL: Record<Papel, Modulo[]> = {
  financeiro: ['financeiro'],
  gestao: ['gestao'],
  admin: ['financeiro', 'gestao'],
}

const ORDEM: Modulo[] = ['financeiro', 'gestao']

/** Módulos que os papéis do usuário liberam. Administrador entra nos dois. */
export function modulosPermitidos(papeis: readonly Papel[]): Modulo[] {
  const liberados = new Set(papeis.flatMap((papel) => MODULOS_DO_PAPEL[papel] ?? []))

  return ORDEM.filter((modulo) => liberados.has(modulo))
}

/** Módulo de uma URL do app (`/financeiro/lancamentos?mes=…` → `financeiro`), se for de um. */
export function moduloDoCaminho(caminho: string): Modulo | null {
  const [, primeiro] = /^\/([^/?#]+)/.exec(caminho) ?? []

  return ORDEM.find((modulo) => modulo === primeiro) ?? null
}
