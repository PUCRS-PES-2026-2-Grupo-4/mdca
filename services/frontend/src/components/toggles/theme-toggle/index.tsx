// O tema padrão é "dark"; marcado, o daisyUI aplica o tema "light" via theme-controller.
function ThemeToggle() {
  return (
    <label className="swap swap-rotate btn btn-ghost btn-circle" aria-label="Alternar tema claro/escuro">
      <input type="checkbox" value="light" className="theme-controller" />
      <svg className="swap-off size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" strokeLinejoin="round" />
      </svg>
      <svg className="swap-on size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" strokeLinecap="round" />
      </svg>
    </label>
  )
}

export default ThemeToggle
