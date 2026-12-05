import {
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  ViewChild
} from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { EMPTY, Subject, timer } from 'rxjs';
import { filter, startWith, switchMap, takeUntil } from 'rxjs/operators';
import gsap from 'gsap';
/** Shown a little before the Rabahni promo so the two never open on top of each other. */
const SHOW_DELAY_MS = 2500;
const DURATION_MS = 15000;
const DOWNLOAD_SNOOZE_MS = 30 * 24 * 60 * 60 * 1000;
/** Session flag also read by the Rabahni promo, which stays quiet once this one has appeared. */
export const BH_APP_PROMO_SEEN_KEY = 'bh-app-promo-seen';
const SNOOZE_KEY = 'bh-app-promo-snooze-until';
const FORCE_PARAM = 'bhapp';
@Component({
  selector: 'app-bubble-app-promo-modal',
  templateUrl: './bubble-app-promo-modal.component.html',
  styleUrls: ['./bubble-app-promo-modal.component.scss']
})
export class BubbleAppPromoModalComponent implements AfterViewInit, OnDestroy {
  @ViewChild('root') rootRef?: ElementRef<HTMLElement>;

  open = false;
  remaining = Math.ceil(DURATION_MS / 1000);
  readonly durationSec = DURATION_MS / 1000;
  readonly circumference = 2 * Math.PI * 18;
  readonly phoneSrc = 'assets/9 1.png';
  readonly logoSrc = 'assets/Group 73.png';
  readonly confetti = Array.from({ length: 16 }, (_, i) => i);
  readonly floats = [{ key: 'points' }, { key: 'order' }, { key: 'offers' }];

  private destroy$ = new Subject<void>();
  private ctx?: gsap.Context;
  private tick?: ReturnType<typeof setInterval>;
  private deadline = 0;

  constructor(private router: Router) {}

  get isRtl(): boolean {
    return document.documentElement.dir === 'rtl';
  }

  get dashOffset(): number {
    const t = this.remaining / this.durationSec;
    return this.circumference * (1 - Math.max(0, Math.min(1, t)));
  }

  get secondsLabel(): string {
    return `${Math.max(0, this.remaining)}s`;
  }

  ngAfterViewInit(): void {
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        startWith(null),
        switchMap(() => (this.isHome() ? timer(SHOW_DELAY_MS) : EMPTY)),
        takeUntil(this.destroy$)
      )
      .subscribe(() => {
        if (!this.open && this.shouldShow()) this.reveal();
      });

    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntil(this.destroy$)
      )
      .subscribe(() => {
        if (this.open && !this.isHome()) this.hide();
      });
  }

  /** The store button opens the right store itself (new tab); we just remember it and close. */
  onStoreClick(): void {
    this.store(localStorage, SNOOZE_KEY, String(Date.now() + DOWNLOAD_SNOOZE_MS));
    this.dismiss();
  }

  dismiss(): void {
    if (!this.open) return;
    this.stopTick();

    const root = this.rootRef?.nativeElement;
    const card = root?.querySelector('.bhapp-card');
    if (!root || !card || this.prefersReduced()) {
      this.hide();
      return;
    }

    gsap.to(card, { opacity: 0, y: 16, scale: 0.96, duration: 0.28, ease: 'power2.in' });
    const fallback = setTimeout(() => this.hide(), 450);
    gsap.to(root, {
      opacity: 0,
      duration: 0.28,
      ease: 'power1.in',
      onComplete: () => {
        clearTimeout(fallback);
        this.hide();
      }
    });
  }

  @HostListener('document:keydown.escape')
  onEsc(): void {
    if (this.open) this.dismiss();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.stopTick();
    this.ctx?.revert();
    this.lockScroll(false);
  }

  private lockScroll(on: boolean): void {
    document.body.classList.toggle('bhapp-promo-open', on);
    document.documentElement.classList.toggle('bhapp-promo-open', on);
  }

  private shouldShow(): boolean {
    if (this.isForced()) return true;
    if (this.read(sessionStorage, BH_APP_PROMO_SEEN_KEY)) return false;
    const snoozeUntil = Number(this.read(localStorage, SNOOZE_KEY) || 0);
    return Date.now() >= snoozeUntil;
  }

  private isForced(): boolean {
    return new URLSearchParams(window.location.search).get(FORCE_PARAM) === '1';
  }

  private read(storage: Storage, key: string): string | null {
    try {
      return storage.getItem(key);
    } catch {
      return null;
    }
  }

  private store(storage: Storage, key: string, value: string): void {
    try {
      storage.setItem(key, value);
    } catch {}
  }

  private reveal(): void {
    this.open = true;
    this.remaining = this.durationSec;
    this.deadline = Date.now() + DURATION_MS;
    this.lockScroll(true);
    if (!this.isForced()) this.store(sessionStorage, BH_APP_PROMO_SEEN_KEY, '1');

    setTimeout(() => this.playIntro(), 20);
    this.tick = setInterval(() => {
      const left = Math.ceil((this.deadline - Date.now()) / 1000);
      this.remaining = Math.max(0, left);
      if (left <= 0) this.dismiss();
    }, 200);
  }

  private playIntro(): void {
    const root = this.rootRef?.nativeElement;
    if (!root) return;
    this.ctx?.revert();
    this.ctx = gsap.context(() => {
      if (this.prefersReduced()) return;

      gsap.fromTo(root, { opacity: 0 }, { opacity: 1, duration: 0.35, ease: 'power1.out' });
      gsap.fromTo(
        '.bhapp-card',
        { opacity: 0, y: 28, scale: 0.94 },
        { opacity: 1, y: 0, scale: 1, duration: 0.55, ease: 'back.out(1.35)', clearProps: 'transform' }
      );
      gsap.fromTo(
        '.bhapp-phone',
        { y: 22, opacity: 0, rotate: -3 },
        { y: 0, opacity: 1, rotate: 0, duration: 0.75, delay: 0.12, ease: 'power3.out', clearProps: 'transform' }
      );
      gsap.fromTo(
        '.bhapp-float',
        { opacity: 0, y: 14, scale: 0.92 },
        { opacity: 1, y: 0, scale: 1, duration: 0.5, delay: 0.45, stagger: 0.14, ease: 'back.out(1.6)' }
      );
      gsap.to('.bhapp-float', {
        y: -6,
        duration: 2.2,
        delay: 1.1,
        yoyo: true,
        repeat: -1,
        stagger: 0.35,
        ease: 'sine.inOut'
      });
      gsap.fromTo(
        '.bhapp-confetti span',
        { y: -8, opacity: 0.9 },
        { y: 52, rotation: 160, opacity: 0, duration: 2.2, stagger: 0.12, repeat: -1, ease: 'none' }
      );
    }, root);
  }

  private hide(): void {
    this.stopTick();
    this.open = false;
    this.lockScroll(false);
    this.ctx?.revert();
    this.ctx = undefined;
  }

  private stopTick(): void {
    if (this.tick) {
      clearInterval(this.tick);
      this.tick = undefined;
    }
  }

  private prefersReduced(): boolean {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private isHome(): boolean {
    const url = this.router.url.split('?')[0].replace(/\/$/, '') || '/';
    return url === '/home' || url === '/';
  }
}
