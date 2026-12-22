import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  ElementRef,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  OnInit,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import gsap from 'gsap';
import { Subscription, retry, timer } from 'rxjs';
import { ApiService } from 'src/app/services/api.service';
import { BranchService } from 'src/app/services/branch.service';
import { LanguageService } from 'src/app/services/language.service';

type Bilingual = { ar: string; en: string };

export interface XmasDrink {
  id: 'london' | 'cookie' | 'pumpkin';
  name: Bilingual;
  /** Short label for the switcher pills. */
  short: Bilingual;
  /** English name shown as the subtitle (it is the name printed on the cup posters). */
  latin: string;
  desc: Bilingual;
  /** Tiny glass tag on the corner of the front card. */
  tag: Bilingual;
  /** Vertical video (9:16); drinks without one use the still image. */
  video?: { webm: string; mp4: string };
  poster: string;
  thumb: string;
  /** Lower-cased menu names that mean "this drink" when looked up on the live menu. */
  keywords: string[];
}

const BASE = '/assets/christmas';
/** How long each drink stays in front while auto-cycling. */
const CYCLE_MS = 7000;

export const XMAS_DRINKS: XmasDrink[] = [
  {
    id: 'london',
    name: { ar: 'لندن هوت شوكليت', en: 'London Hot Chocolate' },
    short: { ar: 'هوت شوكليت', en: 'London' },
    latin: 'London Hot Chocolate',
    desc: {
      ar: 'شوكولاتة ساخنة غنية، فوقها مارشميلو محمّص وكوكي جنجربريد',
      en: 'Rich hot chocolate topped with toasted marshmallow and a gingerbread cookie',
    },
    tag: { ar: 'فيديو لايف', en: 'Live video' },
    video: { webm: `${BASE}/london-hot-chocolate.webm`, mp4: `${BASE}/london-hot-chocolate.mp4` },
    poster: `${BASE}/london-hot-chocolate.webp`,
    thumb: `${BASE}/london-hot-chocolate-thumb.webp`,
    keywords: ['london hot chocolate', 'london hot', 'لندن هوت'],
  },
  {
    id: 'cookie',
    name: { ar: 'تشوكليت كوكي لاتيه', en: 'Chocolate Cookie Latte' },
    short: { ar: 'كوكي لاتيه', en: 'Cookie Latte' },
    latin: 'Chocolate Cookie Latte',
    desc: {
      ar: 'لاتيه كريمي بكريمة مخفوقة وكوكي كرامبل، ونجمة كريسماس على القمة',
      en: 'Creamy latte with whipped cream, cookie crumble and a Christmas star on top',
    },
    tag: { ar: 'فيديو لايف', en: 'Live video' },
    video: { webm: `${BASE}/chocolate-cookie-latte.webm`, mp4: `${BASE}/chocolate-cookie-latte.mp4` },
    poster: `${BASE}/chocolate-cookie-latte.webp`,
    thumb: `${BASE}/chocolate-cookie-latte-thumb.webp`,
    keywords: ['chocolate cookie latte', 'chocolate cookie', 'تشوكليت كوكي', 'شوكولاتة كوكي', 'شوكولاته كوكي'],
  },
  {
    id: 'pumpkin',
    name: { ar: 'بامبكن جنجربريد لاتيه', en: 'Pumpkin Ginger Bread Latte' },
    short: { ar: 'بامبكن لاتيه', en: 'Pumpkin' },
    latin: 'Pumpkin Ginger Bread Latte',
    desc: {
      ar: 'لاتيه بنكهة اليقطين والجنجربريد الدافئة، وكوكي جنجربريد على الوش',
      en: 'Latte with warm pumpkin and gingerbread flavours, finished with a gingerbread cookie',
    },
    tag: { ar: 'موسمي', en: 'Seasonal' },
    poster: `${BASE}/pumpkin-gingerbread-latte.webp`,
    thumb: `${BASE}/pumpkin-gingerbread-latte-thumb.webp`,
    keywords: ['pumpkin ginger', 'pumpkin gingerbread', 'بامبكن', 'يقطين'],
  },
];

/** Words that mark any Christmas item on the menu, on top of the three launch drinks. */
const GENERIC_KEYWORDS = ['christmas', 'كريسماس'];

/**
 * Christmas Specials hero. Editorial copy on one side, a fanned 3-card deck on the other
 * (front card plays the 9:16 video, the other two peek out behind and can be clicked forward).
 * A warm light bloom behind the deck changes colour with the front drink.
 * The snow is global (`app-snowfall`), not part of this section.
 */
@Component({
  selector: 'app-christmas-hero',
  templateUrl: './christmas-hero.component.html',
  styleUrls: ['./christmas-hero.component.scss'],
})
export class ChristmasHeroComponent implements OnInit, AfterViewInit, OnChanges, OnDestroy {
  trackByIndex = (index: number): number => index;

