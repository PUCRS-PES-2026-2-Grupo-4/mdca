import type { ChipOption } from '../chip-group/index.tsx'

export type FilterMenuColor = 'primary' | 'secondary' | 'neutral'

export type FilterMenuProps = {
  label: string
  options: ChipOption[]
  selected: string[]
  onToggle: (value: string) => void
  color?: FilterMenuColor
  /** Alinha o menu à direita quando o botão fica no fim da barra. */
  align?: 'start' | 'end'
  disabled?: boolean
}

const badgeClasses: Record<FilterMenuColor, string> = {
  primary: 'badge-primary',
  secondary: 'badge-secondary',
  neutral: 'badge-neutral',
}

const checkboxClasses: Record<FilterMenuColor, string> = {
  primary: 'checkbox-primary',
  secondary: 'checkbox-secondary',
  neutral: '',
}

/**
 * Filtro de seleção múltipla num menu, com contador do que está marcado.
 * Controlado: não guarda estado nem conhece a origem das opções.
 */
function FilterMenu({
  label,
  options,
  selected,
  onToggle,
  color = 'primary',
  align = 'start',
  disabled = false,
}: FilterMenuProps) {
  return (
    <div className={`dropdown ${align === 'end' ? 'dropdown-end' : ''}`}>
      <div
        tabIndex={disabled ? -1 : 0}
        role="button"
        aria-disabled={disabled}
        className={`btn btn-sm gap-2 ${disabled ? 'btn-disabled' : ''}`}
      >
        {label}
        {selected.length > 0 && (
          <span className={`badge badge-xs ${badgeClasses[color]}`}>{selected.length}</span>
        )}
        <span aria-hidden="true" className="text-[0.6rem] opacity-50">
          ▾
        </span>
      </div>
      <ul
        tabIndex={0}
        className="dropdown-content menu z-10 mt-1 max-h-80 w-60 flex-nowrap overflow-y-auto rounded-box border border-base-300 bg-base-200 p-2 shadow-lg"
      >
        {options.map((option) => (
          <li key={option.value}>
            <label className="label cursor-pointer justify-start gap-3">
              <input
                type="checkbox"
                className={`checkbox checkbox-sm ${checkboxClasses[color]}`}
                checked={selected.includes(option.value)}
                onChange={() => onToggle(option.value)}
              />
              <span className="text-base-content">{option.label}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default FilterMenu
