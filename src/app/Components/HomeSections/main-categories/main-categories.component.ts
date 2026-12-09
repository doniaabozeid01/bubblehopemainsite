import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  ElementRef,
  HostListener,
  NgZone,
  OnDestroy,
  OnInit,
  ViewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from 'src/app/services/api.service';
import { LanguageService } from 'src/app/services/language.service';
import { toWebImageUrl } from 'src/app/services/raw-categories.service';

@Component({
  selector: 'app-main-categories',
  templateUrl: './main-categories.component.html',
  styleUrls: ['./main-categories.component.scss'],
})
export class MainCategoriesComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('track', { static: true }) track!: ElementRef<HTMLElement>;

  categories: any[] = [];
  /** Index of the open strip (desktop). */
  private _active = 0;
  get active(): number {
    return this._active;
  }
  set active(value: number) {
    if (value === this._active) return;
    this._active = value;
    this.followStrips();
  }

  private langSub?: Subscription;
  private cycleTimer?: ReturnType<typeof setInterval>;
  private observer?: IntersectionObserver;
  private inView = false;
  private hovering = false;
  private readonly cycleMs = 3600;

  trackById = (_: number, cat: any) => cat.id;

  private readonly accentColors = [
    '#b10000',
    '#f48b1f',
    '#2f5b3a',
    '#f4c430',
    '#8e44ad',
    '#16a085',
    '#c0392b',
    '#2980b9',
    '#d35400',
    '#27ae60',
  ];

  constructor(
    private api: ApiService,
    private router: Router,
    public languageService: LanguageService,
    private cdr: ChangeDetectorRef,
    private zone: NgZone
  ) {}

  ngOnInit(): void {
    this.loadCategories();
  }

  ngAfterViewInit(): void {
    if (typeof IntersectionObserver === 'undefined') {
      this.inView = true;
      return;
    }
    this.observer = new IntersectionObserver(
      (entries) => {
        this.inView = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.25 }
    );
    this.observer.observe(this.track.nativeElement);
  }

  ngOnDestroy(): void {
    this.langSub?.unsubscribe();
    this.observer?.disconnect();
    this.cancelPending();
    this.stopCycle();
    if (this.scaleRaf) cancelAnimationFrame(this.scaleRaf);
  }

  // ── product size follows the strip's real width ─────────────────────
  // The strip width is animated on the main thread (flex-grow). If the product's scale ran as a
  // separate compositor animation, the two drifted apart on slower machines and the image shook
  // inside the card. Deriving the scale from the strip's measured width, in the same frame, keeps
  // them locked together: any slowdown stalls both instead of making one wobble against the other.
  private scaleRaf = 0;
  private scaleUntil = 0;
  private readonly scaleTailMs = 1100;

  private get minScale(): number {
    return window.innerWidth < 1200 ? 0.12 : 0.2;
  }

  /** Apply the right product scale to every strip right now. */
  private syncScales(): void {
    const track = this.track?.nativeElement;
    if (!track) return;
    const panels = Array.from(track.children) as HTMLElement[];
    if (!this.isDesktop) {
      // phones/tablets: every card is open, CSS owns the look
      panels.forEach((p) => {
        const media = p.querySelector('.acc__media') as HTMLElement | null;
        if (media) media.style.transform = '';
      });
      return;
    }
    const n = panels.length;
    if (n < 2) return;
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    const closed = (track.clientWidth - gap * (n - 1)) / (n - 1 + 5.6);
    const open = closed * 5.6;
    const min = this.minScale;
    for (const p of panels) {
      const media = p.querySelector('.acc__media') as HTMLElement | null;
      if (!media) continue;
      const t = Math.min(1, Math.max(0, (p.getBoundingClientRect().width - closed) / (open - closed)));
      media.style.transform = `translateX(-50%) scale(${(min + (1 - min) * t).toFixed(4)})`;
    }
  }

  /** Keep the scale in step with the strips for as long as they are moving. */
  private followStrips(): void {
    if (typeof window === 'undefined') return;
    this.scaleUntil = performance.now() + this.scaleTailMs;
    if (this.scaleRaf) return;
    this.zone.runOutsideAngular(() => {
      const tick = () => {
        this.syncScales();
        this.scaleRaf = performance.now() < this.scaleUntil ? requestAnimationFrame(tick) : 0;
      };
      this.scaleRaf = requestAnimationFrame(tick);
    });
  }

  @HostListener('window:resize')
  onResize(): void {
    this.syncScales();
  }

  private get isDesktop(): boolean {
    return typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches;
  }

  private loadCategories(): void {
    this.api.getAllCategories(this.api.drinks).subscribe({
      next: (categories) => {
        this.categories = (Array.isArray(categories) ? categories : []).map(
          (c: any, index: number) => {
            const accent = this.accentColors[index % this.accentColors.length];
            return {
              ...c,
              imageUrl: c.imageUrl ? toWebImageUrl(c.imageUrl) : c.imageUrl,
              bgColor: accent,
              fgColor: this.readableOn(accent),
            };
          }
        );
        this.preloadImages(this.categories);
        this.active = 0;
        this.cdr.detectChanges();
        this.syncScales();
        setTimeout(() => this.revealCached());
        this.startCycle();
      },
    });
  }

  /** White text on dark accents, dark ink on light ones (yellow, orange). */
  private readableOn(hex: string): string {
    const n = parseInt(hex.replace('#', ''), 16);
    const lin = (v: number) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    const lum = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
    return lum > 0.3 ? '#1e293b' : '#ffffff';
  }

  /** Start every file now so the strip that opens next is already warm. */
  private preloadImages(cats: { imageUrl?: string }[]): void {
    for (const cat of cats) {
      if (!cat.imageUrl) continue;
      const img = new Image();
      img.decoding = 'async';
      img.src = cat.imageUrl;
    }
  }

  /** Swap the cup stand-in for the real category photo once it has painted. */
  markPhoto(cat: { photoReady?: boolean }): void {
    if (cat.photoReady) return;
    cat.photoReady = true;
  }

  /** Keep the cup stand-in when the category file fails. */
  dropPhoto(cat: { photoFailed?: boolean }): void {
    cat.photoFailed = true;
  }

  /** Cached photos can finish before the (load) listener exists. */
  private revealCached(): void {
    const ready = new Set(
      Array.from(document.querySelectorAll('.acc__img'))
        .filter((node) => {
          const img = node as HTMLImageElement;
          return img.complete && img.naturalWidth > 0;
        })
        .map((node) => (node as HTMLImageElement).currentSrc)
    );
    let changed = false;
    for (const cat of this.categories) {
      if (!cat.photoReady && cat.imageUrl && ready.has(cat.imageUrl)) {
        cat.photoReady = true;
        changed = true;
      }
    }
    if (changed) this.cdr.detectChanges();
  }

  // ── open strip + gentle auto-cycle ──────────────────────────────────

  private startCycle(): void {
    this.stopCycle();
    if (this.categories.length < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.zone.runOutsideAngular(() => {
      this.cycleTimer = setInterval(() => {
        if (!this.inView || this.hovering || document.hidden || !this.isDesktop) return;
        this.active = (this.active + 1) % this.categories.length;
        this.lockUntil = performance.now() + this.settleMs;
        this.cdr.detectChanges();
      }, this.cycleMs);
    });
  }

  private stopCycle(): void {
    if (this.cycleTimer) {
      clearInterval(this.cycleTimer);
      this.cycleTimer = undefined;
    }
  }

  // While a strip opens, every strip moves under a still cursor and fires pointerenter on its
  // neighbour — that feedback made the whole row jump between cards. So:
  //  • hover is ignored while the open/close animation runs (settle window),
  //  • afterwards a switch needs real mouse travel, not just layout sliding under the cursor.
  private hoverIdx = -1;
  private pendingTimer?: ReturnType<typeof setTimeout>;
  private lastX = 0;
  private activatedX = -9999;
  private lockUntil = 0;
  private readonly settleMs = 950;
  private readonly intentMs = 90;
  private readonly moveThreshold = 12;

  private setActive(i: number): void {
    if (i === this.active) return;
    this.active = i;
    this.activatedX = this.lastX;
    this.lockUntil = performance.now() + this.settleMs;
  }

  onMove(e: PointerEvent): void {
    if (e.pointerType !== 'mouse') return;
    this.lastX = e.clientX;
    // mouse moved after the strips settled on a different one: re-evaluate
    if (this.hoverIdx >= 0 && this.hoverIdx !== this.active) this.scheduleSwitch();
  }

  onEnter(i: number, e?: PointerEvent): void {
    if (e && e.pointerType !== 'mouse') return;
    this.hovering = true;
    this.hoverIdx = i;
    if (e) this.lastX = e.clientX;
    if (i === this.active) {
      this.cancelPending();
      return;
    }
    this.scheduleSwitch();
  }

  private scheduleSwitch(): void {
    if (this.pendingTimer) return;
    const wait = Math.max(this.intentMs, this.lockUntil - performance.now());
    this.pendingTimer = setTimeout(() => {
      this.pendingTimer = undefined;
      const i = this.hoverIdx;
      if (i < 0 || i === this.active || !this.hovering) return;
      const travelled = Math.abs(this.lastX - this.activatedX) > this.moveThreshold;
      if (travelled) this.setActive(i);
    }, wait);
  }

  onFocus(i: number): void {
    this.cancelPending();
    this.setActive(i);
  }

  cancelPending(i?: number): void {
    if (i !== undefined) {
      if (this.hoverIdx === i) this.hoverIdx = -1;
      if (this.hoverIdx >= 0) return;
    }
    if (this.pendingTimer) clearTimeout(this.pendingTimer);
    this.pendingTimer = undefined;
  }

  onLeave(): void {
    this.hovering = false;
    this.hoverIdx = -1;
    this.cancelPending();
  }

  /** Touch screens: first tap opens the strip, second tap goes to the category. */
  onPanelClick(i: number, id: number): void {
    if (this.isDesktop && this.active !== i) {
      this.setActive(i);
      return;
    }
    this.goToProducts(id);
  }

  slideId(cat: any): string {
    return `cat-${cat.id}`;
  }

  goToProducts(id: number): void {
    this.router.navigate(['products', id]);
  }
}
