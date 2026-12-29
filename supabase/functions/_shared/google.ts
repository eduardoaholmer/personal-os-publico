/** Ver e criar eventos; ler a lista de agendas. Nada além disso. */
export const SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
]

const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN = 'https://oauth2.googleapis.com/token'
const REVOKE = 'https://oauth2.googleapis.com/revoke'
const API = 'https://www.googleapis.com/calendar/v3'

export class GoogleError extends Error {
  readonly status: number
  readonly reason: string
  constructor(status: number, reason: string, message: string) {
    super(message)
    this.name = 'GoogleError'
    this.status = status
    this.reason = reason
  }
}

export type RawCalendar = {
  id: string
  summary?: string
  summaryOverride?: string
  backgroundColor?: string
  primary?: boolean
  accessRole: 'owner' | 'writer' | 'reader' | 'freeBusyReader'
  deleted?: boolean
}

type When = { date?: string | null; dateTime?: string | null; timeZone?: string }

export type RawGoogleEvent = {
  id: string
  status?: 'confirmed' | 'tentative' | 'cancelled'
  summary?: string
  description?: string
  location?: string
  htmlLink?: string
  /** Última mudança no Google. */
  updated?: string
  start?: When
  end?: When
  /** RRULE e EXDATE; só na série, não nas ocorrências. */
  recurrence?: string[]
  /** Numa ocorrência mudada ou apagada sozinha: a série e o dia original. */
  recurringEventId?: string
  originalStartTime?: When
  extendedProperties?: { private?: Record<string, string> }
}

/** O que o app escreve num evento do Google. */
export type GoogleEventBody = {
  id?: string
  summary: string
  description: string
  location?: string
  status?: 'confirmed'
  start: When
  end: When
  /** RRULE e EXDATE da série; null = não se repete. */
  recurrence?: string[] | null
  extendedProperties: { private: Record<string, string> }
}

export type GoogleClient = {
  authUrl(input: { redirectUri: string; state: string }): string
  exchangeCode(input: {
    code: string
    redirectUri: string
  }): Promise<{ accessToken: string; refreshToken: string | null; scopes: string[] }>
  accessToken(refreshToken: string): Promise<string>
  revoke(token: string): Promise<void>
  calendars(accessToken: string): Promise<RawCalendar[]>
  events(
    accessToken: string,
    calendarId: string,
    range: { from: string; to: string },
  ): Promise<RawGoogleEvent[]>
  /** O que mudou na agenda desde `since`, com o que foi apagado e as ocorrências mudadas sozinhas. */
  changes(accessToken: string, calendarId: string, since: string): Promise<RawGoogleEvent[]>
  getEvent(accessToken: string, calendarId: string, eventId: string): Promise<RawGoogleEvent>
  insertEvent(accessToken: string, calendarId: string, body: GoogleEventBody): Promise<RawGoogleEvent>
  patchEvent(
    accessToken: string,
    calendarId: string,
    eventId: string,
    body: Partial<GoogleEventBody>,
  ): Promise<RawGoogleEvent>
  moveEvent(
    accessToken: string,
    fromCalendarId: string,
    eventId: string,
    toCalendarId: string,
  ): Promise<RawGoogleEvent>
  deleteEvent(accessToken: string, calendarId: string, eventId: string): Promise<void>
}

type ErrorBody = {
  error?: string | { message?: string; status?: string; errors?: Array<{ reason?: string }> }
  error_description?: string
}

async function failure(res: Response): Promise<GoogleError> {
  const body = (await res.json().catch(() => ({}))) as ErrorBody
  if (typeof body.error === 'string')
    return new GoogleError(res.status, body.error, body.error_description ?? body.error)
  const reason = body.error?.errors?.[0]?.reason ?? body.error?.status ?? 'desconhecido'
  return new GoogleError(res.status, reason, body.error?.message ?? `Google respondeu ${res.status}`)
}

const cal = (id: string) => `${API}/calendars/${encodeURIComponent(id)}`

