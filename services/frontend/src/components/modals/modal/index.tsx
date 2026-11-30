import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { useFecharNaTrocaDeSessao } from '../fechar-na-troca-de-sessao.ts'
export interface ModalProps {
  isOpen: boolean
  onClose: () => void
  title: string
  children: ReactNode
}

export function Modal({ isOpen, onClose, title, children }: ModalProps) {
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

  return (
    <dialog ref={dialogRef} className="modal" onClose={onClose}>
      <div className="modal-box bg-base-200 border border-base-300">
        <button 
          onClick={onClose}
          className="btn btn-sm btn-circle btn-ghost absolute right-4 top-4"
        >
          ✕
        </button>
        <h3 className="font-display text-2xl font-bold mb-6 text-base-content">{title}</h3>
        {children}
      </div>
      <form method="dialog" className="modal-backdrop">
        <button onClick={onClose}>fechar</button>
      </form>
    </dialog>
  )
}