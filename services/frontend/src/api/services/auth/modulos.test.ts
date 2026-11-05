import { describe, expect, it } from 'vitest'
import { paraUsuario } from './adaptar-usuario.ts'
import type { UserDto } from './contrato.ts'
import { moduloDoCaminho, modulosPermitidos } from './modulos.ts'

describe('modulosPermitidos', () => {
  it('cada papel libera o seu módulo e o administrador libera os dois', () => {
    expect(modulosPermitidos(['financeiro'])).toEqual(['financeiro'])
    expect(modulosPermitidos(['gestao'])).toEqual(['gestao'])
    expect(modulosPermitidos(['admin'])).toEqual(['financeiro', 'gestao'])
    expect(modulosPermitidos(['gestao', 'financeiro'])).toEqual(['financeiro', 'gestao'])
    expect(modulosPermitidos([])).toEqual([])
  })
})

describe('moduloDoCaminho', () => {
  it('reconhece só URLs dos módulos', () => {
    expect(moduloDoCaminho('/financeiro/lancamentos?mes=2026-08')).toBe('financeiro')
    expect(moduloDoCaminho('/gestao')).toBe('gestao')
    expect(moduloDoCaminho('/componentes')).toBeNull()
    expect(moduloDoCaminho('https://exemplo.com/financeiro')).toBeNull()
    expect(moduloDoCaminho('//exemplo.com/financeiro')).toBeNull()
  })
})

describe('paraUsuario', () => {
  it('ignora papel que o frontend não conhece', () => {
    const dto = {
      id: 9,
      username: 'x',
      email: 'x@mdca.org',
      roles: ['finance', 'auditor'],
      status: 'banned',
      created_at: '',
      updated_at: '',
    } as unknown as UserDto

    expect(paraUsuario(dto)).toMatchObject({ papeis: ['financeiro'], status: 'banido' })
  })
})
