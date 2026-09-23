type IconProps = {
  className?: string
}

export function MoneyIcon({ className = 'size-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 13 13" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" aria-hidden="true">
      <path d="M6.5 1v11M3 4c0-1.657 1.567-2 3.5-2S10 2.343 10 4c0 1-1 1.5-3.5 1.5S3 6 3 7.5C3 9 4.567 10 6.5 10S10 9 10 7.5" />
    </svg>
  )
}

export default MoneyIcon
