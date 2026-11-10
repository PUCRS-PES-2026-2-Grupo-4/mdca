import type { ChangeEvent } from 'react'

export type Theme = 'dark' | 'light'

export type ThemeToggleProps = {
  theme: Theme
  onChange: (theme: Theme) => void
}

/**
 * Controlado pela aplicação: não lê nem grava o tema sozinho (nada de
 * localStorage aqui). Quem usa decide onde persistir a escolha.
 */
function ThemeToggle({ theme, onChange }: ThemeToggleProps) {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange(event.target.checked ? 'light' : 'dark')
  }

  return (
    <label className="swap swap-rotate btn btn-ghost btn-square" aria-label="Alternar tema" title="Alternar tema">
      <input
        type="checkbox"
        className="theme-controller"
        value="light"
        checked={theme === 'light'}
        onChange={handleChange}
      />
      <svg className="swap-on h-5 w-5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="5" />
        <path
          d="M12 1v3M12 20v3M4.22 4.22l2.12 2.12M17.66 17.66l2.12 2.12M1 12h3M20 12h3M4.22 19.78l2.12-2.12M17.66 6.34l2.12-2.12"
          strokeWidth="2"
          stroke="currentColor"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
      <svg className="swap-off h-5 w-5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M21 12.79A9 9 0 1111.21 3a7 7 0 009.79 9.79z" />
      </svg>
    </label>
  )
}

export default ThemeToggle
