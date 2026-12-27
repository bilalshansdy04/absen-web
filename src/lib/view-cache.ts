// Bounded per resource and signed-in session. Never share authenticated responses across users.
export class ViewCache {
  private entries = new Map<string, { body: string; expires: number }>();
  private revision = 0;
  clear() {
    this.revision++;
    this.entries.clear();
  }

  async read(
    url: string,
    signal: AbortSignal,
    onMiss: () => void,
    ttl: number,
  ) {
    signal.throwIfAborted();
    const hit = this.entries.get(url);
    if (hit && hit.expires > Date.now()) return new Response(hit.body);
    onMiss();
    const revision = this.revision;
    const res = await fetch(url, { signal });
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) this.clear();
      return res;
    }
    const body = await res.text();
    signal.throwIfAborted();
    if (revision === this.revision && ttl > 0) {
      this.entries.delete(url);
      if (this.entries.size >= 16)
        this.entries.delete(this.entries.keys().next().value!);
      this.entries.set(url, { body, expires: Date.now() + ttl });
    }
    return new Response(body);
  }
}
export type ReadView = (url: string, ttl?: number) => Promise<Response>;
