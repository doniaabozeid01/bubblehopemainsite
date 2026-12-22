import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewChild
} from '@angular/core';
import { LOYA_MARQUEE, LOYA_MORNING_CLUB_CONFIG } from '../../data/loya-morning-club.data';

const CLOSED_KEY = 'bh-announce-closed';
/** Marquee speed in pixels per second. */
const SPEED_PX_S = 55;

/**
 * Thin strip above the navbar with a slowly scrolling announcement.
 * It sits in the normal page flow, so it scrolls away with the page while the (fixed) navbar
 * slides up to the top of the screen; `--announce-offset` tells the navbar how far down it is.
 */
@Component({
  selector: 'app-announcement-bar',
  templateUrl: './announcement-bar.component.html',
  styleUrls: ['./announcement-bar.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AnnouncementBarComponent implements AfterViewInit, OnDestroy {
  trackByIndex = (index: number): number => index;

  @ViewChild('bar') barRef?: ElementRef<HTMLElement>;
  @ViewChild('group') groupRef?: ElementRef<HTMLElement>;

  closed = this.wasClosed();
  /** Message keys under `announce.*`; `app` also shows the download button, `xmas` is the festive link. */
  readonly items = this.buildItems();
  readonly loyaText = LOYA_MARQUEE;

  /** `loya` is the Morning Club link; it is only included while the campaign is enabled. */
  private buildItems(): string[] {
    const once = ['xmas', ...(LOYA_MORNING_CLUB_CONFIG.enabled ? ['loya'] : []), 'app', 'order', 'points', 'offers'];
    return [...once, ...once];
  }

  private frame = 0;
  private barHeight = 0;
  private resizeObs?: ResizeObserver;

  constructor(private zone: NgZone) {}

  get isRtl(): boolean {
    return document.documentElement.dir === 'rtl';
  }

  get lang(): string {
    return this.isRtl ? 'ar' : 'en';
  }

  ngAfterViewInit(): void {
    if (this.closed) return this.setOffset(0);

    this.zone.runOutsideAngular(() => {
      window.addEventListener('scroll', this.onScroll, { passive: true });
      window.addEventListener('resize', this.onResize, { passive: true });
      document.addEventListener('visibilitychange', this.onVisibility);
      if (typeof ResizeObserver !== 'undefined' && this.groupRef) {
        this.resizeObs = new ResizeObserver(() => this.updateSpeed());
        this.resizeObs.observe(this.groupRef.nativeElement);
      }
      this.cacheHeight();
      this.update();
      this.updateSpeed();
    });
  }

  close(): void {
    this.closed = true;
    try {
      sessionStorage.setItem(CLOSED_KEY, '1');
    } catch {}
    this.teardown();
    this.setOffset(0);
  }

  ngOnDestroy(): void {
    this.teardown();
    this.setOffset(0);
  }

  private onScroll = (): void => this.schedule();
  private onResize = (): void => {
    this.cacheHeight();
    this.schedule();
    this.updateSpeed();
  };
  private onVisibility = (): void => {
    if (!document.hidden) this.schedule();
  };

  private schedule(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.update();
    });
  }

  /** The navbar starts below the strip and rides up with the page until it reaches the top. */
  private cacheHeight(): void {
    this.barHeight = this.barRef?.nativeElement.offsetHeight ?? 0;
  }

  private update(): void {
    const height = this.barHeight;
    this.setOffset(Math.max(0, Math.min(height, height - window.scrollY)));
  }

  /** Keep the scroll speed constant no matter how long the messages are. */
  private updateSpeed(): void {
    const group = this.groupRef?.nativeElement;
    if (!group) return;
    const width = group.scrollWidth;
    if (width > 0) group.parentElement?.style.setProperty('--ab-duration', `${width / SPEED_PX_S}s`);
  }

  private setOffset(px: number): void {
    document.documentElement.style.setProperty('--announce-offset', `${px}px`);
  }

  private teardown(): void {
    window.removeEventListener('scroll', this.onScroll);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.resizeObs?.disconnect();
    this.resizeObs = undefined;
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private wasClosed(): boolean {
    try {
      return sessionStorage.getItem(CLOSED_KEY) === '1';
    } catch {
      return false;
    }
  }
}
