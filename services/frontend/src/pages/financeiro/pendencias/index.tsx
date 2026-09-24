import { useMemo, useState } from 'react';

// Importações baseadas na estrutura do README
import { PageHeader } from '../../../components/layout/page-header';
import StatCard from '../../../components/cards/stat-card';
import Card from '../../../components/cards/card';
import List from '../../../components/lists/list';
import ListRow from '../../../components/lists/list-row';
import Button from '../../../components/buttons/button';
import Select from '../../../components/inputs/select';
import StatusBadge from '../../../components/badges/status-badge';
import LineChart from '../../../components/charts/line-chart';

// Ícones
import { ArrowUp, ArrowDown } from '../../../components/icons/arrow-icons';
import { Download } from '../../../components/icons/download-icon';

// --- MOCKS INICIAIS ---
const MOCK_STATS = [
  { label: 'SALDO ATUAL (PAGO)', value: '+R$ 35.210', tone: 'secondary' },
  { label: 'A RECEBER', value: '+R$ 49.000', tone: 'secondary' },
  { label: 'A PAGAR', value: '-R$ 61.390', tone: 'error' },
  { label: 'SALDO PROJETADO - 30D', value: '+R$ 22.820', tone: 'secondary' },
];

const MOCK_PERIODOS = [
  { label: 'Atrasadas', value: 'atrasadas' },
  { label: 'Hoje', value: 'hoje' },
  { label: '7 dias', value: '7d' },
  { label: '30 dias', value: '30d' },
  { label: 'Todas', value: 'todas' },
];

const MOCK_PROJETOS = [
  { label: 'Todos os projetos', value: 'todos' },
  { label: 'Geral', value: 'geral' },
  { label: 'Reforço Escolar', value: 'reforco' },
  { label: 'Futsal Comunitário', value: 'futsal' },
  { label: 'Inclusão Digital', value: 'inclusao' },
  { label: 'Saúde em Movimento', value: 'saude' },
];

const MOCK_PROJECAO = [
  { marco: 'Atrasadas', saldo: 38410 },
  { marco: 'Hoje', saldo: 35210 },
  { marco: '+7d', saldo: 33210 },
  { marco: '+14d', saldo: 29610 },
  { marco: '+30d', saldo: 22820 },
];

const MOCK_PENDENCIAS_INICIAIS = [
  {
    dataLabel: 'AMANHÃ',
    items: [
      {
        id: 1,
        tipo: 'receita',
        titulo: 'Doação semanal — Igreja São José',
        automatica: true,
        metadados: 'Geral · Poupança — Caixa',
        valor: '+R$ 1.200',
        periodo: 'hoje',
        projeto: 'geral',
      },
    ],
  },
  {
    dataLabel: 'SEX., 28/08',
    items: [
      {
        id: 2,
        tipo: 'despesa',
        titulo: 'Uniformes — Futsal',
        automatica: false,
        metadados: 'Futsal Comunitário · Caixa físico',
        valor: '-R$ 3.200',
        periodo: '7d',
        projeto: 'futsal',
      },
    ],
  },
  {
    dataLabel: 'DOM., 30/08',
    items: [
      {
        id: 3,
        tipo: 'despesa',
        titulo: 'Material didático Q3',
        automatica: false,
        metadados: 'Reforço Escolar · Caixa físico',
        valor: '-R$ 5.600',
        periodo: '7d',
        projeto: 'reforco',
      },
    ],
  },
  {
    dataLabel: 'TER., 01/09',
    items: [
      {
        id: 4,
        tipo: 'despesa',
        titulo: 'Parcela aluguel da sede',
        automatica: false,
        metadados: 'Geral · Conta Corrente — Banco do Brasil',
        valor: '-R$ 3.200',
        periodo: '30d',
        projeto: 'geral',
      },
      {
        id: 5,
        tipo: 'despesa',
        titulo: 'Parcela aluguel da sede',
        automatica: true,
        metadados: 'Geral · Conta Corrente — Banco do Brasil',
        valor: '-R$ 3.200',
        periodo: 'atrasadas',
        projeto: 'geral',
      },
    ],
  },
];

function filtrarPENDENCIAS(grupos: typeof MOCK_PENDENCIAS_INICIAIS, periodo: string, projeto: string) {
  return grupos
    .map((grupo) => ({
      ...grupo,
      items: grupo.items.filter(
        (item) =>
          (periodo === 'todas' || item.periodo === periodo) &&
          (projeto === 'todos' || item.projeto === projeto),
      ),
    }))
    .filter((grupo) => grupo.items.length > 0);
}

const formatarMoeda = (valor: number) => `R$ ${valor.toLocaleString('pt-BR')}`;

