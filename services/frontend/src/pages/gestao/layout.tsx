import { Outlet } from '@tanstack/react-router'
import { Sidebar } from '../../components/layout/sidebar'

/*icons can be easily added to the sidebar items by importing them and adding them to the items array*/
const gestaoItems = [
  { label: 'Visão Geral', to: '/gestao/visao-geral' },
  { label: 'Projetos', to: '/gestao/projetos' },
  { label: 'Educandos', to: '/gestao/educandos' },
  { label: 'Equipe', to: '/gestao/equipe' },
  { label: 'Atividades', to: '/gestao/atividades'},
]

export function GestaoLayout() {
  return (
    <div className="flex min-h-screen bg-base-100">
      <Sidebar items={gestaoItems} basePath="/gestao" />
      
      <main className="flex-1 overflow-x-hidden">
        <Outlet />
      </main>
    </div>
  )
}