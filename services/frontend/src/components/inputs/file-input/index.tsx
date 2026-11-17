import type { ChangeEvent } from 'react'
import FieldMessage from '../field-message/index.tsx'

export type FileInputItem = {
  id: string
  name: string
  /** Com ele, o nome vira link para abrir o arquivo. */
  href?: string
  /** `uploading` mostra o envio em andamento; `error` destaca o item que falhou. */
  status?: 'uploading' | 'error'
  /** Detalhe do item, como o motivo do erro. */
  message?: string
}

export type FileInputProps = {
  label: string
  /** Arquivos já escolhidos ou anexados. */
  files?: FileInputItem[]
  onAdd: (files: FileList) => void
  onRemove?: (id: string) => void
  accept?: string
  multiple?: boolean
  hint?: string
  error?: string
  id?: string
  name?: string
  disabled?: boolean
}

/**
 * Seleção de arquivos com a lista do que já foi escolhido. Não envia nada: quem usa
 * decide o que fazer com os arquivos e diz, por item, se está enviando ou se falhou.
 */
function FileInput({
  label,
  files = [],
  onAdd,
  onRemove,
  accept,
  multiple = true,
  hint,
  error,
  id,
  name,
  disabled,
}: FileInputProps) {
  const inputId = id ?? name
  const message = error ?? hint

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files?.length) {
      onAdd(event.target.files)
      event.target.value = ''
    }
  }

  return (
    <fieldset className="fieldset">
      <label className="fieldset-label" htmlFor={inputId}>
        {label}
      </label>
      <input
        id={inputId}
        name={name}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={handleChange}
        className={`file-input w-full ${error ? 'file-input-error' : ''}`}
        aria-invalid={Boolean(error)}
      />
      {files.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1">
          {files.map((file) => (
            <li
              key={file.id}
              className={`flex items-center justify-between gap-2 rounded-field bg-base-300 px-3 py-1.5 text-sm ${
                file.status === 'error' ? 'border border-error/50' : ''
              }`}
            >
              <span className="flex min-w-0 flex-col">
                {file.href ? (
                  <a className="link link-hover truncate" href={file.href} target="_blank" rel="noreferrer">
                    {file.name}
                  </a>
                ) : (
                  <span className="truncate">{file.name}</span>
                )}
                {file.message && (
                  <span className={`text-xs ${file.status === 'error' ? 'text-error' : 'text-base-content/60'}`}>
                    {file.message}
                  </span>
                )}
              </span>
              {file.status === 'uploading' ? (
                <span className="loading loading-spinner loading-xs" aria-label={`Enviando ${file.name}`} />
              ) : (
                onRemove && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    onClick={() => onRemove(file.id)}
                    aria-label={`Remover ${file.name}`}
                  >
                    ✕
                  </button>
                )
              )}
            </li>
          ))}
        </ul>
      )}
      <FieldMessage message={message} error={Boolean(error)} />
    </fieldset>
  )
}

export default FileInput
