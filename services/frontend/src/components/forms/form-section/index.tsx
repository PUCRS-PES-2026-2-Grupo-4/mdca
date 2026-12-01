import type { ReactNode } from 'react'

export type FormSectionProps = {
  title: string
  /** Linha curta abaixo do título. */
  description?: string
  /** Vira um bloco que abre e fecha (`<details>`), bom para campos opcionais. */
  collapsible?: boolean
  /** Só com `collapsible`: começa aberto. */
  defaultOpen?: boolean
  children: ReactNode
}

/**
 * Agrupa campos de um formulário sob um título. Com `collapsible`, os campos ficam escondidos
 * até a pessoa abrir: continuam no formulário e no estado de quem usa, só não aparecem.
 */
function FormSection({ title, description, collapsible = false, defaultOpen = false, children }: FormSectionProps) {
  const cabecalho = (
    <>
      <span className="text-sm font-semibold uppercase tracking-wide">{title}</span>
      {description && <span className="block text-xs font-normal text-base-content/60">{description}</span>}
    </>
  )

  if (collapsible) {
    return (
      <details className="collapse collapse-arrow rounded-box border border-base-300 bg-base-100" open={defaultOpen}>
        <summary className="collapse-title min-h-0 py-3">{cabecalho}</summary>
        <div className="collapse-content flex flex-col gap-4">{children}</div>
      </details>
    )
  }

  return (
    <section className="flex flex-col gap-4">
      <header className="border-b border-base-300 pb-1">{cabecalho}</header>
      {children}
    </section>
  )
}

export default FormSection
