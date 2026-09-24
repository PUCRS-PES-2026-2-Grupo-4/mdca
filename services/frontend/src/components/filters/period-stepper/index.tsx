export type PeriodStepperProps = {
  /** Rótulo do período atual, já formatado por quem usa. */
  label: string
  onPrevious: () => void
  onNext: () => void
  previousLabel?: string
  nextLabel?: string
  disabledPrevious?: boolean
  disabledNext?: boolean
}

/**
 * Navegação entre períodos: anterior, rótulo e próximo. Não sabe o que é um
 * período — quem usa formata o rótulo e decide o passo.
 */
function PeriodStepper({
  label,
  onPrevious,
  onNext,
  previousLabel = 'Período anterior',
  nextLabel = 'Próximo período',
  disabledPrevious = false,
  disabledNext = false,
}: PeriodStepperProps) {
  return (
    <div className="join">
      <button
        type="button"
        className="join-item btn btn-sm"
        onClick={onPrevious}
        disabled={disabledPrevious}
        aria-label={previousLabel}
      >
        ‹
      </button>
      <span className="join-item btn btn-sm pointer-events-none min-w-36 font-medium">{label}</span>
      <button
        type="button"
        className="join-item btn btn-sm"
        onClick={onNext}
        disabled={disabledNext}
        aria-label={nextLabel}
      >
        ›
      </button>
    </div>
  )
}

export default PeriodStepper
