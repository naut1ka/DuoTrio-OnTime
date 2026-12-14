export function jsonResponse({ status = 200, headers = {}, body }) {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => lower[name.toLowerCase()] ?? null },
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  };
}

export function mockFetch(routes) {
  const fn = jest.fn(async (url, init = {}) => {
    const route = routes.find(([match]) => url.includes(match));
    if (!route) throw new TypeError('Network request failed');
    const response = typeof route[1] === 'function' ? await route[1](url, init) : route[1];
    return jsonResponse(response);
  });
  global.fetch = fn;
  return fn;
}

export function requestBody(fetchFn, match) {
  const call = fetchFn.mock.calls.filter(([url, init]) => url.includes(match) && init && init.body !== undefined).pop();
  return call ? JSON.parse(call[1].body) : null;
}

export function lastUrl(fetchFn, match) {
  const call = fetchFn.mock.calls.filter(([url]) => url.includes(match)).pop();
  return call ? call[0] : null;
}
