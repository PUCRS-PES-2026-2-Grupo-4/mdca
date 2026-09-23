import { Link, useNavigate } from '@tanstack/react-router'
import Logo from '../../brand/logo/index'
import IconButton from '../../buttons/icon-button'
import { LogoutIcon } from '../../icons/logout-icon/index' 
import { SwitchIcon } from '../../icons/switch-icon/index' 

export interface SidebarItem {
  label: string
  to: string
  icon?: React.ReactNode
}

interface SidebarProps {
  items: SidebarItem[]
  basePath: string
}

export function Sidebar({ items, basePath }: SidebarProps) {
  const navigate = useNavigate()

  // Define dinamicamente o destino e o label do botão de troca de serviço
  const isFinanceiro = basePath.startsWith('/financeiro')
  const switchPath = isFinanceiro ? '/gestao' : '/financeiro'
  const switchLabel = isFinanceiro ? 'Ir para Gestão' : 'Ir para Financeiro'

  const handleSwitchService = () => {
    navigate({ to: switchPath })
  }

  const handleLogout = () => {
    // Redireciona para a raiz, que por sua vez redireciona para o /login
    navigate({ to: '/' })
  }

  return (
    <aside className="sticky top-0 h-screen w-64 bg-base-200 flex flex-col border-r border-base-300 overflow-hidden">
      <div className="p-4 flex items-center justify-center border-b border-base-300 h-16">
        <Link to={basePath}>
          <Logo />
        </Link>
      </div>
      
      <nav className="flex-1 overflow-y-auto p-4 space-y-1">
        {items.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="flex items-center gap-3 px-4 py-3 rounded-lg text-base-content hover:bg-base-300 transition-colors [&.active]:bg-primary [&.active]:text-primary-content"
          >
            {item.icon && <span className="w-5 h-5 flex-shrink-0">{item.icon}</span>}
            <span className="font-medium">{item.label}</span>
          </Link>
        ))}
      </nav>

      {/* Seção inferior com os novos botões */}
      <div className="p-4 border-t border-base-300 flex justify-between items-center gap-2">
        <IconButton 
          icon={<SwitchIcon />} 
          label={switchLabel}
          onClick={handleSwitchService}
          color="neutral"
          variant="ghost"
        />
        
        <IconButton 
          icon={<LogoutIcon />} 
          label="Sair da conta"
          onClick={handleLogout}
          color="default"
          variant="ghost"
        />
      </div>
    </aside>
  )
}