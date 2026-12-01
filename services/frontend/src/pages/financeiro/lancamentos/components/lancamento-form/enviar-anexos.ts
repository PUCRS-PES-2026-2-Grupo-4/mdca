import { mensagemDeErro } from '../../../../../api/client/index.ts'
import { anexarArquivo } from '../../../../../api/services/financeiro/lancamentos/anexar-arquivo.ts'

export type AnexoComFalha = { nome: string; motivo: string }

/** O motivo que o servidor deu para recusar o arquivo, ou um genérico se ele não disse. */
export const motivoDaFalhaNoEnvio = (erro: unknown) => mensagemDeErro(erro, 'Não foi possível enviar o arquivo.')

/**
 * Envia os anexos de um lançamento recém-criado, todos de uma vez, e devolve os que
 * falharam com o motivo de cada um. Uma falha não impede as outras de subirem.
 */
export async function enviarAnexos(lancamentoId: number, arquivos: File[]): Promise<AnexoComFalha[]> {
  const envios = await Promise.allSettled(arquivos.map((arquivo) => anexarArquivo(lancamentoId, arquivo)))

  return envios.flatMap((envio, i) =>
    envio.status === 'rejected' ? [{ nome: arquivos[i].name, motivo: motivoDaFalhaNoEnvio(envio.reason) }] : [],
  )
}

const comPonto = (texto: string) => (/[.!?]$/.test(texto) ? texto : `${texto}.`)

/** Nomes por motivo que o aviso lista; os demais viram "e mais N". */
const NOMES_POR_MOTIVO = 3
const TAMANHO_MAXIMO_DO_NOME = 40

/** Encurta pelo meio, para manter o começo do nome e a extensão. */
function encurtarNome(nome: string): string {
  if (nome.length <= TAMANHO_MAXIMO_DO_NOME) return nome
  const metade = Math.floor((TAMANHO_MAXIMO_DO_NOME - 1) / 2)

  return `${nome.slice(0, metade)}…${nome.slice(nome.length - metade)}`
}

function listarNomes(nomes: string[]): string {
  const mostrados = nomes.slice(0, NOMES_POR_MOTIVO).map(encurtarNome)
  const restantes = nomes.length - mostrados.length
  if (restantes > 0) return `${mostrados.join(', ')} e mais ${restantes}`
  if (mostrados.length === 1) return mostrados[0]

  return `${mostrados.slice(0, -1).join(', ')} e ${mostrados[mostrados.length - 1]}`
}

/**
 * "3 anexos não foram enviados — a.txt e b.txt: motivo. c.png: outro motivo."
 * Arquivos com o mesmo motivo aparecem juntos, para o aviso não repetir o texto.
 */
export function descreverAnexosComFalha(falhas: AnexoComFalha[]): string {
  const quantos =
    falhas.length === 1 ? '1 anexo não foi enviado' : `${falhas.length} anexos não foram enviados`
  const nomesPorMotivo = new Map<string, string[]>()
  for (const { nome, motivo } of falhas) nomesPorMotivo.set(motivo, [...(nomesPorMotivo.get(motivo) ?? []), nome])
  const itens = [...nomesPorMotivo].map(([motivo, nomes]) => `${listarNomes(nomes)}: ${comPonto(motivo)}`)

  return `${quantos} — ${itens.join(' ')}`
}
