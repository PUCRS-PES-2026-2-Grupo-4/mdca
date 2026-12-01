import { Outlet } from '@tanstack/react-router';
import { Sidebar } from '../../components/layout/sidebar';
import { useSessao } from '../usar-sessao.ts';

/*icons can be easily added to the sidebar items by importing them and adding them to the items array*/
const financeiroItems = [
  { label: 'Visão Geral', to: '/financeiro/visao-geral',},
  { label: 'Lançamentos', to: '/financeiro/lancamentos', },
  { label: 'Pendências', to: '/financeiro/pendencias' },
  { label: 'Orçamento', to: '/financeiro/orcamento' },
  { label: 'Parceiros', to: '/financeiro/parceiros' },
  { label: 'Contas', to: '/financeiro/contas' },
  { label: 'Relatórios', to: '/financeiro/relatorios' },
  { label: 'Auditoria', to: '/financeiro/auditoria' },
];

export function FinanceiroLayout() {
  const { usuario, podeTrocarDeModulo, encerrar } = useSessao();

  return (
    <div className="flex min-h-screen bg-base-100">
      <Sidebar
        items={financeiroItems}
        basePath="/financeiro"
        user={usuario && { name: usuario.nome, email: usuario.email }}
        canSwitchModule={podeTrocarDeModulo}
        onLogout={encerrar}
      />
      
      <main className="flex-1 overflow-x-hidden">
        <Outlet />
      </main>
    </div>
  );
}