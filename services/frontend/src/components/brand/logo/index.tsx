export type LogoProps = {
  className?: string
}

/**
 * Marca do MDCA. Usa `currentColor`, então herda a cor de texto do elemento
 * pai — normalmente `text-primary` ou `text-base-content`.
 */
function Logo({ className = '' }: LogoProps) {
  return (
    <svg
      viewBox="0 0 132 32"
      className={`h-8 w-auto text-primary ${className}`}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="MDCA"
    >
      <rect x="0" y="4" width="24" height="24" rx="6" fill="currentColor" />
      <path
        d="M6 20V12l6 6 6-6v8"
        stroke="var(--color-base-100)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <text x="32" y="22" className="font-display" fontSize="18" fill="currentColor">
        MDCA
      </text>
    </svg>
  )
}

export default Logo
