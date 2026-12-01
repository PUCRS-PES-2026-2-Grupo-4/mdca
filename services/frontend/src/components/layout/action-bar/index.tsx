import type { ReactNode } from 'react'

interface ActionBarProps {
  leftContent?: ReactNode
  rightContent?: ReactNode
}

export function ActionBar({ leftContent, rightContent }: ActionBarProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      {leftContent && (
        <div className="flex flex-wrap items-center gap-6 text-sm text-base-content/80 font-medium">
          {leftContent}
        </div>
      )}
      {rightContent && (
        <div className="flex-shrink-0 flex items-center gap-3 sm:ml-auto">
          {rightContent}
        </div>
      )}
    </div>
  )
}