import { Outlet } from '@tanstack/react-router';
import { Sidebar } from '../../components/layout/sidebar';
import { GridIcon } from '../../components/icons/grid-icon';
import { MoneyIcon } from '../../components/icons/money-icon';

const financeiroItems = [
  { label: 'Visão Geral', to: '/financeiro/visao-geral', icon: <GridIcon /> },
  { label: 'Lançamentos', to: '/financeiro/lancamentos', icon: <MoneyIcon /> },
  { label: 'Pendências', to: '/financeiro/pendencias' },
  { label: 'Orçamento', to: '/financeiro/orcamento' },
  { label: 'Parceiros', to: '/financeiro/parceiros' },
  { label: 'Relatórios', to: '/financeiro/relatorios' },
  { label: 'Auditoria', to: '/financeiro/auditoria' },
];

export function FinanceiroLayout() {
  return (
    <div className="flex min-h-screen bg-base-100">
      <Sidebar items={financeiroItems} basePath="/financeiro" />
      
      <main className="flex-1 overflow-x-hidden">
        <Outlet />
      </main>
    </div>
  );
}