import { isPlatformBrowser } from '@angular/common';
import { Directive, ElementRef, Inject, NgZone, OnDestroy, OnInit, PLATFORM_ID } from '@angular/core';
import { gsap } from 'gsap';

/** Pointer tilt and a following highlight, same feel as the Forto Pass card. */
@Directive({
  selector: '[appMorningClubTilt]',
})
export class MorningClubTiltDirective implements OnInit, OnDestroy {
  private cleanup?: () => void;

  constructor(
    private host: ElementRef<HTMLElement>,
    private zone: NgZone,
    @Inject(PLATFORM_ID) private platformId: object
  ) {}

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const el = this.host.nativeElement;
    this.zone.runOutsideAngular(() => {
      const rotX = gsap.quickTo(el, 'rotationX', { duration: 0.45, ease: 'power3' });
      const rotY = gsap.quickTo(el, 'rotationY', { duration: 0.45, ease: 'power3' });
      gsap.set(el, { transformPerspective: 900, transformOrigin: 'center' });

      let rect = el.getBoundingClientRect();
      const refresh = (): void => {
        rect = el.getBoundingClientRect();
      };
      const move = (event: PointerEvent): void => {
        const px = (event.clientX - rect.left) / rect.width;
        const py = (event.clientY - rect.top) / rect.height;
        el.style.setProperty('--mx', `${event.clientX - rect.left}px`);
        el.style.setProperty('--my', `${event.clientY - rect.top}px`);
        rotY((px - 0.5) * 14);
        rotX((0.5 - py) * 12);
      };
      const leave = (): void => {
        rotX(0);
        rotY(0);
      };

      el.addEventListener('pointerenter', refresh, { passive: true });
      el.addEventListener('pointermove', move, { passive: true });
      el.addEventListener('pointerleave', leave);
      this.cleanup = () => {
        el.removeEventListener('pointerenter', refresh);
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerleave', leave);
        gsap.killTweensOf(el);
      };
    });
  }

  ngOnDestroy(): void {
    this.cleanup?.();
  }
}
