export async function callApi<T>(path: string, options: RequestInit = {}): Promise<T> {
  const base = process.env.API_BASE_URL || 'http://localhost:3000';
  const secret = process.env.SERVICE_SECRET;
  if (!secret || secret.length < 32) throw new Error('SERVICE_SECRET is required');
  const headers = new Headers(options.headers);
  headers.set('x-service-secret', secret);
  if (options.body) headers.set('content-type', 'application/json');
  const response = await fetch(`${base.replace(/\/$/, '')}${path}`, {
    ...options, headers, signal: AbortSignal.timeout(30_000)
  });
  if (!response.ok) throw new Error(`API returned ${response.status}`);
  return await response.json() as T;
}
