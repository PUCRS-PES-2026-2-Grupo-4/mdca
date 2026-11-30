// @vitest-environment jsdom
import { act, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ModalNovoParceiro } from '../../pages/financeiro/parceiros/modal-novo-parceiro.tsx'
import '../../test/dom.tsx'
import { fecharModaisAbertos, useFecharNaTrocaDeSessao } from './fechar-na-troca-de-sessao.ts'
import { Modal } from './modal/index.tsx'

function fecharTodos(): boolean {
  let fechouFormulario = false
  act(() => {
    fechouFormulario = fecharModaisAbertos()
  })

  return fechouFormulario
}

describe('fecharModaisAbertos', () => {
  it('sem nada aberto, não fecha nada', () => {
    expect(fecharTodos()).toBe(false)
  })

  it('Modal com formulário: fecha e conta como formulário', () => {
    const fechar = vi.fn()
    render(
      <Modal isOpen onClose={fechar} title="Novo">
        <form />
      </Modal>,
    )

    expect(fecharTodos()).toBe(true)
    expect(fechar).toHaveBeenCalledTimes(1)
  })

  it('Modal sem formulário (o <form> do fundo não conta): fecha sem contar', () => {
    const fechar = vi.fn()
    render(
      <Modal isOpen onClose={fechar} title="Detalhe">
        <p>Detalhe</p>
      </Modal>,
    )

    expect(fecharTodos()).toBe(false)
    expect(fechar).toHaveBeenCalledTimes(1)
  })

  it('Modal fechado ou que saiu da tela não é chamado', () => {
    const fechado = vi.fn()
    const desmontado = vi.fn()
    render(
      <Modal isOpen={false} onClose={fechado} title="Fechado">
        <form />
      </Modal>,
    )
    const { unmount } = render(
      <Modal isOpen onClose={desmontado} title="Desmontado">
        <form />
      </Modal>,
    )
    unmount()

    expect(fecharTodos()).toBe(false)
    expect(fechado).not.toHaveBeenCalled()
    expect(desmontado).not.toHaveBeenCalled()
  })

  it('usa o onClose mais recente', () => {
    const primeiro = vi.fn()
    const segundo = vi.fn()
    const { rerender } = render(
      <Modal isOpen onClose={primeiro} title="Novo">
        <form />
      </Modal>,
    )
    rerender(
      <Modal isOpen onClose={segundo} title="Novo">
        <form />
      </Modal>,
    )

    fecharTodos()

    expect(primeiro).not.toHaveBeenCalled()
    expect(segundo).toHaveBeenCalledTimes(1)
  })

  it('modal feito à mão (Novo Parceiro) fecha e conta como formulário', () => {
    const fechar = vi.fn()
    render(<ModalNovoParceiro salvando={false} onFechar={fechar} onSalvar={vi.fn()} />)

    expect(fecharTodos()).toBe(true)
    expect(fechar).toHaveBeenCalledTimes(1)
  })

  it('o hook aceita dizer que não é formulário', () => {
    const fechar = vi.fn()
    function Aviso() {
      useFecharNaTrocaDeSessao(fechar, { formulario: false })
      return null
    }
    render(<Aviso />)

    expect(fecharTodos()).toBe(false)
    expect(fechar).toHaveBeenCalledTimes(1)
  })
})
