import { useState } from 'react'
import type { ReactNode } from 'react'
import { URL_DO_DESAFIO } from '../../api/services/auth/solicitar-redefinicao.ts'
import StatusBadge, { type StatusBadgeColor } from '../../components/badges/status-badge/index.tsx'
import Logo from '../../components/brand/logo/index.tsx'
import Button, { type ButtonColor, type ButtonVariant } from '../../components/buttons/button/index.tsx'
import IconButton from '../../components/buttons/icon-button/index.tsx'
import Card from '../../components/cards/card/index.tsx'
import BarList from '../../components/charts/bar-list/index.tsx'
import OptionCard from '../../components/cards/option-card/index.tsx'
import StatCard from '../../components/cards/stat-card/index.tsx'
import FileGallery from '../../components/data-display/file-gallery/index.tsx'
import { LegendItem } from '../../components/data-display/legend/index.tsx'
import ProgressBar from '../../components/data-display/progress-bar/index.tsx'
import ErrorState from '../../components/feedback/error-state/index.tsx'
import { useToast } from '../../components/feedback/toast/toast-context.ts'
import ChipGroup from '../../components/filters/chip-group/index.tsx'
import FilterBar from '../../components/filters/filter-bar/index.tsx'
import FilterChip from '../../components/filters/filter-chip/index.tsx'
import FilterMenu from '../../components/filters/filter-menu/index.tsx'
import PeriodStepper from '../../components/filters/period-stepper/index.tsx'
import { GridIcon } from '../../components/icons/grid-icon/index.tsx'
import { MoneyIcon } from '../../components/icons/money-icon/index.tsx'
import { PencilIcon } from '../../components/icons/pencil-icon/index.tsx'
import { TrashIcon } from '../../components/icons/trash-icon/index.tsx'
import Captcha from '../../components/inputs/captcha/index.tsx'
import Checkbox from '../../components/inputs/checkbox/index.tsx'
import CurrencyField from '../../components/inputs/currency-field/index.tsx'
import DateField from '../../components/inputs/date-field/index.tsx'
import FileInput, { type FileInputItem } from '../../components/inputs/file-input/index.tsx'
import SegmentedControl from '../../components/inputs/segmented-control/index.tsx'
import SearchField from '../../components/inputs/search-field/index.tsx'
import Select from '../../components/inputs/select/index.tsx'
import Switch from '../../components/inputs/switch/index.tsx'
import TextField from '../../components/inputs/text-field/index.tsx'
import Textarea from '../../components/inputs/textarea/index.tsx'
import FormSection from '../../components/forms/form-section/index.tsx'
import DetailList from '../../components/data-display/detail-list/index.tsx'
import { ActionBar } from '../../components/layout/action-bar/index.tsx'
import { PageHeader } from '../../components/layout/page-header/index.tsx'
import List from '../../components/lists/list/index.tsx'
import ListRow from '../../components/lists/list-row/index.tsx'
import ConfirmDialog from '../../components/modals/confirm-dialog/index.tsx'
import { Modal } from '../../components/modals/modal/index.tsx'
import DataTable from '../../components/tables/data-table/index.tsx'
import { mesPorExtensoDoMes, somarMeses } from '../../lib/format.ts'

type Modulo = 'primary' | 'secondary'

const CORES_BADGE: StatusBadgeColor[] = ['neutral', 'primary', 'secondary', 'success', 'warning', 'error', 'info']
const CORES_BOTAO: ButtonColor[] = ['default', 'primary', 'secondary', 'neutral']
const VARIANTES_BOTAO: ButtonVariant[] = ['solid', 'outline', 'ghost']

const CATEGORIAS_DEMO = [
  { value: 'doacoes', label: 'Doações' },
  { value: 'patrocinio', label: 'Patrocínio' },
  { value: 'editais', label: 'Editais' },
  { value: 'servicos', label: 'Serviços' },
]

type Linha = { id: string; descricao: string; valor: string; status: string }

const LINHAS: Linha[] = [
  { id: '1', descricao: 'Doação mensal', valor: 'R$ 15.000,00', status: 'Pago' },
  { id: '2', descricao: 'Folha de pagamento', valor: 'R$ 32.000,00', status: 'Pendente' },
  { id: '3', descricao: 'Licenças SaaS', valor: 'R$ 4.320,00', status: 'Pago' },
]

