export function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })
}

export function installFakeFetch(handler: (url: URL, init?: RequestInit) => Response | Promise<Response> | undefined) {
  const realFetch = globalThis.fetch
  const calls: Array<{ url: URL; init?: RequestInit }> = []

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') {
      return realFetch(input, init)
    }
    calls.push({ url, init })
    const res = await handler(url, init)
    if (!res) throw new Error(`Unmocked fetch: ${url.href}`)
    return res
  }) as typeof fetch

  return {
    calls,
    restore() {
      globalThis.fetch = realFetch
    },
  }
}

export interface FakeSoundCloudState {
  homeOk: boolean
  clientId: string
  acceptedClientId: string
}

export function createFakeSoundCloud(
  state: FakeSoundCloudState,
  apiHandler: (url: URL) => Response | Promise<Response>,
) {
  return (url: URL) => {
    if (url.hostname === 'soundcloud.com') {
      if (!state.homeOk) return new Response('not found', { status: 404 })
      return new Response(
        '<script src="//a-v2.sndcdn.com/assets/app.js?v=123"></script>',
        { headers: { 'content-type': 'text/html' } },
      )
    }
    if (url.hostname === 'a-v2.sndcdn.com') {
      return new Response(`window.__sc={client_id:"${state.clientId}"}`, {
        headers: { 'content-type': 'application/javascript' },
      })
    }
    if (url.hostname === 'api-v2.soundcloud.com') {
      if (url.searchParams.get('client_id') !== state.acceptedClientId) {
        return jsonResponse({ error: 'unauthorized' }, 401)
      }
      return apiHandler(url)
    }
    return undefined
  }
}
