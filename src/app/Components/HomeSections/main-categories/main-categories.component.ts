import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  ElementRef,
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
  active = 0;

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
    this.stopCycle();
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

  onEnter(i: number, e?: PointerEvent): void {
    if (e && e.pointerType !== 'mouse') return;
    this.hovering = true;
    this.active = i;
  }

  onLeave(): void {
    this.hovering = false;
  }

  /** Touch screens: first tap opens the strip, second tap goes to the category. */
  onPanelClick(i: number, id: number): void {
    if (this.isDesktop && this.active !== i) {
      this.active = i;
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