  /** False while another hero slide is on screen: the video and the drink rotation pause. */
  @Input() slideActive = true;

  @ViewChild('root', { static: true }) rootRef!: ElementRef<HTMLElement>;
  @ViewChild('deck', { static: true }) deckRef!: ElementRef<HTMLElement>;

  readonly drinks = XMAS_DRINKS;
  readonly cycleMs = CYCLE_MS;

  activeIndex = 0;
  /** Auto-rotation through the three drinks (restarts after every manual pick). */
  autoCycle = true;
  /** Query for `/products`: filled in only when the Christmas drinks exist on the live menu. */
  productsQuery: { q?: string } = {};
  isAr = document.documentElement.dir === 'rtl';

  readonly reducedMotion =
    typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  private cycleTimer?: ReturnType<typeof setInterval>;
  private floatTween?: gsap.core.Tween;
  private observer?: IntersectionObserver;
  private visible = true;
  private viewReady = false;
  private branchSub?: Subscription;
  private langSub?: Subscription;
  private menuSub?: Subscription;
  private lastBranch: number | null = null;

  constructor(
    public languageService: LanguageService,
    private api: ApiService,
    private branchService: BranchService,
    private zone: NgZone,
    private cdr: ChangeDetectorRef
  ) {}

  get active(): XmasDrink {
    return this.drinks[this.activeIndex];
  }

  ngOnInit(): void {
    this.langSub = this.languageService.languageChanged$.subscribe((lang) => (this.isAr = lang === 'ar'));
    this.branchSub = this.branchService.currentBranch$.subscribe((branchId) => {
      if (!branchId || branchId === this.lastBranch) return;
      this.lastBranch = branchId;
      this.lookUpMenu(branchId);
    });
  }

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      this.layoutDeck(false);
      this.animateIn();
      this.startCycle();
      this.viewReady = true;

