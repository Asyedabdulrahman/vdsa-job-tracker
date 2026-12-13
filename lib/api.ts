/** Small fetch helper for the app's own API. Errors carry the server's message and status. */

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Fired when the server says the session has ended, so the app can go to sign-in. */
export const SIGNED_OUT_EVENT = "vdsa:signed-out";

export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown; form?: FormData; signal?: AbortSignal } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: init.method ?? (init.body !== undefined || init.form ? "POST" : "GET"),
      headers: init.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: init.form ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
      credentials: "same-origin",
      cache: "no-store",
      signal: init.signal,
    });
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw e;
    throw new ApiError(0, "You seem to be offline. Check your connection and try again.");
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined") window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
    throw new ApiError(res.status, data.error || "Something went wrong. Please try again.");
  }
  return data;
}

/** Tell other tabs (and this one) that some data changed on the server. */
const channel = typeof window !== "undefined" && "BroadcastChannel" in window ? new BroadcastChannel("vdsa-data") : null;

export function announce(topic: string) {
  channel?.postMessage(topic);
}

/** Refresh when another tab changes `topic`, or when this tab comes back into view. */
export function onRemoteChange(topic: string, cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onMessage = (e: MessageEvent) => e.data === topic && cb();
  const onVisible = () => document.visibilityState === "visible" && cb();
  channel?.addEventListener("message", onMessage);
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    channel?.removeEventListener("message", onMessage);
    document.removeEventListener("visibilitychange", onVisible);
  };
}
