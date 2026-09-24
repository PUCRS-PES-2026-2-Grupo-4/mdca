import { useState } from 'react'
import type { ReactNode } from 'react'
import Button from '../../buttons/button/index.tsx'
import TextField from '../../inputs/text-field/index.tsx'
import { Modal } from '../modal/index.tsx'

export type ConfirmDialogTone = 'primary' | 'secondary' | 'neutral' | 'default'

export type ConfirmDialogProps = {
  isOpen: boolean
  title: string
  message?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  /** Cor do botão de confirmação. Ações destrutivas usam `danger`. */
  tone?: ConfirmDialogTone | 'danger'
  /** Pede um motivo antes de liberar a confirmação. */
  requireReason?: boolean
  reasonLabel?: string
  reasonPlaceholder?: string
  loading?: boolean
  onConfirm: (reason: string) => void
  onCancel: () => void
}

/**
 * Confirmação sobre o `Modal`. Não sabe o que está sendo confirmado: o texto e
 * o destino do motivo ficam com quem usa.
 */
function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Voltar',
  tone = 'primary',
  requireReason = false,
  reasonLabel = 'Motivo',
  reasonPlaceholder,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [reason, setReason] = useState('')
  const [abertoAntes, setAbertoAntes] = useState(isOpen)

  // Zera o motivo a cada abertura, ajustando o estado durante a renderização
  // (padrão recomendado pelo React no lugar de um efeito).
  if (isOpen !== abertoAntes) {
    setAbertoAntes(isOpen)
    if (isOpen) setReason('')
  }

  const bloqueado = requireReason && reason.trim().length === 0

  return (
    <Modal isOpen={isOpen} onClose={onCancel} title={title}>
      <div className="flex flex-col gap-4">
        {message && <div className="text-sm text-base-content/70">{message}</div>}

        {requireReason && (
          <TextField
            label={reasonLabel}
            name="motivo"
            value={reason}
            placeholder={reasonPlaceholder}
            onChange={(event) => setReason(event.target.value)}
          />
        )}

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onCancel}>
            {cancelLabel}
          </Button>
          {tone === 'danger' ? (
            <button
              type="button"
              className="btn btn-error"
              disabled={bloqueado || loading}
              onClick={() => onConfirm(reason.trim())}
            >
              {loading && <span className="loading loading-spinner loading-sm" />}
              {confirmLabel}
            </button>
          ) : (
            <Button
              color={tone === 'default' ? 'default' : tone}
              loading={loading}
              disabled={bloqueado}
              onClick={() => onConfirm(reason.trim())}
            >
              {confirmLabel}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  )
}

export default ConfirmDialog