      window.addEventListener('resize', this.onResize, { passive: true });
      document.addEventListener('visibilitychange', this.onVisibility);
      if (typeof IntersectionObserver !== 'undefined') {
        this.observer = new IntersectionObserver(
          ([entry]) => {
            this.visible = !!entry?.isIntersecting;
            this.syncVideo();
            if (this.visible && this.slideActive && !document.hidden) this.startFloat();
            else this.floatTween?.pause();
          },
          { threshold: 0.15 }
        );
        this.observer.observe(this.rootRef.nativeElement);
      }
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.viewReady || !changes['slideActive']) return;
    this.zone.runOutsideAngular(() => {
      this.syncVideo();
      if (this.slideActive) {
        this.layoutDeck(false);
        this.animateIn();
      }
    });
  }

  ngOnDestroy(): void {
    this.stopCycle();
    this.floatTween?.kill();
    this.observer?.disconnect();
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.branchSub?.unsubscribe();
    this.langSub?.unsubscribe();
    this.menuSub?.unsubscribe();
    const root = this.rootRef?.nativeElement;
    if (root) gsap.killTweensOf(Array.from(root.querySelectorAll('*')));
  }

  /**
   * A visitor choice (side card or switcher pill): bring it forward, then keep rotating.
   * The timer restarts so the chosen drink gets a full cycle before the next one.
   */
  choose(index: number): void {
    this.stopCycle();
    this.show(index);
    this.zone.runOutsideAngular(() => this.startCycle());
  }

  /** Clicking a card behind the front one brings it forward. */
  onCard(index: number): void {
    if (index !== this.activeIndex) this.choose(index);
  }

  /** Where a card sits relative to the front one: 0 front, 1 behind-right, 2 behind-left. */
  relOf(index: number): number {
    return (index - this.activeIndex + this.drinks.length) % this.drinks.length;
  }

  trackById = (_: number, d: XmasDrink) => d.id;

  name(d: XmasDrink): string {
    return this.isAr ? d.name.ar : d.name.en;
  }

  short(d: XmasDrink): string {
    return this.isAr ? d.short.ar : d.short.en;
  }

  desc(d: XmasDrink): string {
    return this.isAr ? d.desc.ar : d.desc.en;
  }

  tag(d: XmasDrink): string {
    return this.isAr ? d.tag.ar : d.tag.en;
  }

  /** Muted autoplay is allowed everywhere, but some browsers need an explicit play() once metadata is in. */
  onVideoMeta(event: Event): void {
    const video = event.target as HTMLVideoElement;
    video.muted = true;
    this.syncVideo(video);
  }

  // ---------------------------------------------------------------------------------------------

  private show(index: number): void {
    if (index === this.activeIndex) return;
    this.activeIndex = index;
    this.zone.run(() => this.cdr.detectChanges());
    this.zone.runOutsideAngular(() => {
      this.layoutDeck(true);
      this.animateInfo();
    });
  }

  private onResize = (): void => this.layoutDeck(false);
  private onVisibility = (): void => {
    this.syncVideo();
    if (document.hidden || !this.visible || !this.slideActive) this.floatTween?.pause();
    else this.floatTween?.resume();
  };

  private startCycle(): void {
    if (!this.autoCycle || this.reducedMotion || this.cycleTimer) return;
    this.cycleTimer = setInterval(() => {
      if (!this.autoCycle || !this.visible || !this.slideActive || document.hidden) return;
      this.show((this.activeIndex + 1) % this.drinks.length);
    }, CYCLE_MS);
  }

  private stopCycle(): void {
    if (this.cycleTimer) clearInterval(this.cycleTimer);
    this.cycleTimer = undefined;
  }

  private syncVideo(video?: HTMLVideoElement | null): void {
    const el = video ?? this.rootRef.nativeElement.querySelector<HTMLVideoElement>('video.xh__video');
    if (!el) return;
    if (this.visible && this.slideActive && !document.hidden) el.play().catch(() => {});
    else el.pause();
  }

  private cards(): HTMLElement[] {
    return Array.from(this.deckRef.nativeElement.querySelectorAll<HTMLElement>('.xh__card'));
  }

  /** Place the fan: front card centred, the other two peeking out ±8° behind it. */
  private layoutDeck(animate: boolean): void {
    const narrow = this.deckRef.nativeElement.clientWidth < 420;
    const offset = narrow ? 84 : 138;
    this.cards().forEach((card, i) => {
      const rel = this.relOf(i);
      const side = rel === 1 ? 1 : rel === 2 ? -1 : 0;
      const target = {
        x: side * offset,
        rotation: side * 8,
        scale: rel === 0 ? 1 : 0.9,
        opacity: rel === 0 ? 1 : 0.65,
      };
      // Stacking order flips at once so the card sliding forward is never hidden mid-move
      card.style.zIndex = rel === 0 ? '3' : '1';
      gsap.killTweensOf(card);
      if (animate && !this.reducedMotion) {
        gsap.to(card, { ...target, duration: 0.75, ease: 'power3.out', overwrite: true });
      } else {
        gsap.set(card, { ...target, transformOrigin: '50% 92%' });
      }
    });
    this.startFloat();
  }

  /** The front card drifts a hair up and down so the deck feels alive. */
  private startFloat(): void {
    this.floatTween?.kill();
    if (this.reducedMotion) return;
    const front = this.cards()[this.activeIndex]?.querySelector<HTMLElement>('.xh__card-float');
    if (!front) return;
    gsap.set(front, { y: 0 });
    this.floatTween = gsap.to(front, { y: -7, duration: 2.8, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  }

  /** Name, subtitle and description slide up and fade in whenever the front drink changes. */
  private animateInfo(): void {
    if (this.reducedMotion) return;
    const items = this.rootRef.nativeElement.querySelectorAll('.xh__info > *');
    gsap.killTweensOf(items);
    gsap.fromTo(
      items,
      { opacity: 0, y: 18 },
      { opacity: 1, y: 0, duration: 0.55, stagger: 0.07, ease: 'power3.out', clearProps: 'transform,opacity' }
    );
  }

  /** Entrance for the copy column and the deck when the section first renders. */
  private animateIn(): void {
    if (this.reducedMotion) return;
    const root = this.rootRef.nativeElement;
    gsap.from(root.querySelectorAll('.xh__reveal'), {
      opacity: 0,
      y: 22,
      duration: 0.7,
      stagger: 0.08,
      ease: 'power3.out',
      clearProps: 'transform,opacity',
    });
    gsap.from(this.cards(), {
      opacity: 0,
      y: 40,
      duration: 0.9,
      stagger: 0.1,
      ease: 'power3.out',
      delay: 0.15,
    });
  }

  /**
   * Point the main CTA at the live Christmas drinks. Menu names are matched against the live
   * branch menu; with no match the CTA simply opens the full menu.
   */
  private lookUpMenu(branchId: number): void {
    this.menuSub?.unsubscribe();
    this.menuSub = this.api
      .GetAllProductsByCategoryId(branchId)
      .pipe(retry({ count: 1, delay: () => timer(2500) }))
      .subscribe({
        next: (res) => {
          const items: any[] = Array.isArray(res)
            ? res.flatMap((r: any) => (Array.isArray(r?.products) ? r.products : [r]))
            : [];
          const names = items.map((p) => `${p?.name ?? ''} ${p?.name_ar ?? ''}`.toLowerCase());
          const terms = new Set<string>();
          for (const d of this.drinks) {
            const hit = d.keywords.find((k) => names.some((n) => n.includes(k)));
            if (hit) terms.add(hit);
          }
          const generic = GENERIC_KEYWORDS.find((k) => names.some((n) => n.includes(k)));
          if (generic) terms.add(generic);
          this.productsQuery = terms.size ? { q: Array.from(terms).join('|') } : {};
          this.cdr.markForCheck();
        },
        error: () => {
          this.productsQuery = {};
        },
      });
  }
}
