import { useState } from 'react'
import { Download } from '../../icons/download-icon/index.tsx'

export type FileGalleryItem = {
  id: string
  name: string
  /** Endereço do arquivo. Sem ele, o item aparece como indisponível. */
  href?: string
}

export type FileGalleryProps = {
  files: FileGalleryItem[]
  emptyMessage?: string
  unavailableLabel?: string
  className?: string
}

const IMAGEM = /\.(png|jpe?g|gif|webp|svg)$/i

/**
 * Galeria de arquivos: imagens com miniatura, os demais como item com nome e link.
 * Uma imagem que não carrega (link expirado, arquivo inválido) cai para o item comum.
 */
function FileGallery({
  files,
  emptyMessage = 'Nenhum arquivo.',
  unavailableLabel = 'Arquivo indisponível',
  className = '',
}: FileGalleryProps) {
  // Guarda o endereço que falhou, não o arquivo: um link renovado ganha nova tentativa.
  const [semMiniatura, setSemMiniatura] = useState<string[]>([])

  if (files.length === 0) {
    return <p className={`text-sm text-base-content/60 ${className}`}>{emptyMessage}</p>
  }

  return (
    <ul className={`grid grid-cols-2 gap-3 sm:grid-cols-3 ${className}`}>
      {files.map((file) =>
        file.href && IMAGEM.test(file.name) && !semMiniatura.includes(file.href) ? (
          <li key={file.id}>
            <a
              href={file.href}
              target="_blank"
              rel="noreferrer"
              className="flex flex-col gap-1 rounded-box border border-base-300 bg-base-100 p-2 text-sm hover:border-base-content/30"
            >
              <img
                src={file.href}
                // O nome já está no texto do link, logo abaixo.
                alt=""
                loading="lazy"
                className="aspect-square w-full rounded-field bg-base-300 object-cover"
                onError={() => setSemMiniatura((atuais) => [...atuais, file.href!])}
              />
              <span className="truncate">{file.name}</span>
            </a>
          </li>
        ) : (
          <li
            key={file.id}
            className="flex flex-col justify-between gap-2 rounded-box border border-base-300 bg-base-100 p-3 text-sm"
          >
            <span className="break-all font-medium">{file.name}</span>
            {file.href ? (
              <a
                href={file.href}
                target="_blank"
                rel="noreferrer"
                className="link link-hover inline-flex items-center gap-1"
                aria-label={`Abrir ${file.name}`}
              >
                <Download className="size-4" />
                Abrir
              </a>
            ) : (
              <span className="text-xs text-base-content/60">{unavailableLabel}</span>
            )}
          </li>
        ),
      )}
    </ul>
  )
}

export default FileGallery
