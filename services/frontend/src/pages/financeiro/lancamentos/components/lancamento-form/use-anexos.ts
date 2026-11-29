import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { mensagemDeErro } from '../../../../../api/client/index.ts'
import { invalidarLancamentos } from '../../../../../api/services/financeiro/invalidar.ts'
import { anexarArquivo } from '../../../../../api/services/financeiro/lancamentos/anexar-arquivo.ts'
import { removerAnexo } from '../../../../../api/services/financeiro/lancamentos/remover-anexo.ts'
import type { Lancamento } from '../../../../../api/services/financeiro/lancamentos/types.ts'
import { motivoDaFalhaNoEnvio } from './enviar-anexos.ts'

export type ItemDeAnexo = {
  chave: string
  nome: string
  url?: string
  estado?: 'enviando' | 'erro'
  mensagem?: string
  /** Presente quando o arquivo já está salvo no backend. */
  anexoId?: number
  /** Presente enquanto o arquivo não subiu: lançamento ainda não criado, ou envio que falhou. */
  arquivo?: File
}

/**
 * Anexos do formulário de lançamento. A API trata anexo numa rota própria, um arquivo
 * por vez, então:
 * - ao **editar**, anexar e remover valem na hora, sem esperar o "Salvar";
 * - ao **criar**, os arquivos ficam na fila (`naFila`) e a página os envia depois de
 *   criar o lançamento, que é quando existe um id para anexar.
 */
export function useAnexos(lancamento: Lancamento | undefined) {
  const queryClient = useQueryClient()
  const sequencia = useRef(0)
  const [itens, setItens] = useState<ItemDeAnexo[]>(() =>
    (lancamento?.anexos ?? []).map((anexo) => ({
      chave: `salvo-${anexo.id}`,
      nome: anexo.nome,
      url: anexo.url,
      anexoId: anexo.id,
    })),
  )

  const alterar = (chave: string, mudancas: Partial<ItemDeAnexo>) =>
    setItens((atuais) => atuais.map((item) => (item.chave === chave ? { ...item, ...mudancas } : item)))
  const tirar = (chave: string) => setItens((atuais) => atuais.filter((item) => item.chave !== chave))

  /** Devolve se o arquivo subiu. */
  async function enviar(lancamentoId: number, chave: string, arquivo: File): Promise<boolean> {
    try {
      const anexo = await anexarArquivo(lancamentoId, arquivo)
      alterar(chave, { anexoId: anexo.id, url: anexo.url, estado: undefined, mensagem: undefined, arquivo: undefined })

      return true
    } catch (erro) {
      alterar(chave, { estado: 'erro', mensagem: motivoDaFalhaNoEnvio(erro) })

      return false
    }
  }

  // Vários arquivos de uma vez recarregam a lista uma vez só, depois que todos terminam.
  async function enviarTodos(lancamentoId: number, novos: ItemDeAnexo[]) {
    const enviados = await Promise.all(novos.map((item) => enviar(lancamentoId, item.chave, item.arquivo!)))
    if (enviados.some(Boolean)) await invalidarLancamentos(queryClient)
  }

  function adicionar(arquivos: FileList) {
    const novos = Array.from(arquivos).map((arquivo): ItemDeAnexo => {
      sequencia.current += 1

      return {
        chave: `novo-${sequencia.current}`,
        nome: arquivo.name,
        arquivo,
        estado: lancamento ? 'enviando' : undefined,
      }
    })
    setItens((atuais) => [...atuais, ...novos])

    if (lancamento) void enviarTodos(lancamento.id, novos)
  }

  async function remover(chave: string) {
    const item = itens.find((candidato) => candidato.chave === chave)
    if (!item) return
    // Ainda não está no backend (fila de um lançamento novo, ou envio que falhou): só sai da lista.
    if (!lancamento || item.anexoId === undefined) {
      tirar(chave)
      return
    }

    alterar(chave, { estado: 'enviando', mensagem: undefined })
    try {
      await removerAnexo(lancamento.id, item.anexoId)
      tirar(chave)
      await invalidarLancamentos(queryClient)
    } catch (erro) {
      alterar(chave, { estado: 'erro', mensagem: mensagemDeErro(erro, 'Não foi possível remover o arquivo.') })
    }
  }

  return {
    itens,
    adicionar,
    remover,
    ocupado: itens.some((item) => item.estado === 'enviando'),
    /** Arquivos de um lançamento novo, para a página enviar depois de criá-lo. */
    naFila: lancamento ? [] : itens.flatMap((item) => (item.arquivo ? [item.arquivo] : [])),
  }
}
