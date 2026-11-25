import type { StatusBadgeColor, StatusBadgeVariant } from '../../../components/badges/status-badge/index.tsx'
import type {
  AcaoDeAuditoria,
  Mudanca,
  RegistroDeAuditoria,
  TipoDeEntidade,
} from '../../../api/services/gestao/auditoria/types.ts'
import { isoParaBR } from '../../../lib/format.ts'

type Acao = { value: AcaoDeAuditoria; label: string; cor: StatusBadgeColor; variante?: StatusBadgeVariant }

/** Na ordem dos filtros. */
export const ACOES: Acao[] = [
  { value: 'criado', label: 'Criado', cor: 'success' },
  { value: 'editado', label: 'Editado', cor: 'info' },
  { value: 'excluido', label: 'Excluído', cor: 'error' },
  { value: 'desvinculado', label: 'Desvinculado', cor: 'warning' },
]

/** Na ordem dos filtros. */
export const TIPOS_DE_ENTIDADE: { value: TipoDeEntidade; label: string }[] = [
  { value: 'projeto', label: 'Projeto' },
  { value: 'educando', label: 'Educando' },
  { value: 'funcionario', label: 'Equipe' },
  { value: 'atividade', label: 'Atividade' },
  { value: 'participante', label: 'Participante' },
]

const ROTULOS_DOS_TIPOS = Object.fromEntries(TIPOS_DE_ENTIDADE.map(({ value, label }) => [value, label])) as Record<
  TipoDeEntidade,
  string
>

/** Campos conhecidos da gestão. Um campo novo no backend aparece com o nome que chegar, sem quebrar a tela. */
const ROTULOS_DOS_CAMPOS: Record<string, string> = {
  nome: 'Nome',
  tipo: 'Tipo',
  dataInicio: 'Início',
  dataFim: 'Fim',
  financiadorCnpj: 'Financiador',
  titulo: 'Título',
  dataHora: 'Data/Hora',
  projetoId: 'Projeto',
  presenca: 'Presença',
  cpf: 'CPF',
  nascimento: 'Nascimento',
  sexo: 'Sexo',
  raca: 'Raça',
  estadoCivil: 'Estado civil',
  telefoneFixo: 'Telefone fixo',
  celular: 'Celular',
  email: 'E-mail',
  identidadeRg: 'RG',
  identidadeEmissao: 'Emissão do RG',
  identidadeOrgao: 'Órgão emissor',
  pis: 'PIS',
  enderecoCep: 'CEP',
  enderecoBairro: 'Bairro',
  enderecoNumero: 'Número',
  nomePai: 'Nome do pai',
  nomeMae: 'Nome da mãe',
  escolaridadeNivel: 'Escolaridade',
  escolaridadeInstituicao: 'Instituição',
  escolaridadeCurso: 'Curso',
  cnpj: 'CNPJ',
  ctps: 'CTPS',
  situacaoSocioeconomica: 'Situação socioeconômica',
  numPessoasFamilia: 'Pessoas na família',
  rendaFamiliar: 'Renda familiar',
  programaTransferencia: 'Programa de transferência',
  tipoMoradia: 'Tipo de moradia',
  motivoIngresso: 'Motivo de ingresso',
  doencasCronicas: 'Doenças crônicas',
  responsaveis: 'Responsáveis',
  participantes: 'Participantes',
}

const CAMPOS_DE_DATA = new Set(['dataInicio', 'dataFim', 'nascimento', 'identidadeEmissao'])
const CAMPOS_DE_DATA_E_HORA = new Set(['dataHora'])
const CAMPOS_DE_DINHEIRO = new Set(['rendaFamiliar'])

const FORMATO_DE_DINHEIRO = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/** `presenca` chega como texto: `true`, `false` ou nulo (não registrado). */
const ROTULOS_DOS_VALORES: Record<string, string> = {
  true: 'Presente',
  false: 'Ausente',
}

export function rotuloDoTipo(tipo: TipoDeEntidade): string {
  return ROTULOS_DOS_TIPOS[tipo] ?? tipo
}

export function rotuloDoCampo(campo: string): string {
  return ROTULOS_DOS_CAMPOS[campo] ?? campo
}

/** `2026-10-05T14:00:00Z` → `05/10/2026 11:00`, no horário local. */
function dataHoraLocal(iso: string): string {
  const data = new Date(iso)

  if (Number.isNaN(data.getTime())) return iso

  return data.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

export function formatarValor(campo: string, valor: string | null): string {
  if (valor === null || valor === '') return '—'
  if (CAMPOS_DE_DINHEIRO.has(campo)) return FORMATO_DE_DINHEIRO.format(Number(valor))
  if (CAMPOS_DE_DATA.has(campo)) return isoParaBR(valor.slice(0, 10))
  if (CAMPOS_DE_DATA_E_HORA.has(campo)) return dataHoraLocal(valor)
  if (campo === 'presenca') return ROTULOS_DOS_VALORES[valor] ?? valor

  return valor
}

/** Ex.: `Fim: 15/12/2026 → 31/12/2026`. */
export function descreverMudanca({ campo, de, para }: Mudanca): string {
  return `${rotuloDoCampo(campo)}: ${formatarValor(campo, de)} → ${formatarValor(campo, para)}`
}

/**
 * O que a linha da lista mostra; o antes → depois completo fica no detalhe.
 * Ex.: `Motivo: cadastro duplicado`, `Nome, Fim`, `5 campos`.
 */
export function resumir({ acao, motivo, mudancas }: RegistroDeAuditoria): string {
  if (motivo) return `Motivo: ${motivo}`
  if (mudancas.length === 0) return '—'
  if (acao === 'editado' || mudancas.length <= 2) return mudancas.map(({ campo }) => rotuloDoCampo(campo)).join(', ')

  return `${mudancas.length} campos`
}

/** `2026-08-25T14:32:10-03:00` → `25/08/2026 14:32`, no horário em que foi registrado. */
export function dataHora(quando: string): string {
  return `${isoParaBR(quando.slice(0, 10))} ${quando.slice(11, 16)}`
}