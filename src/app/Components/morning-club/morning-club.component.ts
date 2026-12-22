import {
  AfterViewInit,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  OnInit,
  ViewChild
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { LanguageService } from 'src/app/services/language.service';
import { SeoService } from 'src/app/services/seo.service';
import {
  LOYA_BRANCHES,
  LOYA_COPY,
  LOYA_FAMILY_MENUS,
  LOYA_MORNING_CLUB_CONFIG,
  LOYA_OFFER,
  LOYA_PILLARS,
  LOYA_PILLAR_FRAGMENTS,
  LOYA_PRINTED_CARD_NOTE,
  LOYA_PRIVILEGES,
  LOYA_PRIVILEGES_NOTE,
  LOYA_RULES,
  LOYA_STEPS,
  LOYA_SWEET_EXTRAS,
  LOYA_UPGRADES,
  LOYA_WEEK,
  LoyaBranch,
  LoyaPillar,
  LoyaPillarId,
  pillarFromPrice
} from 'src/app/data/loya-morning-club.data';

/** Section anchors that can be used as #fragments (or the pillar fragments, which open a tab). */
const SECTION_IDS = ['offers', 'privileges', 'card', 'rules'];

/**
 * /morning-club — the full Loya Morning Club details page.
 * Every price, rule and label comes from loya-morning-club.data.ts.
 */
@Component({
  selector: 'app-morning-club',
  templateUrl: './morning-club.component.html',
  styleUrls: ['./morning-club.component.scss']
})
export class MorningClubComponent implements OnInit, AfterViewInit, OnDestroy {
  trackByIndex = (index: number): number => index;

  @ViewChild('video') videoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('mcRoot') pageRef?: ElementRef<HTMLElement>;

  readonly config = LOYA_MORNING_CLUB_CONFIG;
  readonly offer = LOYA_OFFER;
  readonly copy = LOYA_COPY;
  readonly page = LOYA_COPY.page;
  readonly branches = LOYA_BRANCHES;
  readonly pillars = LOYA_PILLARS.map(p => ({ pillar: p, from: pillarFromPrice(p) }));
  readonly familyMenus = LOYA_FAMILY_MENUS;
  readonly extras = LOYA_SWEET_EXTRAS;
  readonly upgrades = LOYA_UPGRADES;
  readonly privileges = LOYA_PRIVILEGES;
  readonly privilegesNote = LOYA_PRIVILEGES_NOTE;
  readonly week = LOYA_WEEK;
  readonly steps = LOYA_STEPS;
  readonly rules = LOYA_RULES;
  readonly printedNote = LOYA_PRINTED_CARD_NOTE;
  /** 0 = Sunday, matching LOYA_WEEK order. */
  readonly today = new Date().getDay();

  /** Quick-nav chips (shown on mobile only). The weekly calendar belongs to "privileges". */
  readonly sections = [
    { id: 'offers', label: this.page.jumpOffers },
    { id: 'privileges', label: this.page.jumpPrivileges },
    { id: 'card', label: this.page.jumpCard },
    { id: 'rules', label: this.page.jumpRules },
  ];
  activeSection = '';

  activeTab: LoyaPillarId = 'morning';
  familyBranch: LoyaBranch['id'] = 'hadayek';
  showExtras = false;
  showUpgrades = false;

  private destroy$ = new Subject<void>();
  private observer?: IntersectionObserver;
  private videoObserver?: IntersectionObserver;
  private scrollTimers: ReturnType<typeof setTimeout>[] = [];

  constructor(
    public languageService: LanguageService,
    private route: ActivatedRoute,
    private seo: SeoService,
    private zone: NgZone
  ) {}

  ngOnInit(): void {
    this.languageService.languageChanged$.pipe(takeUntil(this.destroy$)).subscribe(lang => {
      const l = lang === 'ar' ? 'ar' : 'en';
      this.seo.updateTitleAndDescription(
        LOYA_COPY.seoTitle[l],
        LOYA_COPY.seoDescription[l]
      );
    });

    this.route.fragment
      .pipe(takeUntil(this.destroy$))
      .subscribe(fragment => this.openFragment(fragment));
  }

  ngAfterViewInit(): void {
    this.observeReveals();
    this.observeVideo();
    this.zone.runOutsideAngular(() => {
      window.addEventListener('scroll', this.onScroll, { passive: true });
      window.addEventListener('resize', this.onSpyResize, { passive: true });
      this.cacheSpyMetrics();
      window.setTimeout(() => this.cacheSpyMetrics(), 400);
    });
  }

  // ---------------------------------------------------------------- scroll-spy (mobile quick-nav)

  private spyFrame = 0;
  private spyLine = 206;
  private sectionTops: { id: string; top: number }[] = [];

  private cacheSpyMetrics(): void {
    const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--app-header-height')) || 86;
    this.spyLine = header + 120;
    this.sectionTops = SECTION_IDS.map((id) => {
      const el = document.getElementById(id);
      return { id, top: el ? el.getBoundingClientRect().top + window.scrollY : Number.POSITIVE_INFINITY };
    });
  }

  private onSpyResize = (): void => this.cacheSpyMetrics();

  private onScroll = (): void => {
    if (this.spyFrame) return;
    this.spyFrame = requestAnimationFrame(() => {
      this.spyFrame = 0;
      const y = window.scrollY + this.spyLine;
      let current = '';
      for (const section of this.sectionTops) {
        if (section.top <= y) current = section.id;
      }
      // #week is not a chip of its own: while reading it, "privileges" stays highlighted
      if (current !== this.activeSection) this.zone.run(() => (this.activeSection = current));
    });
  };

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    window.removeEventListener('scroll', this.onScroll);
    window.removeEventListener('resize', this.onSpyResize);
    if (this.spyFrame) cancelAnimationFrame(this.spyFrame);
    this.observer?.disconnect();
    this.videoObserver?.disconnect();
    this.videoRef?.nativeElement.pause();
    this.clearScrollTimers();
  }

  get activePillar(): LoyaPillar {
    return this.pillars.find(p => p.pillar.id === this.activeTab)!.pillar;
  }

  get activeFamilyMenu() {
    return this.familyMenus.find(m => m.branchId === this.familyBranch) ?? this.familyMenus[0];
  }

  selectTab(id: LoyaPillarId): void {
    this.activeTab = id;
  }

  /** Arrow-key navigation across tabs (WAI-ARIA tabs pattern). */
  onTabKey(ev: KeyboardEvent, index: number): void {
    const last = this.pillars.length - 1;
    let next = index;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') next = index === last ? 0 : index + 1;
    else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') next = index === 0 ? last : index - 1;
    else if (ev.key === 'Home') next = 0;
    else if (ev.key === 'End') next = last;
    else return;
    ev.preventDefault();
    // In RTL the visual order is mirrored, so mirror the arrows too.
    if (document.documentElement.dir === 'rtl' && (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft')) {
      next = ev.key === 'ArrowRight' ? (index === 0 ? last : index - 1) : index === last ? 0 : index + 1;
    }
    this.selectTab(this.pillars[next].pillar.id);
    setTimeout(() => document.getElementById('mc-tab-' + this.pillars[next].pillar.id)?.focus());
  }

  jump(id: string): void {
    this.scrollToId(id);
  }

  trackById(_: number, item: { pillar: LoyaPillar }): string {
    return item.pillar.id;
  }

  // ---------------------------------------------------------------- fragments

  /** `#family-friday` etc. open the matching tab and scroll to the offers; `#rules`, `#card`… scroll to their section. */
  private openFragment(fragment: string | null): void {
    this.clearScrollTimers();
    if (!fragment) return;

    const pillarId = (Object.keys(LOYA_PILLAR_FRAGMENTS) as LoyaPillarId[]).find(
      id => LOYA_PILLAR_FRAGMENTS[id] === fragment
    );
    let target = fragment;
    if (pillarId) {
      this.activeTab = pillarId;
      target = 'offers';
    } else if (!SECTION_IDS.includes(fragment)) {
      return;
    }

    // The page fades in (route transition) and images load after: retry while it settles.
    [250, 700, 1300].forEach(ms =>
      this.scrollTimers.push(setTimeout(() => this.scrollToId(target), ms))
    );
  }

  private scrollToId(id: string): void {
    const el = document.getElementById(id);
    if (!el) return;
    const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--app-header-height')) || 86;
    // on mobile the sticky quick-nav (~52px) also sits under the header
    const stickyBar = window.innerWidth <= 768 ? 78 : 0;
    const top = el.getBoundingClientRect().top + window.scrollY - header - 28 - stickyBar;
    window.scrollTo({ top: Math.max(0, top), behavior: this.prefersReduced() ? 'auto' : 'smooth' });
  }

  private clearScrollTimers(): void {
    this.scrollTimers.forEach(clearTimeout);
    this.scrollTimers = [];
  }

  // ---------------------------------------------------------------- motion

  private observeReveals(): void {
    const host = this.pageRef?.nativeElement;
    if (!host) return;
    const nodes = Array.from(host.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (typeof IntersectionObserver === 'undefined' || this.prefersReduced()) {
      nodes.forEach(n => n.classList.add('is-in'));
      return;
    }
    this.zone.runOutsideAngular(() => {
      this.observer = new IntersectionObserver(
        entries => {
          entries.forEach(e => {
            if (e.isIntersecting) {
              e.target.classList.add('is-in');
              this.observer?.unobserve(e.target);
            }
          });
        },
        { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
      );
      nodes.forEach(n => this.observer!.observe(n));
    });
  }

  /**
   * The preview video is already trimmed to the glossy front of the card (the first seconds of
   * the original footage show a real QR code / card ID and are never shipped). It is muted,
   * loops, and only plays while on screen.
   */
  private observeVideo(): void {
    const video = this.videoRef?.nativeElement;
    if (!video) return;
    video.muted = true;
    video.defaultMuted = true;
    if (this.prefersReduced()) {
      video.removeAttribute('autoplay');
      video.pause();
      return;
    }
    if (typeof IntersectionObserver === 'undefined') return;
    this.zone.runOutsideAngular(() => {
      this.videoObserver = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) video.play().catch(() => {});
          else video.pause();
        },
        { threshold: 0.25 }
      );
      this.videoObserver.observe(video);
    });
  }

  private prefersReduced(): boolean {
    return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
}
