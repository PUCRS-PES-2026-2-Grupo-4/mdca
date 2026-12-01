/** Conjunto de chaves abertas: alternar abre se está fechada e fecha se está aberta. */
export function alternarNoConjunto<T>(conjunto: Set<T>, chave: T): Set<T> {
  const novo = new Set(conjunto)
  if (novo.has(chave)) novo.delete(chave)
  else novo.add(chave)
  return novo
}
