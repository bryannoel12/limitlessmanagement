/** Desktop-shell helpers for Tauri (prevent browser/web-app habits). */

export function isTauriDesktop(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as Window & {
    __TAURI_INTERNALS__?: unknown;
    __TAURI__?: unknown;
    __TAURI_OS_PLUGIN_INTERNALS__?: unknown;
  };
  return Boolean(w.__TAURI_INTERNALS__ || w.__TAURI__ || w.__TAURI_OS_PLUGIN_INTERNALS__);
}

export function installDesktopGuards() {
  if (typeof window === "undefined") return;
  document.documentElement.classList.add("desktop-shell");
  if (isTauriDesktop()) {
    document.documentElement.classList.add("tauri-desktop");
  }

  const onContextMenu = (e: MouseEvent) => {
    const t = e.target as HTMLElement | null;
    if (!t) return;
    if (t.closest("input, textarea, [contenteditable='true'], .allow-context")) return;
    e.preventDefault();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === "+" || e.key === "-" || e.key === "=" || e.key === "0")) {
      e.preventDefault();
    }
  };

  const onWheel = (e: WheelEvent) => {
    if (e.ctrlKey) e.preventDefault();
  };

  const onDragStart = (e: DragEvent) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "IMG" || t.closest("img, a"))) e.preventDefault();
  };

  window.addEventListener("contextmenu", onContextMenu);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("dragstart", onDragStart);

  return () => {
    window.removeEventListener("contextmenu", onContextMenu);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("wheel", onWheel);
    window.removeEventListener("dragstart", onDragStart);
  };
}
