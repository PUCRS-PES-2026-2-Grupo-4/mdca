import { useEffect, useState } from 'react'

/** Atrasa a propagação de um valor — usado para não filtrar a cada tecla. */
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [atrasado, setAtrasado] = useState(value)

  useEffect(() => {
    const timer = window.setTimeout(() => setAtrasado(value), delay)

    return () => window.clearTimeout(timer)
  }, [value, delay])

  return atrasado
}
