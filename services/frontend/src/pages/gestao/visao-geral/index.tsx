import './styles.css'
import Card from '../../../components/cards/card/index.tsx'
import ThemeToggle from '../../../components/toggles/theme-toggle/index.tsx'
import { PageHeader } from '../../../components/layout/page-header/index.tsx'
import { useTheme } from '../../../lib/use-theme.ts'
import { ActionBar } from '../../../components/layout/action-bar/index.tsx'

// ================================== MOCK ==================================================
type StatusProjeto = 'andamento' | 'planejamento' | 'concluido'
type Projeto = {
  id: number
  nome: string
  categoria: string
  coordenador: string
  status: StatusProjeto
  beneficiarios: number
  membros: number
}
const projetos: Projeto[] = [
  { id: 1, nome: 'Reforço Escolar', categoria: 'Educação', coordenador: 'Ana Ferreira', status: 'andamento', beneficiarios: 3, membros: 2 },
  { id: 2, nome: 'Futsal Comunitário', categoria: 'Esporte', coordenador: 'Carlos Mendes', status: 'andamento', beneficiarios: 2, membros: 2 },
  { id: 3, nome: 'Inclusão Digital', categoria: 'Tecnologia', coordenador: 'Eduardo Lima', status: 'andamento', beneficiarios: 1, membros: 2 },
  { id: 4, nome: 'Saúde na Comunidade', categoria: 'Saúde', coordenador: 'Marina Souza', status: 'planejamento', beneficiarios: 0, membros: 0 },
  { id: 5, nome: 'Oficina de Teatro', categoria: 'Arte e Cultura', coordenador: 'Paulo Ribeiro', status: 'concluido', beneficiarios: 0, membros: 0 },
]
const beneficiariosInativos = 1
const voluntarios = 3
// ================================== FIM DO MOCK ===========================================


function pluralizar(quantidade: number, singular: string, plural: string) {
  return `${quantidade} ${quantidade === 1 ? singular : plural}`
}

function Titulo({ children }: { children: string }) {
  return (
    <span className="text-xs font-semibold uppercase tracking-[0.14em] text-base-content/50">{children}</span>
  )
}
<<<<<<< HEAD
<<<<<<< HEAD

function obterMesAnoAtual(): string {
  return (
    new Date()
    .toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
    .replace(' de ', ' ')
    .replace(/^./, (letra) => letra.toUpperCase())
  )
}
=======
>>>>>>> 34a3f43 (feat(frontend): create 'visão geral - gestão' page)
=======
>>>>>>> fa2b715 (feat(frontend): create 'visão geral - gestão' page)

function GestaoVisaoGeral() {
  const [theme, setTheme] = useTheme()
  const emAndamento = projetos.filter((projeto) => projeto.status === 'andamento')
  const emPlanejamento = projetos.filter((projeto) => projeto.status === 'planejamento')
  const concluidos = projetos.filter((projeto) => projeto.status === 'concluido')

  const totalBeneficiarios = projetos.reduce((total, projeto) => total + projeto.beneficiarios, 0)
  const totalMembros = projetos.reduce((total, projeto) => total + projeto.membros, 0)

  const categorias = Object.entries(
    projetos.reduce<Record<string, number>>((acc, projeto) => {
      acc[projeto.categoria] = (acc[projeto.categoria] ?? 0) + 1
      return acc
    }, {}),
  )

  const periodo = new Date()
    .toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
    .replace(' de ', ' ')
    .replace(/^./, (letra) => letra.toUpperCase())

  const indicadores = [
    { titulo: 'Projetos ativos', valor: emAndamento.length, detalhe: `${emPlanejamento.length} em planejamento` },
    { titulo: 'Beneficiários', valor: totalBeneficiarios, detalhe: pluralizar(beneficiariosInativos, 'inativo', 'inativos') },
    { titulo: 'Equipe ativa', valor: totalMembros, detalhe: pluralizar(voluntarios, 'voluntário', 'voluntários') },
    { titulo: 'Projetos concluídos', valor: concluidos.length, detalhe: 'histórico total' },
  ]

  return (
    <main className="min-h-screen space-y-5 bg-base-100 px-4 py-6 sm:px-6">
      <header className="flex items-start justify-between">
<<<<<<< HEAD
        <div>
<<<<<<< HEAD
<<<<<<< HEAD
          <PageHeader title="Visão geral" subtitle={obterMesAnoAtual()} />
          {/* <h1 className="mb-1 text-3xl">Visão Geral</h1>
          <p className="text-sm text-info">{periodo}</p> */}
=======
          <h1 className="mb-1 text-3xl">Visão Geral</h1>
          <p className="text-sm text-info">{periodo}</p>
>>>>>>> 34a3f43 (feat(frontend): create 'visão geral - gestão' page)
=======
          <h1 className="mb-1 text-3xl">Visão Geral</h1>
          <p className="text-sm text-info">{periodo}</p>
>>>>>>> fa2b715 (feat(frontend): create 'visão geral - gestão' page)
        </div>
        <ThemeToggle />
=======
        <PageHeader title="Visão geral" subtitle={obterMesAnoAtual()} />
        <ActionBar rightContent={
          <>
          <ThemeToggle theme={theme} onChange={setTheme} />
          </>
        } />
>>>>>>> c2db6f6 (fix(frontend): inserting actionbar)
      </header>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {indicadores.map((indicador) => (
          <Card key={indicador.titulo}>
            <div className="stat p-0">
              <div className="stat-title">
                <Titulo>{indicador.titulo}</Titulo>
              </div>
              <div className="stat-value py-1 text-4xl">{indicador.valor}</div>
              <div className="stat-desc text-xs text-info">{indicador.detalhe}</div>
            </div>
          </Card>
        ))}
      </section>

      <Card title={<Titulo>Projetos em andamento</Titulo>}>
        <ul className="list">
          {emAndamento.map((projeto) => (
            <li key={projeto.id} className="list-row items-center px-0">
              <div className="list-col-grow">
                <p className="text-sm font-bold">{projeto.nome}</p>
                <p className="text-xs text-base-content/50">
                  {projeto.categoria} · Coord. {projeto.coordenador}
                </p>
              </div>
              <div className="flex gap-4 text-xs text-info">
                <span>{pluralizar(projeto.beneficiarios, 'beneficiário', 'beneficiários')}</span>
                <span>{pluralizar(projeto.membros, 'membro', 'membros')}</span>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Card title={<Titulo>Distribuição por categoria</Titulo>}>
        <ul className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          {categorias.map(([nome, total]) => (
            <li key={nome} className="flex items-start gap-3">
              <span className="badge badge-xs badge-primary mt-1.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-xs font-bold">{nome}</p>
                <p className="text-xs text-base-content/50">{pluralizar(total, 'projeto', 'projetos')}</p>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </main>
  )
}

export default GestaoVisaoGeral