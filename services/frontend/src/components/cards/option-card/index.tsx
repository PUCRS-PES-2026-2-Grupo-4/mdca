import type { ReactNode } from 'react'

type OptionCardColor = 'primary' | 'secondary'

const colorClasses: Record<OptionCardColor, { selected: string; idle: string; icon: string }> = {
  primary: {
    selected: 'border-primary bg-primary text-primary-content shadow-lg shadow-primary/20',
    idle: 'hover:border-primary/60 hover:bg-primary/10',
    icon: 'bg-primary/15 text-primary',
  },
  secondary: {
    selected: 'border-secondary bg-secondary text-secondary-content shadow-lg shadow-secondary/20',
    idle: 'hover:border-secondary/60 hover:bg-secondary/10',
    icon: 'bg-secondary/15 text-secondary',
  },
}

type OptionCardProps = {
  icon: ReactNode
  eyebrow?: string
  title: string
  color?: OptionCardColor
  selected: boolean
  onSelect: () => void
}

function OptionCard({ icon, eyebrow, title, color = 'primary', selected, onSelect }: OptionCardProps) {
  const classes = colorClasses[color]

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`rounded-selector cursor-pointer border p-4 text-left transition-all duration-200 ${
        selected ? classes.selected : `border-base-content/10 ${classes.idle}`
      }`}
    >
      <span
        className={`mb-3 flex size-8 items-center justify-center rounded-lg ${
          selected ? 'bg-white/20' : classes.icon
        }`}
      >
        {icon}
      </span>
      {eyebrow && <span className="mb-0.5 block text-xs font-medium opacity-70">{eyebrow}</span>}
      <span className="block text-sm font-semibold">{title}</span>
    </button>
  )
}

export default OptionCard
