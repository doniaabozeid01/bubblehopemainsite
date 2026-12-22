import { NgZone } from '@angular/core';

/** Cap animation steps so 120Hz screens do not run motion twice as fast as 60Hz. */
export const MAX_FRAME_DT_MS = 33;

export function clampFrameDtMs(now: number, last: number): number {
  return Math.min(MAX_FRAME_DT_MS, Math.max(0, now - last));
}

export function isCoarsePointer(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

type ListenerTarget = Window | Document | HTMLElement;

/**
 * Attach a passive listener outside Angular so scroll/touch/resize never
 * trigger change detection by themselves.
 */
export function listenOutsideZone(
  zone: NgZone,
  target: ListenerTarget,
  type: string,
  handler: EventListenerOrEventListenerObject,
  options: AddEventListenerOptions = { passive: true }
): () => void {
  const opts: AddEventListenerOptions = { passive: true, ...options };
  zone.runOutsideAngular(() => target.addEventListener(type, handler, opts));
  return () => target.removeEventListener(type, handler, opts);
}
