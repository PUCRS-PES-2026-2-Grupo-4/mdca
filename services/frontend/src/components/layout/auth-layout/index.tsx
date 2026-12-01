import type { ReactNode } from 'react'
import Logo from '../../brand/logo/index.tsx'
import Card from '../../cards/card/index.tsx'

export type AuthLayoutProps = {
  children: ReactNode
}

/** Moldura das telas de entrada (login, recuperação de senha): marca no topo e um cartão centralizado. */
function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-base-100 px-4 py-10">
      <div className="w-full max-w-md">
        <header className="mb-10 text-center">
          <Logo className="mb-5" />
          <h1 className="mb-1.5 text-3xl">Plataforma de Gestão</h1>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-base-content/50">Sistema Integrado</p>
        </header>

        <Card className="p-2">{children}</Card>

        <p className="mt-8 text-center text-xs text-base-content/25">© 2026 · Plataforma de Gestão Integrada</p>
      </div>
    </main>
  )
}

export default AuthLayout
