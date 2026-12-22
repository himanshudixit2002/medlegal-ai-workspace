export type RequestResult<T> = { ok: true; data: T } | { ok: false; error: string; code?: string };

/** Browser fetch that turns every failure, including no connection, into a message. */
export async function request<T>(url: string, init: { method: string; body?: unknown }): Promise<RequestResult<T>> {
  try {
    const isForm = init.body instanceof FormData;
    const response = await fetch(url, {
      method: init.method,
      headers: isForm ? undefined : { "Content-Type": "application/json" },
      body: isForm ? (init.body as FormData) : init.method === "GET" ? undefined : JSON.stringify(init.body ?? {}),
    });
    const data = await response.json().catch(() => null);
    if (response.ok) return { ok: true, data };
    return { ok: false, error: data?.error ?? `Request failed (HTTP ${response.status}).`, code: data?.code };
  } catch {
    return { ok: false, error: "Could not reach the server. Check your connection and try again." };
  }
}
