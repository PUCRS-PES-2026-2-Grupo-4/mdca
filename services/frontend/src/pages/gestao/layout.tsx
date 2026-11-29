import { Outlet } from '@tanstack/react-router'
import { Sidebar } from '../../components/layout/sidebar'
import { useSessao } from '../usar-sessao.ts'

/*icons can be easily added to the sidebar items by importing them and adding them to the items array*/
const gestaoItems = [
  { label: 'Visão Geral', to: '/gestao/visao-geral' },
  { label: 'Projetos', to: '/gestao/projetos' },
  { label: 'Educandos', to: '/gestao/educandos' },
  { label: 'Equipe', to: '/gestao/equipe' },
  { label: 'Atividades', to: '/gestao/atividades'},
  { label: 'Auditoria', to: '/gestao/auditoria' },
]

/** Só aparece para administradores (a rota também confere: `usuarios/exigir-admin.ts`). */
const itemDeUsuarios = { label: 'Usuários', to: '/gestao/usuarios' }

export function GestaoLayout() {
  const { usuario, podeTrocarDeModulo, encerrar } = useSessao()
  const items = usuario?.papeis.includes('admin') ? [...gestaoItems, itemDeUsuarios] : gestaoItems

  return (
    <div className="flex min-h-screen bg-base-100">
      <Sidebar
        items={items}
        basePath="/gestao"
        user={usuario && { name: usuario.nome, email: usuario.email }}
        canSwitchModule={podeTrocarDeModulo}
        onLogout={encerrar}
      />

      <main className="flex-1 overflow-x-hidden">
        <Outlet />
      </main>
    </div>
  )
}