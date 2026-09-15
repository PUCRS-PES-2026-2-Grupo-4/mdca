type LogoProps = {
  className?: string
}

function Logo({ className = '' }: LogoProps) {
  return (
    <div
      className={`inline-flex size-14 items-center justify-center rounded-2xl border border-primary/30 bg-base-300 ${className}`}
    >
      <svg className="size-6" viewBox="0 0 22 22" fill="none" strokeWidth="1.5" aria-hidden="true">
        <rect x="1" y="1" width="8" height="8" rx="1" className="stroke-primary" />
        <rect x="13" y="1" width="8" height="8" rx="1" className="stroke-secondary" />
        <rect x="1" y="13" width="8" height="8" rx="1" className="stroke-info" />
        <rect x="13" y="13" width="8" height="8" rx="1" className="stroke-accent" />
      </svg>
    </div>
  )
}

export default Logo
