type IconProps = {
  className?: string
}

export function LogoutIcon({ className = 'size-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 12.5H2.5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1H6" />
      <path d="M10.5 7H4" />
      <path d="M8 4.5L11 7 8 9.5" />
    </svg>
  )
}

export default LogoutIcon