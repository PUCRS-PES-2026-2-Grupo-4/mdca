// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import '../../../test/dom.tsx'
import FileGallery from './index.tsx'

/** A miniatura tem `alt=""`: o nome acessível vem do link que a envolve. */
function miniatura(nome: string) {
  return screen.getByRole('link', { name: nome }).querySelector('img')
}

describe('FileGallery', () => {
  it('mostra imagem com miniatura e os demais arquivos com link para abrir', () => {
    render(
      <FileGallery
        files={[
          { id: '1', name: 'comprovante.png', href: 'https://arquivos/comprovante.png' },
          { id: '2', name: 'nota.pdf', href: 'https://arquivos/nota.pdf' },
          { id: '3', name: 'antigo.pdf' },
        ]}
      />,
    )

    expect(miniatura('comprovante.png')?.getAttribute('src')).toBe('https://arquivos/comprovante.png')
    expect(screen.getByRole('link', { name: 'Abrir nota.pdf' }).getAttribute('href')).toBe('https://arquivos/nota.pdf')
    expect(screen.queryByRole('link', { name: 'Abrir antigo.pdf' })).toBeNull()
    expect(screen.getByText('Arquivo indisponível')).toBeTruthy()
  })

  it('os links abrem em outra aba sem repassar a página de origem', () => {
    render(
      <FileGallery
        files={[
          { id: '1', name: 'comprovante.png', href: 'https://arquivos/comprovante.png' },
          { id: '2', name: 'nota.pdf', href: 'https://arquivos/nota.pdf' },
        ]}
      />,
    )

    for (const link of screen.getAllByRole('link')) {
      expect(link.getAttribute('target')).toBe('_blank')
      expect(link.getAttribute('rel')).toBe('noreferrer')
    }
  })

  it('imagem que não carrega vira item com link, e volta a tentar quando o link muda', () => {
    const { rerender } = render(<FileGallery files={[{ id: '1', name: 'foto.jpg', href: 'https://arquivos/expirado' }]} />)

    fireEvent.error(miniatura('foto.jpg')!)

    expect(screen.queryByRole('link', { name: 'foto.jpg' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Abrir foto.jpg' })).toBeTruthy()

    rerender(<FileGallery files={[{ id: '1', name: 'foto.jpg', href: 'https://arquivos/renovado' }]} />)

    expect(miniatura('foto.jpg')?.getAttribute('src')).toBe('https://arquivos/renovado')
  })

  it('sem arquivos, mostra a mensagem de vazio', () => {
    render(<FileGallery files={[]} emptyMessage="Nada anexado." />)

    expect(screen.getByText('Nada anexado.')).toBeTruthy()
  })
})
