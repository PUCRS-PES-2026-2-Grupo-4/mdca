export type FilterChipColor = 'primary' | 'secondary' | 'neutral'

export type FilterChipProps = {
  label: string
  onRemove: () => void
  color?: FilterChipColor
  /** Texto do `aria-label` do botão de remover; o padrão cita o rótulo. */
  removeLabel?: string
}

const colorClasses: Record<FilterChipColor, string> = {
  primary: 'badge-primary',
  secondary: 'badge-secondary',
  neutral: 'badge-neutral',
}

/** Filtro ativo, com o botão de remover ao lado. */
function FilterChip({ label, onRemove, color = 'primary', removeLabel }: FilterChipProps) {
  return (
    <span className={`badge badge-soft gap-1 ${colorClasses[color]}`}>
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={removeLabel ?? `Remover filtro ${label}`}
        className="cursor-pointer opacity-60 transition-opacity hover:opacity-100"
      >
        ✕
      </button>
    </span>
  )
}

export default FilterChip
