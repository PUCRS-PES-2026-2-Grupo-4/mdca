interface LegendItemProps {
  label: string
  /** 
   * A classe de cor do Tailwind para a bolinha. 
   * Ex: 'bg-secondary', 'bg-accent', 'bg-error'
   */
  colorClass: string 
}

export function LegendItem({ label, colorClass }: LegendItemProps) {
  return (
    <span className="flex items-center gap-2">
      <div className={`w-2.5 h-2.5 rounded-full ${colorClass}`}></div>
      {label}
    </span>
  )
}