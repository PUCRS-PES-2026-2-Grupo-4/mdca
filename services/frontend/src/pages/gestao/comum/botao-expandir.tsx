import IconButton from '../../../components/buttons/icon-button/index.tsx'
import { ChevronIcon } from '../../../components/icons/chevron-icon/index.tsx'

/** Coluna de abrir/fechar a linha com todos os dados do registro (Educandos, Equipe, Financiadores). */
export function BotaoExpandir({ aberto, nome, onClick }: { aberto: boolean; nome: string; onClick: () => void }) {
  return (
    <IconButton
      icon={<ChevronIcon className={`h-4 w-4 transition-transform ${aberto ? 'rotate-90' : ''}`} />}
      label={`${aberto ? 'Ocultar' : 'Mostrar'} todos os dados de ${nome}`}
      size="sm"
      aria-expanded={aberto}
      onClick={onClick}
    />
  )
}