export default function PendenciasPage() {
  const [periodo, setPeriodo] = useState('30d');
  const [projeto, setProjeto] = useState('todos');
  
  // Transformamos o mock em estado para podermos alterá-lo localmente
  const [PENDENCIAS, setPENDENCIAS] = useState(MOCK_PENDENCIAS_INICIAIS);

  const gruposFiltrados = useMemo(
    () => filtrarPENDENCIAS(PENDENCIAS, periodo, projeto),
    [PENDENCIAS, periodo, projeto],
  );
  
  const totalFiltrado = gruposFiltrados.reduce((total, grupo) => total + grupo.items.length, 0);

  // Função para lidar com o pagamento
  const handleRegistrarPagamento = (id: number) => {
    /*
     * -------------------------------------------------------------
     * INTEGRAÇÃO COM A API (Quando o backend estiver pronto)
     * -------------------------------------------------------------
     * REGRA DE NEGÓCIO: A ação de "Registrar/Marcar como pago" não
     * deve apenas alterar o status da pendência. O backend (ou a 
     * mutation enviada pelo frontend) deve gerar um novo 'lançamento'
     * financeiro automaticamente, herdando TODAS as informações da 
     * pendência (valor, tipo, projeto, metadados, etc).
     * 
     * Substitua o setState abaixo por uma mutation do TanStack Query:
     * 
     * const queryClient = useQueryClient();
     * const { mutate: pagarPendencia } = useMutation({
     *   mutationFn: (lancamentoId: number) => pagarLancamento(lancamentoId),
     *   onSuccess: () => {
     *     // Invalida as pendências para remover o item da tela
     *     queryClient.invalidateQueries({ queryKey: ['pendencias'] });
     *     // Invalida os lançamentos gerais para que o novo registro 
     *     // gerado automaticamente apareça na aba de Visão Geral/Lançamentos
     *     queryClient.invalidateQueries({ queryKey: ['PENDENCIAS'] });
     *     
     *     toast({ type: 'success', message: 'Lançamento gerado com sucesso!' });
     *   },
     * });
     * 
     * pagarPendencia(id);
     * -------------------------------------------------------------
     */

    // Comportamento Mockado: Filtra o item pelo ID e o remove da lista
    setPENDENCIAS((prev) =>
      prev
        .map((grupo) => ({
          ...grupo,
          items: grupo.items.filter((item) => item.id !== id),
        }))
        // Remove os grupos de datas que ficarem vazios após a remoção do item
        .filter((grupo) => grupo.items.length > 0)
    );
  };

  return (
    <div className="flex flex-col gap-8 p-6 md:p-8 max-w-7xl mx-auto">
      <PageHeader title="Pendências" subtitle="Agosto 2026" />

      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold tracking-wider text-base-content/60 uppercase">
            Período
          </span>
          <Select
            label="Período"
            options={MOCK_PERIODOS}
            value={periodo}
            onChange={(e) => setPeriodo(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold tracking-wider text-base-content/60 uppercase">
            Projeto
          </span>
          <Select 
            label="Projeto" 
            options={MOCK_PROJETOS} 
            value={projeto} 
            onChange={(e) => setProjeto(e.target.value)} 
          />
        </div>

        <div className="flex-1" />

        <Button variant="outline" size="sm">
          <Download className="w-4 h-4 mr-2" />
          Exportar .ics
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {MOCK_STATS.map((stat, idx) => (
          <StatCard key={idx} label={stat.label} value={stat.value} tone={stat.tone as any} />
        ))}
      </div>

      <Card title="PROJEÇÃO DO SALDO">
        <LineChart
          data={MOCK_PROJECAO}
          xKey="marco"
          series={[{ key: 'saldo', label: 'Saldo projetado', color: 'secondary' }]}
          valueFormatter={formatarMoeda}
        />
      </Card>

      <Card>
        <div className="flex flex-col gap-6">
          <div className="flex justify-between items-end border-b border-base-300 pb-2">
            <h2 className="text-sm font-semibold tracking-widest text-base-content/70 uppercase">
              Pendências
            </h2>
            <span className="text-sm text-base-content/70">{totalFiltrado} items</span>
          </div>

          {gruposFiltrados.length === 0 && (
            <div className="flex items-center justify-center rounded-lg border border-dashed border-base-300 bg-base-200/50 py-10 text-sm text-base-content/50">
              Nenhuma pendência para os filtros selecionados.
            </div>
          )}

          {gruposFiltrados.map((grupo) => (
            <div key={grupo.dataLabel} className="flex flex-col gap-3">
              <h3 className="text-xs font-semibold tracking-wider text-base-content/60 uppercase ml-2">
                {grupo.dataLabel}
              </h3>

              <List>
                {grupo.items.map((item) => (
                  <ListRow
                    key={item.id}
                    icon={
                      <div
                        className={`p-2 rounded-full ${
                          item.tipo === 'receita' ? 'bg-base-200 text-secondary' : 'bg-base-200 text-error'
                        }`}
                      >
                        {item.tipo === 'receita' ? (
                          <ArrowUp className="w-4 h-4" />
                        ) : (
                          <ArrowDown className="w-4 h-4" />
                        )}
                      </div>
                    }
                    title={
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-base-content">{item.titulo}</span>
                        {item.automatica && (
                          <StatusBadge 
                            variant="soft" 
                            color="info" 
                            label="⟳ gerada automaticamente" 
                          />
                        )}
                      </div>
                    }
                    meta={item.metadados}
                    value={
                      <span
                        className={`font-medium ${
                          item.tipo === 'receita' ? 'text-secondary' : 'text-error'
                        }`}
                      >
                        {item.valor}
                      </span>
                    }
                    actions={
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => handleRegistrarPagamento(item.id)}
                      >
                        {item.tipo === 'receita' ? 'Registrar pago' : 'Marcar como pago'}
                      </Button>
                    }
                  />
                ))}
              </List>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}