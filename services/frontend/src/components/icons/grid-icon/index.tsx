type IconProps = {
  className?: string
}

export function GridIcon({ className = 'size-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
      <rect x="0.5" y="0.5" width="5.5" height="5.5" rx="1" />
      <rect x="8" y="0.5" width="5.5" height="5.5" rx="1" />
      <rect x="0.5" y="8" width="5.5" height="5.5" rx="1" />
      <rect x="8" y="8" width="5.5" height="5.5" rx="1" />
    </svg>
  )
}

export default GridIcon