export function createGoogleClient(
  fetchFn: typeof fetch,
  clientId: string,
  clientSecret: string,
): GoogleClient {
  async function form(url: string, fields: Record<string, string>): Promise<Response> {
    return fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(fields).toString(),
    })
  }

  async function api<T>(accessToken: string, method: string, url: string, body?: unknown): Promise<T> {
    const res = await fetchFn(url, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (!res.ok) throw await failure(res)
    return (res.status === 204 ? undefined : await res.json()) as T
  }

  async function listEvents(accessToken: string, calendarId: string, filters: Record<string, string>) {
    const all: RawGoogleEvent[] = []
    let pageToken: string | undefined
    do {
      const params = new URLSearchParams({ ...filters, maxResults: '2500' })
      if (pageToken) params.set('pageToken', pageToken)
      const page = await api<{ items?: RawGoogleEvent[]; nextPageToken?: string }>(
        accessToken,
        'GET',
        `${cal(calendarId)}/events?${params}`,
      )
      all.push(...(page.items ?? []))
      pageToken = page.nextPageToken
    } while (pageToken)
    return all
  }

  return {
    authUrl({ redirectUri, state }) {
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: SCOPES.join(' '),
        access_type: 'offline',
        prompt: 'consent',
        include_granted_scopes: 'true',
        state,
      })
      return `${AUTH}?${params}`
    },

    async exchangeCode({ code, redirectUri }) {
      const res = await form(TOKEN, {
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      })
      if (!res.ok) throw await failure(res)
      const body = (await res.json()) as { access_token: string; refresh_token?: string; scope?: string }
      return {
        accessToken: body.access_token,
        refreshToken: body.refresh_token ?? null,
        scopes: (body.scope ?? '').split(' ').filter(Boolean),
      }
    },

    async accessToken(refreshToken) {
      const res = await form(TOKEN, {
        refresh_token: refreshToken,
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'refresh_token',
      })
      if (!res.ok) throw await failure(res)
      return ((await res.json()) as { access_token: string }).access_token
    },

    async revoke(token) {
      const res = await form(REVOKE, { token })
      // 400 = já revogado ou vencido: para quem desconecta, dá no mesmo.
      if (!res.ok && res.status !== 400) throw await failure(res)
    },

    async calendars(accessToken) {
      const all: RawCalendar[] = []
      let pageToken: string | undefined
      do {
        const params = new URLSearchParams({ maxResults: '250' })
        if (pageToken) params.set('pageToken', pageToken)
        const page = await api<{ items?: RawCalendar[]; nextPageToken?: string }>(
          accessToken,
          'GET',
          `${API}/users/me/calendarList?${params}`,
        )
        all.push(...(page.items ?? []).filter((c) => !c.deleted))
        pageToken = page.nextPageToken
      } while (pageToken)
      return all
    },

    events: (accessToken, calendarId, { from, to }) =>
      listEvents(accessToken, calendarId, {
        timeMin: from,
        timeMax: to,
        singleEvents: 'true',
        orderBy: 'startTime',
      }),

    changes: (accessToken, calendarId, since) =>
      listEvents(accessToken, calendarId, { updatedMin: since, showDeleted: 'true' }),

    getEvent: (accessToken, calendarId, eventId) =>
      api<RawGoogleEvent>(accessToken, 'GET', `${cal(calendarId)}/events/${encodeURIComponent(eventId)}`),

    insertEvent: (accessToken, calendarId, body) =>
      api<RawGoogleEvent>(accessToken, 'POST', `${cal(calendarId)}/events`, body),

    patchEvent: (accessToken, calendarId, eventId, body) =>
      api<RawGoogleEvent>(
        accessToken,
        'PATCH',
        `${cal(calendarId)}/events/${encodeURIComponent(eventId)}`,
        body,
      ),

    moveEvent: (accessToken, fromCalendarId, eventId, toCalendarId) =>
      api<RawGoogleEvent>(
        accessToken,
        'POST',
        `${cal(fromCalendarId)}/events/${encodeURIComponent(eventId)}/move?destination=${encodeURIComponent(toCalendarId)}`,
      ),

    deleteEvent: (accessToken, calendarId, eventId) =>
      api<undefined>(accessToken, 'DELETE', `${cal(calendarId)}/events/${encodeURIComponent(eventId)}`),
  }
}
