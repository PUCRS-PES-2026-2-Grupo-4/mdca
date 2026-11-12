import './styles.css'
import { useQuery } from '@tanstack/react-query'
import Card from '../../../components/cards/card/index.tsx'
import ErrorState from '../../../components/feedback/error-state/index.tsx'
import ThemeToggle from '../../../components/toggles/theme-toggle/index.tsx'
import { PageHeader } from '../../../components/layout/page-header/index.tsx'
import { useTheme } from '../../../lib/use-theme.ts'
import { ActionBar } from '../../../components/layout/action-bar/index.tsx'
import { mensagemDeErro } from '../../../api/client/index.ts'
import { projetosQueryOptions } from '../../../api/services/gestao/projetos/listar-projetos.ts'
import { educandosQueryOptions } from '../../../api/services/gestao/educandos/listar-educandos.ts'
import { equipeQueryOptions } from '../../../api/services/gestao/equipe/listar-equipe.ts'
import type { ProjetoRef } from '../../../api/services/gestao/pessoa.ts'

function pluralizar(quantidade: number, singular: string, plural: string) {
  return `${quantidade} ${quantidade === 1 ? singular : plural}`
}

/** Quantas pessoas da lista participam do projeto. */
function contarNoProjeto(pessoas: { projetos: ProjetoRef[] }[], projetoId: number) {
  return pessoas.filter((pessoa) => pessoa.projetos.some((projeto) => projeto.id === projetoId)).length
}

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
  const projetosQuery = useQuery(projetosQueryOptions())
  const educandosQuery = useQuery(educandosQueryOptions())
  const equipeQuery = useQuery(equipeQueryOptions())

  const projetos = projetosQuery.data ?? []
  const educandos = educandosQuery.data ?? []
  const equipe = equipeQuery.data ?? []
  const consultaComErro = [projetosQuery, educandosQuery, equipeQuery].find((consulta) => consulta.isError)
  const carregando = projetosQuery.isPending || educandosQuery.isPending || equipeQuery.isPending

  const emAndamento = projetos.filter((projeto) => projeto.situacao === 'em_andamento')
  const emPlanejamento = projetos.filter((projeto) => projeto.situacao === 'nao_iniciado')
  const concluidos = projetos.filter((projeto) => projeto.situacao === 'encerrado')

  const educandosAtivos = educandos.filter((educando) => educando.status === 'ativo').length
  const educandosInativos = educandos.length - educandosAtivos
  const voluntarios = equipe.filter((membro) => membro.tipo === 'voluntario').length

  const categorias = Object.entries(
    projetos.reduce<Record<string, number>>((acc, projeto) => {
      const categoria = projeto.tipo ?? 'Sem tipo'
      acc[categoria] = (acc[categoria] ?? 0) + 1
      return acc
    }, {}),
  )

  const indicadores = [
    { titulo: 'Projetos ativos', valor: emAndamento.length, detalhe: `${emPlanejamento.length} em planejamento` },
    { titulo: 'Educandos', valor: educandosAtivos, detalhe: pluralizar(educandosInativos, 'inativo', 'inativos') },
    { titulo: 'Equipe ativa', valor: equipe.length, detalhe: pluralizar(voluntarios, 'voluntário', 'voluntários') },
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

      {consultaComErro ? (
        <ErrorState
          title="Não foi possível carregar a visão geral"
          message={mensagemDeErro(consultaComErro.error)}
          retrying={consultaComErro.isFetching}
          onRetry={() => void consultaComErro.refetch()}
        />
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {indicadores.map((indicador) => (
              <Card key={indicador.titulo}>
                <div className="stat p-0">
                  <div className="stat-title">
                    <Titulo>{indicador.titulo}</Titulo>
                  </div>
                  <div className="stat-value py-1 text-4xl">{carregando ? '—' : indicador.valor}</div>
                  <div className="stat-desc text-xs text-info">{carregando ? 'Carregando…' : indicador.detalhe}</div>
                </div>
              </Card>
            ))}
          </section>

          <Card title={<Titulo>Projetos em andamento</Titulo>}>
            {!carregando && emAndamento.length === 0 && (
              <p className="text-sm text-base-content/60">Nenhum projeto em andamento.</p>
            )}
            <ul className="list">
              {emAndamento.map((projeto) => (
                <li key={projeto.id} className="list-row items-center px-0">
                  <div className="list-col-grow">
                    <p className="text-sm font-bold">{projeto.nome}</p>
                    <p className="text-xs text-base-content/50">
                      {[projeto.tipo, projeto.financiadorNome && `Financ. ${projeto.financiadorNome}`]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <div className="flex gap-4 text-xs text-info">
                    <span>{pluralizar(contarNoProjeto(educandos, projeto.id), 'Educando', 'Educandos')}</span>
                    <span>{pluralizar(contarNoProjeto(equipe, projeto.id), 'membro', 'membros')}</span>
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <Card title={<Titulo>Distribuição por categoria</Titulo>}>
            {!carregando && categorias.length === 0 && (
              <p className="text-sm text-base-content/60">Nenhum projeto cadastrado.</p>
            )}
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
        </>
      )}
    </main>
  )
}

export default GestaoVisaoGeral
