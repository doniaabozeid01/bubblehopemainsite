import {
  AfterViewInit,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewChild
} from '@angular/core';
import { LanguageService } from 'src/app/services/language.service';
import {
  LOYA_BRANCHES,
  LOYA_COPY,
  LOYA_MORNING_CLUB_CONFIG,
  LOYA_OFFER,
  LOYA_PILLARS,
  LOYA_PILLAR_FRAGMENTS,
  pillarFromPrice
} from 'src/app/data/loya-morning-club.data';

/**
 * Homepage promo for the Loya Morning Club card. Sits right after the hero (Scoop Cookies slide)
 * and before the menu categories. All copy and prices come from loya-morning-club.data.ts.
 */
@Component({
  selector: 'app-loya-morning-club-section',
  templateUrl: './loya-morning-club-section.component.html',
  styleUrls: ['./loya-morning-club-section.component.scss']
})
export class LoyaMorningClubSectionComponent implements AfterViewInit, OnDestroy {
  trackByIndex = (index: number): number => index;

  @ViewChild('root') rootRef?: ElementRef<HTMLElement>;
  @ViewChild('tilt') tiltRef?: ElementRef<HTMLElement>;

  readonly config = LOYA_MORNING_CLUB_CONFIG;
  readonly offer = LOYA_OFFER;
  readonly copy = LOYA_COPY;
  readonly branches = LOYA_BRANCHES;
  readonly pillars = LOYA_PILLARS.map(p => ({
    pillar: p,
    from: pillarFromPrice(p),
    fragment: LOYA_PILLAR_FRAGMENTS[p.id]
  }));

  private observer?: IntersectionObserver;
  private frame = 0;
  private tiltRect: DOMRect | null = null;

  constructor(public languageService: LanguageService, private zone: NgZone) {}

  ngAfterViewInit(): void {
    const root = this.rootRef?.nativeElement;
    if (!root) return;
    if (typeof IntersectionObserver === 'undefined') {
      root.classList.add('is-in');
      return;
    }
    // Class toggle only: keep it out of Angular so scrolling never triggers change detection.
    this.zone.runOutsideAngular(() => {
      this.observer = new IntersectionObserver(
        entries => {
          if (entries.some(e => e.isIntersecting)) {
            root.classList.add('is-in');
            this.observer?.disconnect();
          }
        },
        { threshold: 0.15 }
      );
      this.observer.observe(root);
    });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    if (this.frame) cancelAnimationFrame(this.frame);
  }

  /** Subtle 3D hover tilt for the card mockup (mouse / pen only, never on touch). */
  onTilt(ev: PointerEvent): void {
    if (ev.pointerType === 'touch') return;
    const el = this.tiltRef?.nativeElement;
    if (!el || this.frame) return;
    const rect = this.tiltRect ?? (this.tiltRect = el.getBoundingClientRect());
    const x = (ev.clientX - rect.left) / rect.width - 0.5;
    const y = (ev.clientY - rect.top) / rect.height - 0.5;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      el.style.setProperty('--ry', `${(x * 12).toFixed(2)}deg`);
      el.style.setProperty('--rx', `${(-y * 10).toFixed(2)}deg`);
    });
  }

  resetTilt(): void {
    const el = this.tiltRef?.nativeElement;
    if (!el) return;
    this.tiltRect = null;
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--rx', '0deg');
  }
}
