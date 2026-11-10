import { useCallback, useEffect, useState } from 'react'
import type { Theme } from '../components/toggles/theme-toggle/index.tsx'

const STORAGE_KEY = 'mdca:tema'
const TEMA_PADRAO: Theme = 'dark'

function lerTemaSalvo(): Theme {
  try {
    const salvo = localStorage.getItem(STORAGE_KEY)
    return salvo === 'light' || salvo === 'dark' ? salvo : TEMA_PADRAO
  } catch {
    return TEMA_PADRAO
  }
}

/**
 * Aplica o tema salvo antes do primeiro render. O toggle só existe na sidebar,
 * então telas sem ela (ex.: login) dependem disto para respeitar a escolha.
 */
export function aplicarTemaSalvo(): void {
  document.documentElement.dataset.theme = lerTemaSalvo()
}

/**
 * Dono do tema da aplicação: guarda a escolha, aplica no `data-theme` do
 * documento (é o que o daisyUI lê) e devolve o par para o `ThemeToggle`,
 * que é controlado.
 */
export function useTheme(): [Theme, (theme: Theme) => void] {
  const [theme, setThemeState] = useState<Theme>(lerTemaSalvo)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  const setTheme = useCallback((novo: Theme) => {
    setThemeState(novo)
    try {
      localStorage.setItem(STORAGE_KEY, novo)
    } catch {
      // Navegação privada ou storage bloqueado: o tema só não persiste.
    }
  }, [])

  return [theme, setTheme]
}
