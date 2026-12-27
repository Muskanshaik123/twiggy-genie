/**
 * Thin HTTP client that proxies MCP tool calls to the Twiggy Commerce API.
 * All calls are authenticated with the user's Bearer token.
 */

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:3001';

export class ApiClient {
  constructor(private readonly token: string) {}

  private async request<T>(
    method: string,
    path: string,
    body?: unknown
  ): Promise<T> {
    const url = `${BACKEND_URL}${path}`;
    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.token}`,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const data = await res.json() as T;

    if (!res.ok) {
      const err = (data as Record<string, unknown>)['error'] ?? res.statusText;
      throw new Error(typeof err === 'string' ? err : JSON.stringify(err));
    }

    return data;
  }

  get<T>(path: string)                       { return this.request<T>('GET', path); }
  post<T>(path: string, body: unknown)       { return this.request<T>('POST', path, body); }
  put<T>(path: string, body: unknown)        { return this.request<T>('PUT', path, body); }
  delete<T>(path: string, body?: unknown)    { return this.request<T>('DELETE', path, body); }
}
