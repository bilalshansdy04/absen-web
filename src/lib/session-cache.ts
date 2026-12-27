import { ViewCache } from "./view-cache";
import { directoryCache } from "./directory-cache";

export type Resource = "users" | "attendance" | "calendar" | "names";
let active = "";
const views = new Map<Resource, ViewCache>();

export function resetSession() {
  active = "";
  for (const cache of views.values()) cache.clear();
  views.clear();
  directoryCache.clear();
}

export function activateSession(scope: string) {
  if (active && active !== scope) resetSession();
  active = scope;
}

export function sharedView(scope: string, resource: Resource) {
  activateSession(scope);
  let view = views.get(resource);
  if (!view) {
    view = new ViewCache();
    views.set(resource, view);
  }
  return view;
}
export function invalidateResource(resource: Resource) {
  views.get(resource)?.clear();
  if (resource === "calendar") return;
  if (resource === "names") views.get("users")?.clear();
  if (resource === "users" || resource === "names")
    views.get("attendance")?.clear();
  views.get("calendar")?.clear();
  directoryCache.clear(false);
}
