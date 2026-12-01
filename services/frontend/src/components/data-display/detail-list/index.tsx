import type { ReactNode } from 'react'

export type DetailItem = {
  label: string
  /** `null`, `undefined` e texto vazio mostram o `emptyPlaceholder`. */
  value?: ReactNode
}

export type DetailSection = {
  title: string
  items: DetailItem[]
}

export type DetailListProps = {
  sections: DetailSection[]
  emptyPlaceholder?: ReactNode
  className?: string
}

function vazio(valor: ReactNode): boolean {
  return valor === null || valor === undefined || valor === ''
}

/** Pares rótulo/valor agrupados em seções, para mostrar todos os campos de um registro. */
function DetailList({ sections, emptyPlaceholder = '—', className = '' }: DetailListProps) {
  return (
    <div className={`grid gap-6 sm:grid-cols-2 xl:grid-cols-3 ${className}`}>
      {sections.map((section, index) => (
        <section key={`${index}-${section.title}`} className="min-w-0">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-base-content/60">{section.title}</p>
          <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-3 gap-y-1 text-sm">
            {section.items.map((item) => (
              <div key={item.label} className="contents">
                <dt className="text-base-content/60">{item.label}</dt>
                <dd className="break-words">
                  {vazio(item.value) ? <span className="text-base-content/40">{emptyPlaceholder}</span> : item.value}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  )
}

export default DetailList
