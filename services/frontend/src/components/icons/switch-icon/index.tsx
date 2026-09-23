type IconProps = {
  className?: string
}

export function SwitchIcon({ className = 'size-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 4.5h8" />
      <path d="M8.5 2l2.5 2.5L8.5 7" />
      <path d="M11 9.5H3" />
      <path d="M5.5 7L3 9.5l2.5 2.5" />
    </svg>
  )
}

export default SwitchIcon