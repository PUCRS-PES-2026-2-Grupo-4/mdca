// temporary page for pages that are under construction
import { useNavigate, useLocation } from '@tanstack/react-router'
import Card from '../cards/card'
import Button from '../buttons/button'
import { HardHatIcon } from '../icons/hardhat-icon'

export default function InConstruction() {
  const navigate = useNavigate()
  const location = useLocation()
  const handleVoltar = () => {
    // Divide o caminho atual em segmentos, ignorando barras vazias
    // Ex: '/gestao/auditoria' torna-se ['gestao', 'auditoria']
    const segmentos = location.pathname.split('/').filter(Boolean)

    if (segmentos.length > 0) {
      // Remove a secção atual (ex: 'auditoria')
      segmentos.pop()
      // Adiciona o destino pretendido
      segmentos.push('visao-geral')
      
      // Reconstrói o URL e navega
      navigate({ to: '/' + segmentos.join('/') })
    } else {
      // Fallback de segurança para a raiz
      navigate({to: '/'})
    }
  }
  return (
    <div className="flex flex-col gap-8 p-6 md:p-8 max-w-7xl mx-auto min-h-[80vh] justify-center items-center">
      <Card>
        <div className="flex flex-col items-center gap-8 py-10 px-6 md:px-10">
          
          <div className="p-4 rounded-full bg-base-200">
            <HardHatIcon className="w-24 h-24 text-secondary" />
          </div>

          <div className="flex flex-col gap-3 text-center">
            <h1 className="text-4xl font-bold tracking-tight text-base-content">
              EM CONSTRUÇÃO
            </h1>
          </div>

          <div className="flex flex-col gap-2 text-center max-w-md">
            <p className="font-medium text-base-content">
              ESTA PÁGINA AINDA NÃO ESTÁ DISPONÍVEL.
            </p>
            <p className="text-base-content/70">
              Estamos trabalhando duro para construir novas funcionalidades para você! Volte em breve.
            </p>
          </div>
          <Button color="neutral" size="lg" onClick={handleVoltar}>
            VOLTAR
          </Button>
        </div>
      </Card>
    </div>
  )
}