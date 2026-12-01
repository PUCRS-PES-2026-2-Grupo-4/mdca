import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { useFecharNaTrocaDeSessao } from '../fechar-na-troca-de-sessao.ts'
export interface ModalProps {
  isOpen: boolean
  onClose: () => void
  title: string
  children: ReactNode
  /**
   * Enquanto `true`, o modal não fecha por Esc, ✕ nem clique fora (ex.: salvando). Quem usa
   * também desabilita os próprios botões de fechar.
   */
  travado?: boolean
  /** `lg` para formulários longos, com campos lado a lado. */
  size?: ModalSize
}

export type ModalSize = 'md' | 'lg'

const sizeClasses: Record<ModalSize, string> = {
  md: '',
  lg: 'w-11/12 max-w-3xl',
}

export function Modal({ isOpen, onClose, title, children, travado = false, size = 'md' }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  // Outra aba entrou com outra sessão: fecha. É formulário se tem um <form> além do do fundo.
  useFecharNaTrocaDeSessao(onClose, {
    aberto: isOpen,
    formulario: () => dialogRef.current?.querySelector('form:not([method="dialog"])') != null,
  })

  useEffect(() => {
    if (isOpen) {
      dialogRef.current?.showModal()
    } else {
      dialogRef.current?.close()
    }
  }, [isOpen])

  // Esc dispara `cancel` antes de fechar o <dialog>: cancelar o evento o mantém aberto.
  const handleCancel = (event: { preventDefault: () => void }) => {
    if (travado) event.preventDefault()
  }

  const handleClose = () => {
    // O navegador pode fechar mesmo com o `cancel` cancelado (ex.: Esc repetido no Chrome):
    // travado e ainda aberto para a tela, o <dialog> volta a abrir.
    if (travado && isOpen) {
      dialogRef.current?.showModal()
      return
    }
    onClose()
  }

  // O fundo é um <form method="dialog">: sem o envio, o clique fora não fecha o <dialog>.
  const handleBackdrop = (event: { preventDefault: () => void }) => {
    if (travado) {
      event.preventDefault()
      return
    }
    onClose()
  }

  return (
    <dialog ref={dialogRef} className="modal" onCancel={handleCancel} onClose={handleClose}>
      <div className={`modal-box bg-base-200 border border-base-300 ${sizeClasses[size]}`}>
        <button
          onClick={onClose}
          disabled={travado}
          className="btn btn-sm btn-circle btn-ghost absolute right-4 top-4"
        >
          ✕
        </button>
        <h3 className="font-display text-2xl font-bold mb-6 text-base-content">{title}</h3>
        {children}
      </div>
      <form method="dialog" className="modal-backdrop">
        <button onClick={handleBackdrop}>fechar</button>
      </form>
    </dialog>
  )
}
