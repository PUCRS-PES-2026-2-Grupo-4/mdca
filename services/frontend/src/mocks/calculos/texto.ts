/** Minúsculas e sem acento, para a busca por descrição não depender de como foi digitada. */
export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}

/** Slug para nome de arquivo: sem acento, só `[a-z0-9]` e hífens entre as palavras. */
export function slug(texto: string): string {
  return normalizar(texto)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
