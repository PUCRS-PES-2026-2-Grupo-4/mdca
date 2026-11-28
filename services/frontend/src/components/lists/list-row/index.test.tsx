// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import '../../../test/dom.tsx'
import ListRow from './index.tsx'

function linha(onClick?: () => void, onAcao = vi.fn()) {
  render(
    <ul>
      <ListRow title="Folha de pagamento" onClick={onClick} actions={<button onClick={onAcao}>Editar</button>} />
    </ul>,
  )

  return onAcao
}

describe('ListRow', () => {
  it('sem onClick, o título é texto e não um botão', () => {
    linha()

    expect(screen.queryByRole('button', { name: 'Folha de pagamento' })).toBeNull()
    expect(screen.getByText('Folha de pagamento')).toBeTruthy()
  })

  it('com onClick, abre pelo clique e pelo teclado (Tab até a linha, Enter)', async () => {
    const usuario = userEvent.setup()
    const onClick = vi.fn()
    linha(onClick)

    await usuario.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Folha de pagamento' }))
    await usuario.keyboard('{Enter}')
    expect(onClick).toHaveBeenCalledTimes(1)

    await usuario.click(screen.getByRole('button', { name: 'Folha de pagamento' }))
    expect(onClick).toHaveBeenCalledTimes(2)
  })

  it('anuncia o diálogo só quando a linha abre um', () => {
    const { rerender } = render(
      <ul>
        <ListRow title="Folha de pagamento" onClick={vi.fn()} />
      </ul>,
    )
    expect(screen.getByRole('button', { name: 'Folha de pagamento' }).getAttribute('aria-haspopup')).toBeNull()

    rerender(
      <ul>
        <ListRow title="Folha de pagamento" onClick={vi.fn()} opensDialog />
      </ul>,
    )
    expect(screen.getByRole('button', { name: 'Folha de pagamento' }).getAttribute('aria-haspopup')).toBe('dialog')
  })

  it('o clique numa ação não abre a linha', async () => {
    const usuario = userEvent.setup()
    const onClick = vi.fn()
    const onAcao = linha(onClick)

    await usuario.click(screen.getByRole('button', { name: 'Editar' }))

    expect(onAcao).toHaveBeenCalledTimes(1)
    expect(onClick).not.toHaveBeenCalled()
  })
})
