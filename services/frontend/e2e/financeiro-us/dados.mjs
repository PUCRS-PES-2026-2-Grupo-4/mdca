// Lançamentos cadastrados pela p3, com datas relativas a hoje. A verificação calcula os valores esperados daqui.
// Janelas: atrasada (−6), hoje (0), 7 dias (+4), 14 dias (+9, +14), 30 dias (+19), além de 30 dias (+45).
// As próximas ocorrências dos recorrentes caem depois de +30 dias (um mês tem pelo menos 28 dias).
import { dia, mes } from './lib.mjs'

const BB = 'CC Banco do Brasil Alfa'
const CX = 'CC Caixa Beta'

export const lancamentos = () => [
  { tipo: 'entrada', descricao: 'Doação Empresa X', valor: 5000, data: dia(0), projeto: 'Projeto Alfa', categoria: 'Doações', conta: BB, status: 'pago', parceiro: 'Empresa Doadora X', anexo: true },
  { tipo: 'saida', descricao: 'Material escolar', valor: 1200, data: dia(0), projeto: 'Projeto Alfa', categoria: 'Material', conta: BB, status: 'pago' },
  { tipo: 'planejado', descricao: 'Compra de livros', valor: 800, data: dia(14), projeto: 'Projeto Alfa', categoria: 'Material', conta: BB, status: 'pendente' },
  { tipo: 'saida', descricao: 'Aluguel sede Beta', valor: 2000, data: dia(4), projeto: 'Projeto Beta', categoria: 'Aluguel', conta: CX, status: 'pendente', recorrente: { frequencia: 'mensal' } },
  { tipo: 'entrada', descricao: 'Doação mensal Instituto Y', valor: 300, data: dia(9), projeto: 'Projeto Alfa', categoria: 'Doações', conta: BB, status: 'pendente', parceiro: 'Instituto Y', recorrente: { frequencia: 'mensal', fim: { modo: 'ocorrencias', valor: '3' } } },
  { tipo: 'saida', descricao: 'Lanche oficina', valor: 150, data: dia(0), projeto: 'Projeto Beta', categoria: 'Alimentação', conta: CX, status: 'pago' },
  { tipo: 'saida', descricao: 'Conta de luz', valor: 250, data: dia(0), projeto: 'Projeto Alfa', categoria: 'Contas fixas', conta: 'Caixa físico Alfa', status: 'pendente' },
  { tipo: 'saida', descricao: 'Internet atrasada', valor: 100, data: dia(-6), projeto: 'Projeto Alfa', categoria: 'Contas fixas', conta: BB, status: 'pendente' },
  { tipo: 'entrada', descricao: 'Edital cultura', valor: 10000, data: `${mes(-1)}-10`, projeto: 'Projeto Beta', categoria: 'Editais', conta: CX, status: 'pago' },
  { tipo: 'saida', descricao: 'Oficineiro mês passado', valor: 3000, data: `${mes(-1)}-20`, projeto: 'Projeto Beta', categoria: 'Pessoal', conta: CX, status: 'pago' },
  { tipo: 'saida', descricao: 'Assinatura software', valor: 99.9, data: dia(19), projeto: 'Projeto Alfa', categoria: 'Contas fixas', conta: BB, status: 'pendente', recorrente: { frequencia: 'mensal' } },
  { tipo: 'saida', descricao: 'Pagamento futuro', valor: 500, data: dia(45), projeto: 'Projeto Beta', categoria: 'Pessoal', conta: CX, status: 'pendente' },
]
