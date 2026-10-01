/** Minúsculas e sem acento, para a busca por descrição não depender de como foi digitada. */
export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}
