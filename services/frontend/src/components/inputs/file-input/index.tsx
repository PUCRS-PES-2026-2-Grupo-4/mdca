import type { ChangeEvent } from 'react'
import FieldMessage from '../field-message/index.tsx'

export type FileInputProps = {
  label: string
  /** Nomes dos arquivos já anexados. */
  files?: string[]
  onAdd: (files: FileList) => void
  onRemove?: (file: string) => void
  accept?: string
  multiple?: boolean
  hint?: string
  error?: string
  id?: string
  name?: string
  disabled?: boolean
}

/**
 * Seleção de arquivos com a lista do que já foi anexado. Guarda apenas nomes:
 * quem usa decide o que fazer com o conteúdo.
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
              key={file}
              className="flex items-center justify-between gap-2 rounded-field bg-base-300 px-3 py-1.5 text-sm"
            >
              <span className="truncate">{file}</span>
              {onRemove && (
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => onRemove(file)}
                  aria-label={`Remover ${file}`}
                >
                  ✕
                </button>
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
