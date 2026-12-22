import {
  AfterViewInit,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  OnInit,
  ViewChild
} from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import gsap from 'gsap';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';

/** Horizontal slices the panel is cut into. More rows = smoother liquid edge. */
const ROWS = 320;
/** How deep the wavy edge cuts into the panel, as a share of its width. */
const CUT = 0.4;
/** Share of the timeline spent on per-row delay (higher = longer, more stretched tongues). */
const STAGGER = 0.42;
/** Brand cream the picture melts into while the panel is moving (the reference art fades too). */
const FOAM = '255, 251, 245';
const FOAM_MAX = 0.62;
const SWAP_SECONDS = 1.2;
/** Timeline progress where the new form starts fading in. */
const FORM_SHOWS_AT = 0.72;
const FORM_FADE_OUT_MS = 300;
const DESKTOP_MIN = 992;

type AuthMode = 'login' | 'register' | null;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const easeInOutCubic = (x: number): number =>
  x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

@Component({
  selector: 'app-auth-layout',
  templateUrl: './auth-layout.component.html',
  styleUrls: ['./auth-layout.component.scss']
})
export class AuthLayoutComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('panel') panel?: ElementRef<HTMLElement>;
  @ViewChild('reel') reel?: ElementRef<HTMLVideoElement>;
  @ViewChild('canvas') canvas?: ElementRef<HTMLCanvasElement>;

  showWave = false;
  isRegister = false;
  formHidden = false;

  private sub?: Subscription;
  private tween?: gsap.core.Tween;
  private timers: number[] = [];
  private mode: AuthMode = null;
  private busy = false;
  private shifts = this.rowOffsets();

  constructor(
    private router: Router,
    private host: ElementRef<HTMLElement>,
    private zone: NgZone
  ) {}

  ngOnInit(): void {
    document.documentElement.classList.add('auth-bleed');
    this.readRoute();
    this.sub = this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(() => this.onNavigated());
  }

  ngAfterViewInit(): void {
    this.host.nativeElement.addEventListener('click', this.onClickCapture, true);
    this.zone.runOutsideAngular(() => {
      window.addEventListener('resize', this.onResize, { passive: true });
    });
    this.applyRest();
  }

  ngOnDestroy(): void {
    this.host.nativeElement.removeEventListener('click', this.onClickCapture, true);
    window.removeEventListener('resize', this.onResize);
    this.tween?.kill();
    this.timers.forEach((id) => window.clearTimeout(id));
    this.sub?.unsubscribe();
    document.documentElement.classList.remove('auth-bleed');
  }

  private onResize = (): void => {
    this.zone.run(() => this.handleResize());
  };

  private handleResize(): void {
    if (this.tween) {
      this.tween.kill();
      this.tween = undefined;
      this.busy = false;
      this.formHidden = false;
      this.shifts = this.rowOffsets();
    }
    this.applyRest();
  }

  /**
   * Login <-> Register links first fade the form out, then navigate, so the
   * panel can slide across an empty card (like the reference).
   */
  private onClickCapture = (event: MouseEvent): void => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (this.busy || !this.canAnimate()) return;

    const anchor = (event.target as HTMLElement | null)?.closest('a[href]') as HTMLAnchorElement | null;
    if (!anchor) return;
    const href = anchor.getAttribute('href') || '';
    const target: AuthMode = href.startsWith('/auth/register')
      ? 'register'
      : href.startsWith('/auth/login')
        ? 'login'
        : null;
    if (!target || target === this.mode) return;

    event.preventDefault();
    event.stopPropagation();
    this.busy = true;
    this.formHidden = true;
    this.later(() => {
      this.router.navigateByUrl(href).then((ok) => {
        if (!ok) {
          this.formHidden = false;
          this.busy = false;
        }
      });
    }, FORM_FADE_OUT_MS);
  };

  private later(fn: () => void, ms: number): void {
    this.timers.push(window.setTimeout(fn, ms));
  }

  private canAnimate(): boolean {
    return (
      this.showWave &&
      window.innerWidth >= DESKTOP_MIN &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  private readRoute(): void {
    const url = this.router.url;
    if (url.includes('/auth/register')) this.mode = 'register';
    else if (url.includes('/auth/login')) this.mode = 'login';
    else this.mode = null;
    this.showWave = this.mode !== null;
    this.isRegister = this.mode === 'register';
  }

  private onNavigated(): void {
    const previous = this.mode;
    this.readRoute();
    const swapped = !!previous && !!this.mode && previous !== this.mode;

    if (swapped && this.canAnimate()) {
      this.formHidden = true;
      this.busy = true;
      const fromRight = this.isOnRight(previous as AuthMode);
      const toRight = this.isOnRight(this.mode);
      // wait one tick so the new form is rendered (still invisible) first
      this.later(() => this.swap(fromRight, toRight), 0);
      return;
    }

    if (swapped) this.shifts = this.rowOffsets();
    this.formHidden = false;
    this.busy = false;
    this.later(() => this.applyRest(), 0);
  }

  /** Physical side of the panel: login on the inline-end, register on the inline-start. */
  private isOnRight(mode: AuthMode): boolean {
    const rtl = document.documentElement.dir === 'rtl';
    return (mode === 'login') !== rtl;
  }

  /**
   * Same idea as the reference rowOffsets(): two sine waves with random phases,
   * normalised to 0..1, so neighbouring rows move together and the edge bends.
   */
  private rowOffsets(): number[] {
    const a = Math.random() * Math.PI * 2;
    const b = Math.random() * Math.PI * 2;
    const raw = Array.from({ length: ROWS }, (_, i) => {
      const t = i / (ROWS - 1);
      return 0.65 + Math.sin(a + t * Math.PI * 2 * 1.6) * 0.35 + Math.sin(b + t * Math.PI * 2 * 2.1);
    });
    const lo = Math.min(...raw);
    const hi = Math.max(...raw);
    return raw.map((v) => (hi === lo ? 0.5 : (v - lo) / (hi - lo)));
  }

  private restClip(onRight: boolean, shifts: number[]): string {
    const last = shifts.length - 1;
    const points = shifts.map((shift, index) => {
      const y = (index / last) * 100;
      const cut = shift * CUT * 100;
      return `${(onRight ? cut : 100 - cut).toFixed(2)}% ${y.toFixed(2)}%`;
    });
    return onRight
      ? `polygon(${points.join(', ')}, 100% 100%, 100% 0%)`
      : `polygon(0% 0%, ${points.join(', ')}, 0% 100%)`;
  }

  /** Static state: real <video> clipped with the wavy edge. Phones get the full-screen video. */
  private applyRest(): void {
    const panel = this.panel?.nativeElement;
    const video = this.reel?.nativeElement;
    const canvas = this.canvas?.nativeElement;
    if (!panel || !this.mode) return;

    if (canvas) canvas.style.display = 'none';
    panel.style.visibility = 'visible';

    if (video) {
      video.muted = true;
      if (video.paused) video.play().catch(() => {});
    }

    if (window.innerWidth < DESKTOP_MIN) {
      panel.style.transform = '';
      panel.style.clipPath = '';
      return;
    }

    const liquid = panel.parentElement as HTMLElement;
    const onRight = this.isOnRight(this.mode);
    const x = onRight ? liquid.clientWidth - panel.offsetWidth : 0;
    panel.style.transform = `translate3d(${x}px, 0, 0)`;
    panel.style.clipPath = this.restClip(onRight, this.shifts);
  }

  private snap(): void {
    this.shifts = this.rowOffsets();
    this.formHidden = false;
    this.busy = false;
    this.applyRest();
  }

  /**
   * The wave: the panel is drawn on a canvas as many thin rows. Every row travels
   * from one side to the other on its own delay, so the edge stretches into
   * tongues and snaps back instead of the panel sliding as one block.
   */
  private swap(fromRight: boolean, toRight: boolean): void {
    const panel = this.panel?.nativeElement;
    const canvas = this.canvas?.nativeElement;
    const video = this.reel?.nativeElement;
    const ctx = canvas?.getContext('2d');
    if (!panel || !canvas || !video || !ctx || fromRight === toRight || video.readyState < 2) {
      this.snap();
      return;
    }

    const liquid = panel.parentElement as HTMLElement;
    const vw = liquid.clientWidth;
    const vh = liquid.clientHeight;
    const width = panel.offsetWidth;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const from = this.shifts.slice();
    const to = this.rowOffsets();
    const x0 = fromRight ? vw - width : 0;
    const x1 = toRight ? vw - width : 0;
    const movingRight = x1 > x0;
    const rowH = vh / ROWS;

    // object-fit: cover math, so the canvas frame matches the <video> exactly
    const scale = Math.max(width / video.videoWidth, vh / video.videoHeight);
    const srcX = (video.videoWidth - width / scale) / 2;
    const srcY = (video.videoHeight - vh / scale) / 2;

    const draw = (t: number): void => {
      ctx.clearRect(0, 0, vw, vh);
      for (let i = 0; i < ROWS; i++) {
        const p = easeInOutCubic(clamp01((t - to[i] * STAGGER) / (1 - STAGGER)));
        const x = x0 + (x1 - x0) * p;
        const oldCut = from[i] * CUT * width * (1 - p);
        const newCut = to[i] * CUT * width * p;
        const leftCut = movingRight ? newCut : oldCut;
        const rightCut = movingRight ? oldCut : newCut;
        const w = width - leftCut - rightCut;
        if (w <= 0) continue;
        const y = i * rowH;
        const h = Math.min(rowH + 1, vh - y);
        ctx.drawImage(
          video,
          srcX + leftCut / scale,
          srcY + y / scale,
          w / scale,
          h / scale,
          x + leftCut,
          y,
          w,
          h
        );
      }
      const foam = Math.sin(Math.PI * clamp01(t)) * FOAM_MAX;
      if (foam > 0.01) {
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = `rgba(${FOAM}, ${foam.toFixed(3)})`;
        ctx.fillRect(0, 0, vw, vh);
        ctx.globalCompositeOperation = 'source-over';
      }
    };

    draw(0);
    canvas.style.display = 'block';
    panel.style.visibility = 'hidden';

    const state = { t: 0 };
    let shown = false;
    this.tween?.kill();
    this.zone.runOutsideAngular(() => {
      this.tween = gsap.to(state, {
        t: 1,
        duration: SWAP_SECONDS,
        ease: 'none',
        onUpdate: () => {
          draw(state.t);
          if (!shown && state.t >= FORM_SHOWS_AT) {
            shown = true;
            this.zone.run(() => (this.formHidden = false));
          }
        },
        onComplete: () => {
          this.tween = undefined;
          this.zone.run(() => {
            this.shifts = to;
            this.formHidden = false;
            this.busy = false;
            this.applyRest();
          });
        }
      });
    });
  }
}
