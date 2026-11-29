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

/** "2 anexos não foram enviados — a.txt: motivo. b.png: motivo." — nome e motivo de cada um. */
export function descreverAnexosComFalha(falhas: AnexoComFalha[]): string {
  const quantos =
    falhas.length === 1 ? '1 anexo não foi enviado' : `${falhas.length} anexos não foram enviados`
  const itens = falhas.map(({ nome, motivo }) => `${nome}: ${comPonto(motivo)}`)

  return `${quantos} — ${itens.join(' ')}`
}
