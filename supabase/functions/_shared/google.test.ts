// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { fakeFetch } from './fake-fetch.ts'
import { createGoogleClient, GoogleError, SCOPES } from './google.ts'

const API = 'https://www.googleapis.com/calendar/v3'
const TOKEN = 'https://oauth2.googleapis.com/token'

describe('cliente do Google', () => {
  it('monta o endereço de consentimento com acesso offline', () => {
    const google = createGoogleClient(fakeFetch([]).fetch, 'id-cliente', 'segredo')
    const url = new URL(
      google.authUrl({
        redirectUri: 'http://127.0.0.1:54421/functions/v1/google-oauth/callback',
        state: 'st',
      }),
    )
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth')
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: 'id-cliente',
      redirect_uri: 'http://127.0.0.1:54421/functions/v1/google-oauth/callback',
      response_type: 'code',
      scope: SCOPES.join(' '),
      access_type: 'offline',
      prompt: 'consent',
      state: 'st',
    })
  })

  it('troca o código pelos tokens e lê os escopos', async () => {
    const { fetch, requests } = fakeFetch([
      {
        method: 'POST',
        url: TOKEN,
        reply: { body: { access_token: 'acesso', refresh_token: 'renova', scope: SCOPES.join(' ') } },
      },
    ])
    const google = createGoogleClient(fetch, 'id-cliente', 'segredo')
    expect(await google.exchangeCode({ code: 'c0d', redirectUri: 'http://cb' })).toEqual({
      accessToken: 'acesso',
      refreshToken: 'renova',
      scopes: SCOPES,
    })
    expect(Object.fromEntries(new URLSearchParams(requests[0]?.body))).toEqual({
      code: 'c0d',
      client_id: 'id-cliente',
      client_secret: 'segredo',
      redirect_uri: 'http://cb',
      grant_type: 'authorization_code',
    })
  })

  it('token de renovação recusado vira GoogleError invalid_grant', async () => {
    const { fetch } = fakeFetch([
      {
        method: 'POST',
        url: TOKEN,
        reply: {
          status: 400,
          body: { error: 'invalid_grant', error_description: 'Token has been expired or revoked.' },
        },
      },
    ])
    const google = createGoogleClient(fetch, 'id', 'segredo')
    const error = await google.accessToken('renova').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(GoogleError)
    expect(error).toMatchObject({ status: 400, reason: 'invalid_grant' })
  })

  it('lê todas as páginas da lista de agendas', async () => {
    const { fetch, requests } = fakeFetch([
      {
        method: 'GET',
        url: `${API}/users/me/calendarList`,
        reply: (req) =>
          req.url.includes('pageToken=p2')
            ? { body: { items: [{ id: 'b', summary: 'B', accessRole: 'reader' }] } }
            : {
                body: {
                  items: [{ id: 'a', summary: 'A', accessRole: 'owner', primary: true }],
                  nextPageToken: 'p2',
                },
              },
      },
    ])
    const google = createGoogleClient(fetch, 'id', 'segredo')
    expect((await google.calendars('acesso')).map((c) => c.id)).toEqual(['a', 'b'])
    expect(requests[0]?.headers.authorization).toBe('Bearer acesso')
  })

  it('lista eventos expandidos no intervalo, com o id da agenda codificado', async () => {
    const { fetch, requests } = fakeFetch([
      {
        method: 'GET',
        url: `${API}/calendars/`,
        reply: { body: { items: [{ id: 'ev1', status: 'confirmed' }] } },
      },
    ])
    const google = createGoogleClient(fetch, 'id', 'segredo')
    const items = await google.events('acesso', 'familia#x@group.calendar.google.com', {
      from: '2026-12-21T03:00:00.000Z',
      to: '2026-12-28T03:00:00.000Z',
    })
    expect(items).toEqual([{ id: 'ev1', status: 'confirmed' }])
    const url = new URL(requests[0]?.url ?? '')
    expect(url.pathname).toBe('/calendar/v3/calendars/familia%23x%40group.calendar.google.com/events')
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      timeMin: '2026-12-21T03:00:00.000Z',
      timeMax: '2026-12-28T03:00:00.000Z',
      singleEvents: 'true',
    })
  })

  it('erro da API vira GoogleError com o status e o motivo', async () => {
    const { fetch } = fakeFetch([
      {
        method: 'DELETE',
        url: `${API}/calendars/`,
        reply: {
          status: 410,
          body: {
            error: { code: 410, message: 'Resource has been deleted', errors: [{ reason: 'deleted' }] },
          },
        },
      },
      {
        method: 'POST',
        url: `${API}/calendars/`,
        reply: {
          status: 409,
          body: {
            error: {
              code: 409,
              message: 'The requested identifier already exists.',
              errors: [{ reason: 'duplicate' }],
            },
          },
        },
      },
    ])
    const google = createGoogleClient(fetch, 'id', 'segredo')
    await expect(google.deleteEvent('acesso', 'primary', 'pos1')).rejects.toMatchObject({
      status: 410,
      reason: 'deleted',
    })
    await expect(
      google.insertEvent('acesso', 'primary', {
        id: 'pos1',
        summary: 'x',
        description: '',
        start: { date: '2026-12-21' },
        end: { date: '2026-12-22' },
        extendedProperties: { private: {} },
      }),
    ).rejects.toMatchObject({ status: 409, reason: 'duplicate' })
  })
})
