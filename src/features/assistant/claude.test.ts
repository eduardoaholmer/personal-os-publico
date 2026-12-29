import { describe, expect, it } from 'vitest'

import { connectorAddress, returnsToClaude, siteOf } from './claude'

describe('returnsToClaude', () => {
  it('aceita só a volta do Claude', () => {
    expect(returnsToClaude('https://claude.ai/api/mcp/auth_callback')).toBe(true)
    expect(returnsToClaude('https://claude.com/api/mcp/auth_callback')).toBe(true)
    expect(returnsToClaude('https://claude.ai/api/mcp/auth_callback?code=abc&state=x')).toBe(true)
  })

  it.each([
    'http://claude.ai/api/mcp/auth_callback',
    'https://claude.ai.golpe.test/api/mcp/auth_callback',
    'https://claude.ai@golpe.test/api/mcp/auth_callback',
    'https://ana:senha@claude.ai/api/mcp/auth_callback',
    'https://claude.ai:8443/api/mcp/auth_callback',
    'https://claude.ai/outra/pagina',
    'https://claude.ai/api/mcp/auth_callback/../../../share/x',
    'https://golpe.test/?u=https://claude.ai/api/mcp/auth_callback',
    'javascript:alert(1)',
    'nada',
    '',
    null,
  ])('recusa %s', (address) => {
    expect(returnsToClaude(address)).toBe(false)
  })
})

it('o endereço do conector sai do endereço do Supabase', () => {
  expect(connectorAddress('https://abc.supabase.co/')).toBe('https://abc.supabase.co/functions/v1/mcp')
})

it('siteOf mostra só o site', () => {
  expect(siteOf('https://golpe.test/volta?x=1')).toBe('golpe.test')
  expect(siteOf('nada')).toBe('nada')
})
