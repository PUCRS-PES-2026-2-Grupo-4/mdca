export type ChipOption = {
  value: string
  label: string
}

export type ChipGroupColor = 'primary' | 'secondary' | 'neutral'

export type ChipGroupProps = {
  label?: string
  options: ChipOption[]
  selected: string[]
  onToggle: (value: string) => void
  color?: ChipGroupColor
  disabled?: boolean
}

const selectedClasses: Record<ChipGroupColor, string> = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  neutral: 'btn-neutral',
}

/**
 * Seleção múltipla em pílulas. Controlado: recebe o que está selecionado e
 * avisa cada alternância; não guarda estado nem conhece a URL.
 */
function ChipGroup({ label, options, selected, onToggle, color = 'primary', disabled }: ChipGroupProps) {
  return (
    <div className="flex flex-col gap-2">
      {label && (
        <span className="text-xs font-semibold uppercase tracking-[0.12em] text-base-content/60">{label}</span>
      )}
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const ativo = selected.includes(option.value)

          return (
            <button
              key={option.value}
              type="button"
              disabled={disabled}
              aria-pressed={ativo}
              onClick={() => onToggle(option.value)}
              className={`btn btn-sm ${ativo ? selectedClasses[color] : 'btn-outline'}`}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default ChipGroup
