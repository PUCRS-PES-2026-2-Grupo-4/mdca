// src/components/layout/page-header/index.tsx
interface PageHeaderProps {
  title: string
  subtitle?: string
}

export function PageHeader({ title, subtitle }: PageHeaderProps) {
  return (
    <header className="space-y-1">
      {/* O título usa a font-display configurada no projeto */}
      <h1 className="text-4xl font-display text-base-content">{title}</h1>
      {subtitle && <p className="text-base-content/70 font-medium">{subtitle}</p>}
    </header>
  )
}