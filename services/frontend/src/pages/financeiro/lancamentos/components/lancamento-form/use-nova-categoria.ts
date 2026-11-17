import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { mensagemDeErro } from '../../../../../api/client/index.ts'
import { criarCategoria } from '../../../../../api/services/financeiro/referencias/criar-categoria.ts'
import { categoriasQueryOptions } from '../../../../../api/services/financeiro/referencias/listar-categorias.ts'
import type { Categoria, TipoDeCategoria } from '../../../../../api/services/financeiro/referencias/types.ts'

/**
 * Cadastro de categoria direto do select do formulário. Como os anexos, salva na hora,
 * sem esperar o "Salvar" do lançamento: a categoria nova entra no cache das referências
 * (o select passa a oferecê-la) e `onCriada` a escolhe no formulário.
 */
export function useNovaCategoria(onCriada: (categoria: Categoria) => void) {
  const queryClient = useQueryClient()
  const [aberto, setAberto] = useState(false)
  const [nome, setNome] = useState('')
  const [erro, setErro] = useState<string>()

  const criar = useMutation({
    mutationFn: criarCategoria,
    onSuccess: (categoria) => {
      queryClient.setQueryData(categoriasQueryOptions().queryKey, (atuais) => [...(atuais ?? []), categoria])
      onCriada(categoria)
      fechar()
    },
    onError: (falha) => setErro(mensagemDeErro(falha, 'Não foi possível cadastrar a categoria.')),
  })

  function abrir() {
    setAberto(true)
  }

  function fechar() {
    setAberto(false)
    setNome('')
    setErro(undefined)
  }

  function alterarNome(valor: string) {
    setNome(valor)
    setErro(undefined)
  }

  function salvar(tipo: TipoDeCategoria) {
    if (!nome.trim()) {
      setErro('Informe o nome da categoria.')
      return
    }

    criar.mutate({ nome, tipo })
  }

  return { aberto, nome, erro, salvando: criar.isPending, abrir, fechar, alterarNome, salvar }
}
