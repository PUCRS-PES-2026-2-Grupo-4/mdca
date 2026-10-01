import './styles.css'
import Card from '../../../components/cards/card/index.tsx'
import ThemeToggle from '../../../components/toggles/theme-toggle/index.tsx'
import { PageHeader } from '../../../components/layout/page-header/index.tsx'
import { useTheme } from '../../../lib/use-theme.ts'
import { ActionBar } from '../../../components/layout/action-bar/index.tsx'

// ================================== MOCK ==================================================
type StatusProjeto = 'andamento' | 'planejamento' | 'concluido'
type tipoCategoria = 'servicoPublico' | 'Projeto' | 'Programa'
type Projeto = {
  id: number
  nome: string
  categoria: tipoCategoria
  financiador: string
  status: StatusProjeto
  educandos: number
  membros: number
}
const projetos: Projeto[] = [
  { id: 1, nome: 'Reforço Escolar', categoria: 'servicoPublico', financiador: 'Governo Estadual', status: 'andamento', educandos: 3, membros: 2 },
  { id: 2, nome: 'Futsal Comunitário', categoria: 'Programa', financiador: 'Centauro', status: 'andamento', educandos: 2, membros: 2 },
  { id: 3, nome: 'Inclusão Digital', categoria: 'Projeto', financiador: 'Google', status: 'andamento', educandos: 1, membros: 2 },
  { id: 4, nome: 'Saúde na Comunidade', categoria: 'servicoPublico', financiador: 'Governo Municipal', status: 'planejamento', educandos: 0, membros: 0 },
  { id: 5, nome: 'Oficina de Teatro', categoria: 'Projeto', financiador: 'PUCRS', status: 'concluido', educandos: 0, membros: 0 },
]
const educandosInativos = 1
const voluntarios = 3
// ================================== FIM DO MOCK ===========================================


function pluralizar(quantidade: number, singular: string, plural: string) {
  return `${quantidade} ${quantidade === 1 ? singular : plural}`
}

function consertaServPublico(categoria: string) {
  return categoria === 'servicoPublico' ? "Serviço Público" : categoria
}

// ===== Será utlizada quando tivermos o back e o front funcionando juntos ======================
// function projetoFinalizado(projeto: Pick<Projeto, 'dataFim'>, hoje: Date = new Date()): boolean {
//   const dataFim = projeto.dataFim
//   if (!dataFim) return false // sem data de fim (ou inválida) → não finalizado

//   const inicioDoDia = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
//   return inicioDoDia > dataFim
// }

// // Só os finalizados
// const finalizados = projetos.filter((projeto) => projetoFinalizado(projeto))

// // Só os em andamento
// const emAndamento = projetos.filter((projeto) => !projetoFinalizado(projeto))

// // Contagem
// const totalFinalizados = projetos.filter((projeto) => projetoFinalizado(projeto)).length
// =============================================================================================



function Titulo({ children }: { children: string }) {
  return (
    <span className="text-xs font-semibold uppercase tracking-[0.14em] text-base-content/50">{children}</span>
  )
}

function obterMesAnoAtual(): string {
  return (
    new Date()
    .toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
    .replace(' de ', ' ')
    .replace(/^./, (letra) => letra.toUpperCase())
  )
}

function GestaoVisaoGeral() {
  const [theme, setTheme] = useTheme()
  const emAndamento = projetos.filter((projeto) => projeto.status === 'andamento')
  const emPlanejamento = projetos.filter((projeto) => projeto.status === 'planejamento')
  const concluidos = projetos.filter((projeto) => projeto.status === 'concluido')

  const totalEducandos = projetos.reduce((total, projeto) => total + projeto.educandos, 0)
  const totalMembros = projetos.reduce((total, projeto) => total + projeto.membros, 0)

  const categorias = Object.entries(
    projetos.reduce<Record<string, number>>((acc, projeto) => {
      acc[projeto.categoria] = (acc[projeto.categoria] ?? 0) + 1
      return acc
    }, {}),
  )

  const indicadores = [
    { titulo: 'Projetos ativos', valor: emAndamento.length, detalhe: `${emPlanejamento.length} em planejamento` },
    { titulo: 'Educandos', valor: totalEducandos, detalhe: pluralizar(educandosInativos, 'inativo', 'inativos') },
    { titulo: 'Equipe ativa', valor: totalMembros, detalhe: pluralizar(voluntarios, 'voluntário', 'voluntários') },
    { titulo: 'Projetos concluídos', valor: concluidos.length, detalhe: 'histórico total' },
  ]

  return (
    <main className="min-h-screen space-y-5 bg-base-100 px-4 py-6 sm:px-6">
      <header className="flex items-start justify-between">
        <PageHeader title="Visão geral" subtitle={obterMesAnoAtual()} />
        <ActionBar rightContent={
          <>
          <ThemeToggle theme={theme} onChange={setTheme} />
          </>
        } />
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
                  {consertaServPublico(projeto.categoria)} · Financ. {projeto.financiador}
                </p>
              </div>
              <div className="flex gap-4 text-xs text-info">
                <span>{pluralizar(projeto.educandos, 'Educando', 'Educandos')}</span>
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
                <p className="text-xs font-bold">{consertaServPublico(nome)}</p>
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