function Secao({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  return (
    <section id={id} className="space-y-6 scroll-mt-8">
      <h2 className="font-display text-2xl text-base-content border-b border-base-300 pb-2">{titulo}</h2>
      {children}
    </section>
  )
}

function Demo({
  nome,
  pasta,
  classes,
  children,
}: {
  nome: string
  pasta: string
  classes?: string
  children: ReactNode
}) {
  return (
    <article className="rounded-box border border-base-300 bg-base-200 p-5 space-y-4">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="font-medium text-base-content">{nome}</h3>
        <code className="text-xs text-base-content/50">{pasta}</code>
        {classes && <code className="text-xs text-base-content/40">daisyUI: {classes}</code>}
      </header>
      <div className="flex flex-wrap items-start gap-6">{children}</div>
    </article>
  )
}

function Variacao({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-base-content/40">
        {rotulo}
      </span>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

function Componentes() {
  const [modulo, setModulo] = useState<Modulo>('secondary')
  const [barraClicada, setBarraClicada] = useState<string | null>(null)
  const { showToast } = useToast()

  const [texto, setTexto] = useState('Doação mensal — Parceiro A')
  const [valor, setValor] = useState(28500)
  const [data, setData] = useState('2026-08-25')
  const [tipo, setTipo] = useState('entrada')
  const [anexos, setAnexos] = useState<FileInputItem[]>([{ id: 'nf', name: 'NF-2891.pdf', href: '#campos' }])
  const [chips, setChips] = useState<string[]>(['doacoes'])
  const [modalAberto, setModalAberto] = useState(false)
  const [confirmAberto, setConfirmAberto] = useState(false)
  const [moduloSelecionado, setModuloSelecionado] = useState<'gestao' | 'financeiro'>('financeiro')
  const [busca, setBusca] = useState('')
  const [mes, setMes] = useState('2026-08')
  const [captcha, setCaptcha] = useState<string | null>(null)
  const [versaoDoCaptcha, setVersaoDoCaptcha] = useState(0)

  const alternarChip = (valorChip: string) =>
    setChips((atual) =>
      atual.includes(valorChip) ? atual.filter((item) => item !== valorChip) : [...atual, valorChip],
    )

  return (
    <div className="min-h-screen bg-base-100">
      <div className="mx-auto max-w-6xl space-y-12 p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <PageHeader
            title="Componentes"
            subtitle="Vitrine dos componentes compartilhados, em todas as variações"
          />
          <div className="flex items-center gap-3">
            <SegmentedControl
              name="modulo-showcase"
              options={[
                { value: 'primary', label: 'Projetos' },
                { value: 'secondary', label: 'Financeiro' },
              ]}
              value={modulo}
              onChange={(value) => setModulo(value as Modulo)}
              color={modulo}
              size="sm"
            />
          </div>
        </div>

        <p className="max-w-3xl text-sm text-base-content/70">
          Todo componente de <code>src/components</code> aparece aqui com seus estados. Ao criar um
          componente novo, adicione-o nesta página — é o critério de aceite das issues de componente.
          O seletor acima troca a cor do módulo ({modulo === 'primary' ? 'Projetos' : 'Financeiro'}) e o
          botão ao lado troca o tema.
        </p>

        <Secao id="botoes" titulo="Botões">
          <Demo nome="Button" pasta="buttons/button" classes="btn · btn-{cor} · btn-outline · btn-ghost">
            {VARIANTES_BOTAO.map((variante) => (
              <Variacao key={variante} rotulo={variante}>
                {CORES_BOTAO.map((cor) => (
                  <Button key={cor} color={cor} variant={variante}>
                    {cor}
                  </Button>
                ))}
              </Variacao>
            ))}
            <Variacao rotulo="tamanhos">
              <Button color={modulo} size="sm">
                Pequeno
              </Button>
              <Button color={modulo}>Médio</Button>
              <Button color={modulo} size="lg">
                Grande
              </Button>
            </Variacao>
            <Variacao rotulo="estados">
              <Button color={modulo} loading>
                Salvando
              </Button>
              <Button color={modulo} disabled>
                Desabilitado
              </Button>
            </Variacao>
            <Variacao rotulo="block">
              <div className="w-64">
                <Button color={modulo} block>
                  Ocupa a largura
                </Button>
              </div>
            </Variacao>
          </Demo>

          <Demo nome="IconButton" pasta="buttons/icon-button" classes="btn btn-square · btn-circle">
            <Variacao rotulo="formatos">
              <IconButton icon={<PencilIcon className="size-4" />} label="Editar" />
              <IconButton icon={<TrashIcon className="size-4" />} label="Excluir" shape="circle" />
            </Variacao>
            <Variacao rotulo="variantes">
              <IconButton icon={<PencilIcon className="size-4" />} label="Editar" variant="outline" color={modulo} />
              <IconButton icon={<PencilIcon className="size-4" />} label="Editar" variant="solid" color={modulo} />
              <IconButton icon={<PencilIcon className="size-4" />} label="Editar" disabled />
            </Variacao>
            <Variacao rotulo="tamanhos">
              <IconButton icon={<PencilIcon className="size-3" />} label="Editar" size="sm" />
              <IconButton icon={<PencilIcon className="size-4" />} label="Editar" />
              <IconButton icon={<PencilIcon className="size-5" />} label="Editar" size="lg" />
            </Variacao>
          </Demo>
        </Secao>

        <Secao id="campos" titulo="Campos de formulário">
          <Demo nome="TextField" pasta="inputs/text-field" classes="fieldset · input · input-error">
            <div className="w-64">
              <TextField label="Descrição" value={texto} onChange={(e) => setTexto(e.target.value)} />
            </div>
            <div className="w-64">
              <TextField label="Com ajuda" placeholder="Opcional" hint="Aparece na listagem." />
            </div>
            <div className="w-64">
              <TextField label="Com erro" defaultValue="ana@ong" error="Informe um e-mail válido." />
            </div>
            <div className="w-64">
              <TextField label="Desabilitado" defaultValue="Somente leitura" disabled />
            </div>
            <div className="w-48">
              <TextField label="Pequeno" size="sm" placeholder="sm" />
            </div>
            <div className="w-64">
              <TextField label="Com sugestões" placeholder="Digite ou escolha" suggestions={['Própria', 'Alugada', 'Cedida']} />
            </div>
          </Demo>

          <Demo nome="FormSection" pasta="forms/form-section" classes="collapse · collapse-arrow">
            <div className="w-full max-w-md space-y-4">
              <FormSection title="Identificação">
                <TextField label="Nome *" placeholder="Nome completo" />
              </FormSection>
              <FormSection title="Endereço" description="Opcional: começa fechada" collapsible>
                <TextField label="CEP" placeholder="00000-000" />
              </FormSection>
            </div>
          </Demo>

          <Demo nome="CurrencyField" pasta="inputs/currency-field" classes="input · label (prefixo)">
            <div className="w-56">
              <CurrencyField label="Valor" value={valor} onChange={setValor} />
            </div>
            <div className="w-56">
              <CurrencyField label="Dólar" value={valor} onChange={setValor} currency="USD" locale="en-US" />
            </div>
            <div className="w-56">
              <CurrencyField label="Com erro" value={0} onChange={() => {}} error="Informe um valor." />
            </div>
          </Demo>

          <Demo nome="DateField" pasta="inputs/date-field" classes='input type="date"'>
            <div className="w-56">
              <DateField label="Data" value={data} onChange={setData} />
            </div>
            <div className="w-56">
              <DateField label="Com erro" value="" onChange={() => {}} error="Informe a data." />
            </div>
          </Demo>

          <Demo nome="Select" pasta="inputs/select" classes="select · select-error">
            <div className="w-56">
              <Select
                label="Categoria"
                options={[
                  { value: 'doacoes', label: 'Doações' },
                  { value: 'patrocinio', label: 'Patrocínio' },
                ]}
                defaultValue="doacoes"
              />
            </div>
            <div className="w-56">
              <Select label="Com placeholder" placeholder="Nenhum" options={[{ value: 'a', label: 'Opção A' }]} defaultValue="" />
            </div>
            <div className="w-56">
              <Select label="Com erro" options={[{ value: 'a', label: 'Opção A' }]} error="Escolha uma opção." />
            </div>
          </Demo>

          <Demo nome="Textarea" pasta="inputs/textarea" classes="textarea">
            <div className="w-72">
              <Textarea label="Descrição do projeto" rows={3} placeholder="Descreva o projeto..." />
            </div>
            <div className="w-72">
              <Textarea label="Com erro" rows={3} error="Campo obrigatório." />
            </div>
          </Demo>

          <Demo nome="SegmentedControl" pasta="inputs/segmented-control" classes="join · join-item btn">
            <SegmentedControl
              name="tipo-showcase"
              label="Tipo"
              options={[
                { value: 'entrada', label: '↑ Entrada' },
                { value: 'saida', label: '↓ Saída' },
                { value: 'planejado', label: '⏳ Planejado' },
              ]}
              value={tipo}
              onChange={setTipo}
            />
            <SegmentedControl
              name="tipo-showcase-cor"
              label={`Com cor (${modulo})`}
              color={modulo}
              options={[
                { value: 'entrada', label: 'Entrada' },
                { value: 'saida', label: 'Saída' },
              ]}
              value={tipo}
              onChange={setTipo}
            />
            <SegmentedControl
              name="tipo-showcase-sm"
              label="Pequeno"
              size="sm"
              options={[
                { value: 'entrada', label: 'Entrada' },
                { value: 'saida', label: 'Saída' },
              ]}
              value={tipo}
              onChange={setTipo}
            />
          </Demo>

          <Demo nome="Checkbox e Switch" pasta="inputs/checkbox · inputs/switch" classes="checkbox · toggle">
            <Variacao rotulo="checkbox">
              <Checkbox label="Valor" defaultChecked />
              <Checkbox label="Projeto" color="primary" defaultChecked />
              <Checkbox label="Desabilitado" disabled />
            </Variacao>
            <Variacao rotulo="switch">
              <Switch label="Recorrente" color={modulo} defaultChecked />
              <Switch label="Com ajuda" hint="Gera pendências automaticamente." />
            </Variacao>
          </Demo>

          <Demo nome="FileInput" pasta="inputs/file-input" classes="file-input">
            <div className="w-72">
              <FileInput
                label="Anexos"
                files={anexos}
                hint="Nota fiscal, comprovante ou contrato."
                onAdd={(arquivos) =>
                  setAnexos([
                    ...anexos,
                    ...Array.from(arquivos).map((arquivo) => ({ id: `${arquivo.name}-${arquivo.lastModified}`, name: arquivo.name })),
                  ])
                }
                onRemove={(id) => setAnexos(anexos.filter((anexo) => anexo.id !== id))}
              />
            </div>
            <Variacao rotulo="enviando e com erro">
              <div className="w-72">
                <FileInput
                  label="Anexos"
                  name="anexos-estados"
                  files={[
                    { id: 'a', name: 'contrato.pdf', href: '#campos' },
                    { id: 'b', name: 'comprovante.png', status: 'uploading' },
                    { id: 'c', name: 'planilha.xlsx', status: 'error', message: 'Tipo de arquivo não aceito.' },
                  ]}
                  onAdd={() => {}}
                  onRemove={() => {}}
                />
              </div>
            </Variacao>
          </Demo>

          <Demo nome="Captcha" pasta="inputs/captcha" classes="altcha-widget (ALTCHA)">
            <div className="w-72 space-y-3">
              <Captcha key={versaoDoCaptcha} challengeUrl={URL_DO_DESAFIO} onChange={setCaptcha} />
              <p className="text-xs text-base-content/60">
                {captcha ? `Payload: ${captcha.slice(0, 24)}…` : 'Sem payload (precisa do auth-service ou do npm run dev:mock).'}
              </p>
              <Button size="sm" variant="outline" onClick={() => {
                  setCaptcha(null)
                  setVersaoDoCaptcha((versao) => versao + 1)
                }}>
                Reiniciar (nova key)
              </Button>
            </div>
          </Demo>
        </Secao>

        <Secao id="filtros" titulo="Filtros">
          <Demo nome="SearchField" pasta="inputs/search-field" classes="input · type=search">
            <div className="w-64">
              <SearchField value={busca} onChange={setBusca} placeholder="Buscar lançamento" />
            </div>
            <div className="w-64">
              <SearchField value="doação" onChange={() => {}} placeholder="Com texto e limpar" />
            </div>
          </Demo>

          <Demo nome="PeriodStepper" pasta="filters/period-stepper" classes="join · btn">
            <Variacao rotulo="navegável">
              <PeriodStepper
                label={mesPorExtensoDoMes(mes)}
                onPrevious={() => setMes(somarMeses(mes, -1))}
                onNext={() => setMes(somarMeses(mes, 1))}
              />
            </Variacao>
            <Variacao rotulo="no limite do intervalo">
              <PeriodStepper label="Janeiro 2026" onPrevious={() => {}} onNext={() => {}} disabledPrevious />
            </Variacao>
          </Demo>

          <Demo nome="FilterMenu" pasta="filters/filter-menu" classes="dropdown · menu · checkbox">
            <Variacao rotulo="fechado e com contador">
              <FilterMenu
                label="Categoria"
                color={modulo}
                options={CATEGORIAS_DEMO}
                selected={chips}
                onToggle={alternarChip}
              />
              <FilterMenu label="Projeto" color={modulo} options={CATEGORIAS_DEMO} selected={[]} onToggle={() => {}} />
              <FilterMenu label="Desabilitado" options={CATEGORIAS_DEMO} selected={[]} onToggle={() => {}} disabled />
            </Variacao>
          </Demo>

          <Demo nome="FilterChip" pasta="filters/filter-chip" classes="badge badge-soft">
            <Variacao rotulo="ativos">
              {chips.length === 0 ? (
                <span className="text-sm text-base-content/40">Selecione algo no menu acima</span>
              ) : (
                chips.map((chip) => (
                  <FilterChip
                    key={chip}
                    color={modulo}
                    label={CATEGORIAS_DEMO.find((opcao) => opcao.value === chip)?.label ?? chip}
                    onRemove={() => alternarChip(chip)}
                  />
                ))
              )}
            </Variacao>
          </Demo>

          <Demo nome="ChipGroup" pasta="filters/chip-group" classes="btn btn-sm · btn-outline">
            <ChipGroup label="Categorias" color={modulo} options={CATEGORIAS_DEMO} selected={chips} onToggle={alternarChip} />
          </Demo>

          <Demo nome="FilterBar" pasta="filters/filter-bar" classes="rounded-box · badge">
            <div className="w-full">
              <FilterBar
                activeCount={chips.length + (busca ? 1 : 0)}
                onClear={() => {
                  setChips([])
                  setBusca('')
                }}
                chips={
                  <>
                    {busca && <FilterChip label={`"${busca}"`} color={modulo} onRemove={() => setBusca('')} />}
                    {chips.map((chip) => (
                      <FilterChip
                        key={chip}
                        color={modulo}
                        label={CATEGORIAS_DEMO.find((opcao) => opcao.value === chip)?.label ?? chip}
                        onRemove={() => alternarChip(chip)}
                      />
                    ))}
                  </>
                }
              >
                <SearchField value={busca} onChange={setBusca} placeholder="Buscar" className="w-56" />
                <FilterMenu label="Categoria" color={modulo} options={CATEGORIAS_DEMO} selected={chips} onToggle={alternarChip} />
                <FilterMenu label="Projeto" color={modulo} options={CATEGORIAS_DEMO} selected={[]} onToggle={() => {}} />
              </FilterBar>
            </div>
          </Demo>
        </Secao>

        <Secao id="dados" titulo="Exibição de dados">
          <Demo nome="StatusBadge" pasta="badges/status-badge" classes="badge · badge-{cor}">
            {(['solid', 'soft', 'outline'] as const).map((variante) => (
              <Variacao key={variante} rotulo={variante}>
                {CORES_BADGE.map((cor) => (
                  <StatusBadge key={cor} label={cor} color={cor} variant={variante} />
                ))}
              </Variacao>
            ))}
          </Demo>

          <Demo nome="StatCard" pasta="cards/stat-card" classes="stats · stat">
            <StatCard label="Entradas pagas" value="R$ 66.200,00" sub="12 lançamentos" tone="success" />
            <StatCard label="Saídas pagas" value="R$ 42.690,00" tone="error" />
            <StatCard label="Saldo" value="R$ 23.510,00" sub="+18% sobre julho" tone={modulo} />
          </Demo>

          <Demo nome="DetailList" pasta="data-display/detail-list" classes="grid · dl">
            <div className="w-full">
              <DetailList
                sections={[
                  {
                    title: 'Contato',
                    items: [
                      { label: 'Telefone', value: '(51) 3333-1000' },
                      { label: 'E-mail', value: null },
                    ],
                  },
                  {
                    title: 'Endereço',
                    items: [
                      { label: 'Bairro', value: 'Centro' },
                      { label: 'Número', value: '500' },
                    ],
                  },
                ]}
              />
            </div>
          </Demo>

          <Demo nome="FileGallery" pasta="data-display/file-gallery" classes="rounded-box · link">
            <div className="grid w-full gap-6 md:grid-cols-2">
              <Variacao rotulo="imagem, arquivo e indisponível">
                <FileGallery
                  className="w-full"
                  files={[
                    { id: 'logo', name: 'favicon.svg', href: '/favicon.svg' },
                    { id: 'nf', name: 'NF-2891.pdf', href: '#campos' },
                    { id: 'antigo', name: 'contrato-antigo.pdf' },
                  ]}
                />
              </Variacao>
              <Variacao rotulo="vazio">
                <FileGallery files={[]} emptyMessage="Nenhum anexo." />
              </Variacao>
            </div>
          </Demo>

          <Demo nome="ProgressBar" pasta="data-display/progress-bar" classes="progress · progress-*">
            <div className="grid w-full gap-6 md:grid-cols-2">
              <Variacao rotulo="Cores">
                <div className="w-full space-y-3">
                  {(['neutral', 'primary', 'secondary', 'success', 'warning', 'error'] as const).map((cor) => (
                    <ProgressBar key={cor} label={cor} valueLabel="60%" value={60} color={cor} />
                  ))}
                </div>
              </Variacao>
              <Variacao rotulo="Tamanhos e limites">
                <div className="w-full space-y-3">
                  <ProgressBar label="xs · 0%" valueLabel="0%" value={0} size="xs" color={modulo} />
                  <ProgressBar label="sm · 50%" valueLabel="50%" value={50} size="sm" color={modulo} />
                  <ProgressBar label="md · 100%" valueLabel="100%" value={100} size="md" color={modulo} />
                  <ProgressBar label="Acima do máximo (130 de 100)" valueLabel="130%" value={130} color="error" />
                  <ProgressBar ariaLabel="Sem rótulo" value={35} color={modulo} />
                </div>
              </Variacao>
            </div>
          </Demo>

          <Demo nome="BarList" pasta="charts/bar-list" classes="progress">
            <div className="grid w-full gap-6 md:grid-cols-3">
              <Variacao rotulo="Estático, com rodapé">
                <div className="w-full">
                  <BarList
                    color="error"
                    items={[
                      { id: 'pessoal', label: 'Pessoal', value: 28500, valueLabel: 'R$ 28.500', hint: '63%' },
                      { id: 'infra', label: 'Infra', value: 14190, valueLabel: 'R$ 14.190', hint: '31%' },
                      { id: 'operacoes', label: 'Operações', value: 3200, valueLabel: 'R$ 3.200', hint: '7%' },
                    ]}
                    footer={<span className="flex justify-between"><span>Total</span><strong>R$ 45.890</strong></span>}
                  />
                </div>
              </Variacao>
              <Variacao rotulo="Clicável">
                <div className="w-full space-y-2">
                  <BarList
                    color={modulo}
                    items={[
                      { id: 'Doações', label: 'Doações', value: 16200, valueLabel: 'R$ 16.200' },
                      { id: 'Patrocínio', label: 'Patrocínio', value: 42000, valueLabel: 'R$ 42.000' },
                      { id: 'Editais', label: 'Editais', value: 25000, valueLabel: 'R$ 25.000' },
                    ]}
                    onItemClick={setBarraClicada}
                  />
                  <p className="text-xs text-base-content/60">
                    {barraClicada ? `Clicou em: ${barraClicada}` : 'Clique num item.'}
                  </p>
                </div>
              </Variacao>
              <Variacao rotulo="Vazio">
                <div className="w-full">
                  <BarList items={[]} emptyMessage="Sem despesas no mês." />
                </div>
              </Variacao>
            </div>
          </Demo>

          <Demo nome="List e ListRow" pasta="lists/list · lists/list-row" classes="list · list-row">
            <div className="w-full max-w-2xl">
              <List ariaLabel="Exemplo de lista">
                <ListRow
                  icon="↑"
                  title="Doação mensal — Parceiro A"
                  meta="20/08/2026 · Doações · Reforço Escolar"
                  badge={<StatusBadge label="Pago" color="success" />}
                  value="+R$ 15.000,00"
                  valueTone="success"
                  actions={<IconButton icon={<PencilIcon className="size-4" />} label="Editar" size="sm" />}
                />
                <ListRow
                  icon="↓"
                  title="Folha de pagamento (clicável)"
                  meta="05/08/2026 · Pessoal · Geral"
                  badge={<StatusBadge label="Pendente" color="warning" />}
                  value="−R$ 32.000,00"
                  valueTone="error"
                  onClick={() => showToast('Linha clicada.', 'info')}
                  actions={<IconButton icon={<PencilIcon className="size-4" />} label="Editar" size="sm" />}
                />
                <ListRow
                  muted
                  icon="⊘"
                  title="Campanha de captação"
                  meta="14/08/2026 · Marketing · cancelado"
                  badge={<StatusBadge label="Cancelado" color="neutral" />}
                  value="−R$ 2.800,00"
                />
              </List>
            </div>
          </Demo>

          <Demo nome="DataTable" pasta="tables/data-table" classes="table · table-zebra · skeleton">
            <div className="w-full space-y-6">
              <Variacao rotulo="com dados">
                <div className="w-full">
                  <DataTable
                    columns={[
                      { key: 'descricao', header: 'Descrição', sortable: true },
                      { key: 'valor', header: 'Valor', align: 'right' },
                      {
                        key: 'status',
                        header: 'Status',
                        render: (linha: Linha) => (
                          <StatusBadge
                            label={linha.status}
                            color={linha.status === 'Pago' ? 'success' : 'warning'}
                          />
                        ),
                      },
                    ]}
                    rows={LINHAS}
                    getRowId={(linha) => linha.id}
                    zebra
                  />
                </div>
              </Variacao>
              <Variacao rotulo="carregando">
                <div className="w-full">
                  <DataTable
                    columns={[
                      { key: 'descricao', header: 'Descrição' },
                      { key: 'valor', header: 'Valor', align: 'right' },
                    ]}
                    rows={[] as Linha[]}
                    loading
                    skeletonRows={3}
                  />
                </div>
              </Variacao>
              <Variacao rotulo="vazio">
                <div className="w-full">
                  <DataTable
                    columns={[
                      { key: 'descricao', header: 'Descrição' },
                      { key: 'valor', header: 'Valor', align: 'right' },
                    ]}
                    rows={[] as Linha[]}
                    emptyMessage="Nenhum lançamento para o filtro selecionado."
                  />
                </div>
              </Variacao>
            </div>
          </Demo>

          <Demo nome="Card, LegendItem e Logo" pasta="cards/card · data-display/legend · brand/logo">
            <div className="w-72">
              <Card title="Orçamento do projeto" actions={<Button size="sm" color={modulo}>Editar</Button>}>
                <p className="text-sm text-base-content/70">Teto mensal de Reforço Escolar.</p>
              </Card>
            </div>
            <Variacao rotulo="legenda">
              <LegendItem label="Realizado" colorClass="bg-secondary" />
              <LegendItem label="Acima do teto" colorClass="bg-error" />
            </Variacao>
            <Variacao rotulo="logo">
              <Logo className="size-12 text-base-content" />
            </Variacao>
          </Demo>

          <Demo nome="OptionCard" pasta="cards/option-card" classes="card + radio">
            <div className="grid w-full max-w-md grid-cols-2 gap-3">
              <OptionCard
                icon={<GridIcon className="size-4" />}
                eyebrow="Gestão de"
                title="Projetos"
                color="primary"
                selected={moduloSelecionado === 'gestao'}
                onSelect={() => setModuloSelecionado('gestao')}
              />
              <OptionCard
                icon={<MoneyIcon className="size-4" />}
                eyebrow="Gestão"
                title="Financeira"
                color="secondary"
                selected={moduloSelecionado === 'financeiro'}
                onSelect={() => setModuloSelecionado('financeiro')}
              />
            </div>
          </Demo>
        </Secao>

        <Secao id="layout" titulo="Layout">
          <Demo nome="PageHeader e ActionBar" pasta="layout/page-header · layout/action-bar">
            <div className="w-full space-y-4 rounded-box border border-base-300 bg-base-100 p-5">
              <PageHeader title="Lançamentos" subtitle="Agosto 2026" />
              <ActionBar
                leftContent={<span>15 lançamentos no mês</span>}
                rightContent={<Button color={modulo}>+ Novo lançamento</Button>}
              />
            </div>
          </Demo>
        </Secao>

        <Secao id="feedback" titulo="Feedback e overlays">
          <Demo nome="Toast" pasta="feedback/toast" classes="toast · alert">
            <Variacao rotulo="disparar">
              <Button color="secondary" onClick={() => showToast('Lançamento criado.')}>
                Sucesso
              </Button>
              <Button variant="outline" onClick={() => showToast('Não foi possível salvar.', 'error')}>
                Erro
              </Button>
              <Button variant="ghost" onClick={() => showToast('Importação em andamento.', 'info')}>
                Informação
              </Button>
            </Variacao>
          </Demo>

          <Demo nome="ErrorState" pasta="feedback/error-state" classes="rounded-box · text-error">
            <Variacao rotulo="com nova tentativa">
              <ErrorState
                message="O servidor não respondeu."
                onRetry={() => showToast('Tentando de novo…', 'info')}
              />
            </Variacao>
            <Variacao rotulo="tentando de novo">
              <ErrorState message="O servidor não respondeu." onRetry={() => {}} retrying />
            </Variacao>
            <Variacao rotulo="só a mensagem, com título próprio">
              <ErrorState title="Lista indisponível" message="Não há o que tentar de novo aqui." />
            </Variacao>
          </Demo>

          <Demo nome="Modal" pasta="modals/modal" classes="modal · modal-box">
            <Button color={modulo} onClick={() => setModalAberto(true)}>
              Abrir modal
            </Button>
          </Demo>

          <Demo nome="ConfirmDialog" pasta="modals/confirm-dialog" classes="modal · btn-error">
            <Button variant="outline" onClick={() => setConfirmAberto(true)}>
              Abrir confirmação com motivo
            </Button>
          </Demo>

          <Demo nome="Carregando" pasta="daisyUI" classes="loading · skeleton">
            <Variacao rotulo="spinner">
              <span className="loading loading-spinner loading-md text-primary" />
              <span className="loading loading-dots loading-md" />
            </Variacao>
            <Variacao rotulo="skeleton">
              <div className="w-64 space-y-2">
                <div className="skeleton h-4 w-full" />
                <div className="skeleton h-4 w-3/4" />
              </div>
            </Variacao>
          </Demo>
        </Secao>

        <Modal isOpen={modalAberto} onClose={() => setModalAberto(false)} title="Novo lançamento">
          <div className="space-y-4">
            <TextField label="Descrição" placeholder="Ex: Doação mensal" />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setModalAberto(false)}>
                Cancelar
              </Button>
              <Button color={modulo} onClick={() => setModalAberto(false)}>
                Salvar
              </Button>
            </div>
          </div>
        </Modal>

        <ConfirmDialog
          isOpen={confirmAberto}
          title="Excluir lançamento"
          message="Esta ação fica registrada na auditoria."
          confirmLabel="Excluir"
          tone="danger"
          requireReason
          reasonPlaceholder="Ex: duplicidade"
          onCancel={() => setConfirmAberto(false)}
          onConfirm={(motivo) => {
            setConfirmAberto(false)
            showToast(`Excluído. Motivo: ${motivo}`)
          }}
        />
      </div>
    </div>
  )
}

export default Componentes
