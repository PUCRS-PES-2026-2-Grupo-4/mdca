// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import '../../../test/dom.tsx'
import FileGallery from './index.tsx'

describe('FileGallery', () => {
  it('mostra imagem com miniatura e os demais arquivos com link de download', () => {
    render(
      <FileGallery
        files={[
          { id: '1', name: 'comprovante.png', href: 'https://arquivos/comprovante.png' },
          { id: '2', name: 'nota.pdf', href: 'https://arquivos/nota.pdf' },
          { id: '3', name: 'antigo.pdf' },
        ]}
      />,
    )

    expect(screen.getByRole('img', { name: 'comprovante.png' }).getAttribute('src')).toBe(
      'https://arquivos/comprovante.png',
    )
    expect(screen.getByRole('link', { name: 'Baixar nota.pdf' }).getAttribute('href')).toBe('https://arquivos/nota.pdf')
    expect(screen.queryByRole('link', { name: 'Baixar antigo.pdf' })).toBeNull()
    expect(screen.getByText('Arquivo indisponível')).toBeTruthy()
  })

  it('imagem que não carrega vira item com link', () => {
    render(<FileGallery files={[{ id: '1', name: 'foto.jpg', href: 'https://arquivos/expirado' }]} />)

    fireEvent.error(screen.getByRole('img', { name: 'foto.jpg' }))

    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.getByRole('link', { name: 'Baixar foto.jpg' })).toBeTruthy()
  })

  it('sem arquivos, mostra a mensagem de vazio', () => {
    render(<FileGallery files={[]} emptyMessage="Nada anexado." />)

    expect(screen.getByText('Nada anexado.')).toBeTruthy()
  })
})
