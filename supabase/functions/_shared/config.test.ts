// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { readConfig, readMcpConfig } from './config.ts'

const base: Record<string, string> = {
  SUPABASE_URL: 'http://kong:8000/',
  SUPABASE_SERVICE_ROLE_KEY: 'eyJ.servico',
  GOOGLE_CLIENT_ID: 'id-do-cliente',
  GOOGLE_CLIENT_SECRET: 'segredo-do-cliente',
  APP_URLS: 'http://localhost:5190, https://app.exemplo.test/',
}

describe('configuração das funções', () => {
  it('lê o ambiente e monta o endereço das funções', () => {
    expect(readConfig((name) => base[name])).toEqual({
      supabaseUrl: 'http://kong:8000',
      serviceKey: 'eyJ.servico',
      googleClientId: 'id-do-cliente',
      googleClientSecret: 'segredo-do-cliente',
      appUrls: ['http://localhost:5190', 'https://app.exemplo.test'],
      functionsUrl: 'http://kong:8000/functions/v1',
    })
  })

  it('prefere a chave secreta nova e o FUNCTIONS_URL dado', () => {
    const env: Record<string, string> = {
      ...base,
      SB_SECRET_KEY: 'sb_secret_x',
      FUNCTIONS_URL: 'http://127.0.0.1:54421/functions/v1/',
    }
    const config = readConfig((name) => env[name])
    expect(config.serviceKey).toBe('sb_secret_x')
    expect(config.functionsUrl).toBe('http://127.0.0.1:54421/functions/v1')
  })

  it('diz qual variável falta', () => {
    const env: Record<string, string> = { ...base, GOOGLE_CLIENT_SECRET: '' }
    expect(() => readConfig((name) => env[name])).toThrow('Falta a variável GOOGLE_CLIENT_SECRET')
  })
})

describe('configuração do conector do Claude', () => {
  it('não carrega a chave do servidor nem precisa do Google', () => {
    const env: Record<string, string> = {
      SUPABASE_URL: 'https://abc.supabase.co/',
      SUPABASE_ANON_KEY: 'eyJ.publica',
      SUPABASE_SERVICE_ROLE_KEY: 'eyJ.servico',
      APP_URLS: 'https://app.exemplo.test',
    }
    expect(readMcpConfig((name) => env[name])).toEqual({
      supabaseUrl: 'https://abc.supabase.co',
      publicKey: 'eyJ.publica',
      functionsUrl: 'https://abc.supabase.co/functions/v1',
      appUrls: ['https://app.exemplo.test'],
    })
    env.SB_PUBLISHABLE_KEY = 'sb_publishable_x'
    expect(readMcpConfig((name) => env[name]).publicKey).toBe('sb_publishable_x')
  })
})
