/**
 * Fullscreen helper. Browsers only allow fullscreen from a user gesture,
 * so call this from a tap/click handler.
 */
type FsDoc = Document & { webkitFullscreenElement?: Element | null };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

export function isFullscreen(): boolean {
  const d = document as FsDoc;
  return !!(d.fullscreenElement ?? d.webkitFullscreenElement);
}

export function enterFullscreen(): void {
  if (isFullscreen()) return;
  const el = document.documentElement as FsEl;
  try {
    const p = el.requestFullscreen
      ? el.requestFullscreen({ navigationUI: 'hide' })
      : el.webkitRequestFullscreen?.();
    Promise.resolve(p)
      .then(() => {
        const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
        return o?.lock?.('portrait');
      })
      .catch(() => { /* unsupported (e.g. iPhone Safari) – ignore */ });
  } catch {
    /* ignore */
  }
}
