import { Link, useNavigate } from '@tanstack/react-router'
import IconButton from '../../buttons/icon-button'

// Assumindo que os ícones existem conforme as pastas do README
import { GridIcon } from '../../icons/grid-icon'
import { MoneyIcon } from '../../icons/money-icon'
import { SwitchIcon } from '../../icons/switch-icon'
import { LogoutIcon } from '../../icons/logout-icon'
import ThemeToggle from '../../toggles/theme-toggle/index.tsx'
import { useTheme } from '../../../lib/use-theme.ts'

export interface SidebarItem {
  label: string
  to: string
  icon?: React.ReactNode
}

export interface SidebarUser {
  name: string
  email: string
}

interface SidebarProps {
  items: SidebarItem[]
  basePath: string
  /** Quem está logado: aparece no rodapé. */
  user?: SidebarUser
  /** Mostra o atalho para o outro módulo. Fica de fora para quem só tem acesso a um. */
  canSwitchModule?: boolean
  /** Encerra a sessão. Sem ele, o botão de sair só volta para a entrada do app. */
  onLogout?: () => void
}

export function Sidebar({ items, basePath, user, canSwitchModule = true, onLogout }: SidebarProps) {
  const navigate = useNavigate()
  const [theme, setTheme] = useTheme()

  // Define dinamicamente o contexto do módulo
  const isFinanceiro = basePath.startsWith('/financeiro')
  
  // Variáveis derivadas do módulo ativo
  const switchPath = isFinanceiro ? '/gestao' : '/financeiro'
  const switchLabel = isFinanceiro ? 'Ir para Projetos' : 'Ir para Financeiro'
  
  const moduleName = isFinanceiro ? 'Financeira' : 'de Projetos'
  const ModuleIcon = isFinanceiro ? MoneyIcon : GridIcon

  // Classes dinâmicas baseadas nas cores semânticas (primary = Projetos, secondary = Financeiro)
  const themeBgClass = isFinanceiro ? 'bg-secondary' : 'bg-primary'
  const themeTextClass = isFinanceiro ? 'text-secondary' : 'text-primary'
  const themeContentClass = isFinanceiro ? 'text-secondary-content' : 'text-primary-content'
  
  // Tratamento da classe de link ativo para Tailwind
  const activeLinkClass = isFinanceiro 
    ? '[&.active]:bg-secondary [&.active]:text-secondary-content' 
    : '[&.active]:bg-primary [&.active]:text-primary-content'

  const handleSwitchService = () => navigate({ to: switchPath })
  const handleLogout = onLogout ?? (() => navigate({ to: '/' }))

  return (
    <aside className="sticky top-0 h-screen w-64 bg-base-200 flex flex-col border-r border-base-300 overflow-hidden">
      {/* Cabeçalho inspirado no Figma */}
      <div className="p-4 flex items-center gap-3 border-b border-base-300 h-20">
        <Link to={basePath} className="flex items-center gap-3 w-full hover:opacity-90 transition-opacity">
          {/* Ícone com fundo arredondado */}
          <div className={`flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl ${themeBgClass} ${themeContentClass}`}>
            <ModuleIcon className="size-6" />
          </div>
          
          {/* Textos do cabeçalho */}
          <div className="flex flex-col">
            <span className={`text-[0.65rem] font-bold uppercase tracking-[0.2em] ${themeTextClass}`}>
              Gestão
            </span>
            <span className="font-display text-xl text-base-content leading-tight">
              {moduleName}
            </span>
          </div>
        </Link>
      </div>
      
      {/* Navegação */}
      <nav className="flex-1 overflow-y-auto p-4 space-y-1">
        {items.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={`flex items-center gap-3 px-4 py-3 rounded-lg text-base-content hover:bg-base-300 transition-colors ${activeLinkClass}`}
          >
            {item.icon && <span className="w-5 h-5 flex-shrink-0">{item.icon}</span>}
            <span className="font-medium">{item.label}</span>
          </Link>
        ))}
      </nav>

      {/* Seção inferior */}
      <div className="border-t border-base-300 p-4">
        {user && (
          <div className="mb-3 min-w-0" aria-label="Usuário logado">
            <p className="truncate text-sm font-medium text-base-content">{user.name}</p>
            <p className="truncate text-xs text-base-content/60">{user.email}</p>
          </div>
        )}

        <div className={`flex items-center gap-2 ${canSwitchModule ? 'justify-between' : 'justify-end'}`}>
          {canSwitchModule && (
            <IconButton
              icon={<SwitchIcon />}
              label={switchLabel}
              onClick={handleSwitchService}
              color="neutral"
              variant="ghost"
            />
          )}

          <ThemeToggle theme={theme} onChange={setTheme} />

          <IconButton
            icon={<LogoutIcon />}
            label="Sair da conta"
            onClick={handleLogout}
            color="default"
            variant="ghost"
          />
        </div>
      </div>
    </aside>
  )
}