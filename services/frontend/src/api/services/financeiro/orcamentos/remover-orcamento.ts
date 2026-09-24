// src/api/services/financeiro/orcamentos/remover-orcamento.ts
//import { apiClient } from '../../../client' // Seu cliente HTTP configurado (Axios ou Fetch wrapper)

/*Exemplo de função para remover um orçamento via API.
  A função recebe o ID do orçamento a ser removido e faz uma requisição DELETE para o endpoint correspondente.
  O apiClient deve estar configurado com a baseURL e o token de autenticação, se necessário.
  Caso a requisição falhe, você pode tratar o erro conforme sua necessidade (ex: lançar uma exceção, retornar um status, etc.).
*/

export async function removerOrcamento(id: number): Promise<void> {
  // O apiClient já deve ter a baseURL e o token injetados internamente
  // await apiClient.delete(`/orcamentos/${id}`)
  void id
}