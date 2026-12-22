import { Injectable, NgZone } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import gsap from 'gsap';

const SECTION_SELECTOR = [
  'app-hero-banner',
  'app-christmas-hero',
  'app-loya-morning-club-section',
  'app-main-categories',
  'app-rabahni-section',
  'app-anytime-clock',
  'app-image-carousel',
  'app-best-sellers',
  'app-recipe-motion',
  'app-mobile-advertise',
  'app-materials-section',
  'app-kids-area-section',
  'app-bubble-events-section',
  'app-trainning',
  'app-contact',
  'app-announcement-bar',
  'app-footer',
  'app-launch-campaign',
  'app-advertise-carousel',
  'app-kids-area',
  'app-bubble-events',
  'app-morning-club',
  'app-about',
].join(',');

/**
 * Pauses off-screen CSS animation and <video> playback, and freezes motion while
 * the tab is hidden. On-screen appearance stays the same; the compositor simply
 * stops work the visitor cannot see.
 */
@Injectable({ providedIn: 'root' })
export class ViewportMotionService {
  private started = false;
  private sectionObs?: IntersectionObserver;
  private videoObs?: IntersectionObserver;
  private scanTimer = 0;
  private readonly seenSections = new WeakSet<Element>();
  private readonly seenVideos = new WeakSet<HTMLVideoElement>();
  private readonly videoWanted = new WeakMap<HTMLVideoElement, boolean>();

  constructor(private zone: NgZone, private router: Router) {}

  start(): void {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;

    this.zone.runOutsideAngular(() => {
      // Keep GSAP's ticker rAF outside Angular so tweens never dirty-check the app.
      gsap.ticker.lagSmoothing(500, 33);
      gsap.to({}, { duration: 0.001 });

      document.addEventListener('visibilitychange', this.onVisibility);
      this.onVisibility();

      if (typeof IntersectionObserver !== 'undefined') {
        this.sectionObs = new IntersectionObserver(this.onSection, {
          root: null,
          rootMargin: '64px 0px',
          threshold: 0,
        });
        this.videoObs = new IntersectionObserver(this.onVideo, {
          root: null,
          rootMargin: '32px 0px',
          threshold: 0.01,
        });
      }

      this.scan();
      window.setTimeout(() => this.scan(), 300);
      window.setTimeout(() => this.scan(), 1200);
      this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
        this.scheduleScan();
      });
    });
  }

  private scheduleScan(): void {
    if (this.scanTimer) return;
    this.scanTimer = window.setTimeout(() => {
      this.scanTimer = 0;
      this.scan();
    }, 80);
  }

  private scan(): void {
    document.querySelectorAll(SECTION_SELECTOR).forEach((el) => {
      if (this.seenSections.has(el)) return;
      this.seenSections.add(el);
      this.sectionObs?.observe(el);
    });

    document.querySelectorAll('video').forEach((node) => {
      const video = node as HTMLVideoElement;
      if (this.seenVideos.has(video)) return;
      this.seenVideos.add(video);
      this.videoWanted.set(video, video.autoplay || !video.paused);
      this.videoObs?.observe(video);
    });
  }

  private onSection = (entries: IntersectionObserverEntry[]): void => {
    for (const entry of entries) {
      entry.target.classList.toggle('bh-offscreen', !entry.isIntersecting);
    }
  };

  private onVideo = (entries: IntersectionObserverEntry[]): void => {
    for (const entry of entries) {
      const video = entry.target as HTMLVideoElement;
      if (entry.isIntersecting) this.videoWanted.set(video, true);
      this.syncVideo(video, entry.isIntersecting);
    }
  };

  private onVisibility = (): void => {
    const hidden = document.hidden;
    document.documentElement.classList.toggle('bh-tab-hidden', hidden);
    if (hidden) gsap.globalTimeline.pause();
    else gsap.globalTimeline.resume();

    document.querySelectorAll('video').forEach((node) => {
      this.syncVideo(node as HTMLVideoElement, this.isVideoOnScreen(node as HTMLVideoElement));
    });
  };

  private isVideoOnScreen(video: HTMLVideoElement): boolean {
    const r = video.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
  }

  private syncVideo(video: HTMLVideoElement, intersecting: boolean): void {
    if (document.hidden || !intersecting || !this.isPlayable(video)) {
      if (!video.paused) video.pause();
      return;
    }
    if (this.videoWanted.get(video) !== false && (video.autoplay || video.hasAttribute('autoplay'))) {
      video.play().catch(() => {});
    }
  }

  private isPlayable(video: HTMLVideoElement): boolean {
    if (video.closest('[hidden], [aria-hidden="true"]')) return false;
    const style = getComputedStyle(video);
    return style.display !== 'none' && style.visibility !== 'hidden';
  }
}
