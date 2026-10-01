/** Entrega ao navegador, como download, um arquivo que já está na memória. */
export function baixarArquivo(blob: Blob, nome: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = nome
  document.body.appendChild(link)
  link.click()
  link.remove()
  // O download começa de forma assíncrona: a URL só pode ser liberada depois.
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
