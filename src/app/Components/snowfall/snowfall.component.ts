import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, ViewChild } from '@angular/core';

const STORAGE_KEY = 'bh-snow';

type Flake = {
  x: number;
  y: number;
  size: number; // px on screen
  speed: number; // px/s
  sway: number; // px amplitude
  swaySpeed: number;
  phase: number;
  alpha: number;
  rot: number;
  spin: number;
  sprite: HTMLCanvasElement;
  /** Bigger flakes sit "closer" and react more to the pointer. */
  depth: number;
};

/**
 * Site-wide snowfall. One fixed canvas under every modal, drawer and dropdown (z-index 45),
 * never intercepting a click. Each flake is a white core with a cool icy halo so it stays
 * visible on the dark Christmas hero and on the white/cream sections below it.
 * All drawing runs outside Angular's zone; the loop stops while the tab is hidden.
 */
@Component({
  selector: 'app-snowfall',
  templateUrl: './snowfall.component.html',
  styleUrls: ['./snowfall.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SnowfallComponent implements AfterViewInit, OnDestroy {
  @ViewChild('canvas', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;

  readonly reducedMotion =
    typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  /** Visitor preference (persisted). */
  enabled = this.readPreference();

  private ctx!: CanvasRenderingContext2D;
  private flakes: Flake[] = [];
  private sprites: { crystal: HTMLCanvasElement[] } = { crystal: [] };
  private w = 0;
  private h = 0;
  private dpr = 1;
  private raf = 0;
  private last = 0;
  private time = 0;
  private wind = 0;
  private windTarget = 0;

  constructor(private zone: NgZone) {}

  ngAfterViewInit(): void {
    if (this.reducedMotion) return;
    const canvas = this.canvasRef.nativeElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    this.ctx = ctx;

    this.zone.runOutsideAngular(() => {
      this.buildSprites();
      this.resize();
      window.addEventListener('resize', this.onResize, { passive: true });
      if (!window.matchMedia('(pointer: coarse)').matches) {
        window.addEventListener('mousemove', this.onMouse, { passive: true });
      }
      document.addEventListener('visibilitychange', this.onVisibility);
      if (this.enabled) this.start();
    });
  }

  ngOnDestroy(): void {
    this.stop();
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('mousemove', this.onMouse);
    document.removeEventListener('visibilitychange', this.onVisibility);
  }

  toggle(): void {
    this.enabled = !this.enabled;
    try {
      localStorage.setItem(STORAGE_KEY, this.enabled ? 'on' : 'off');
    } catch {}
    this.zone.runOutsideAngular(() => {
      if (this.enabled) this.start();
      else {
        this.stop();
        this.ctx?.clearRect(0, 0, this.w, this.h);
      }
    });
  }

  // ---------------------------------------------------------------------------------------------

  private readPreference(): boolean {
    try {
      return localStorage.getItem(STORAGE_KEY) !== 'off';
    } catch {
      return true;
    }
  }

  private start(): void {
    if (this.raf || document.hidden) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private stop(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private onVisibility = (): void => {
    if (document.hidden) this.stop();
    else if (this.enabled) this.start();
  };

  private onMouse = (e: MouseEvent): void => {
    // Gentle push away from the pointer's side of the screen
    this.windTarget = (e.clientX / Math.max(1, this.w) - 0.5) * 70;
  };

  private onResize = (): void => {
    const before = this.flakes.length;
    this.resize();
    if (before !== this.flakes.length) this.populate();
  };

  private count(): number {
    return window.innerWidth < 768 ? 22 : 55;
  }

  private resize(): void {
    const canvas = this.canvasRef.nativeElement;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    canvas.width = Math.round(this.w * this.dpr);
    canvas.height = Math.round(this.h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (!this.flakes.length) this.populate();
  }

  private populate(): void {
    const n = this.count();
    this.flakes = Array.from({ length: n }, () => this.spawn(true));
  }

  private spawn(anywhere: boolean): Flake {
    const r = Math.random;
    // Snowflake crystals only (no round dots), many sizes: lots of small, some medium, a few big
    const t = r();
    const base = t < 0.5 ? 7 + r() * 4 : t < 0.85 ? 11 + r() * 6 : 17 + r() * 6;
    // Phones: smaller flakes so they never sit over buttons and text like blobs
    const size = this.w < 768 ? base * 0.6 : base;
    // Small flakes use the chunkier sprites so their arms stay visible
    const pool = base < 12 ? this.sprites.crystal.slice(2) : this.sprites.crystal.slice(0, 2);
    return {
      x: r() * this.w,
      y: anywhere ? r() * this.h : -size - r() * 40,
      size,
      speed: 22 + size * 3.2 + r() * 22,
      sway: 8 + r() * 26,
      swaySpeed: 0.4 + r() * 0.9,
      phase: r() * Math.PI * 2,
      alpha: 0.65 + r() * 0.35,
      rot: r() * Math.PI,
      spin: (r() - 0.5) * 0.8,
      sprite: pool[Math.floor(r() * pool.length)],
      depth: size / 23,
    };
  }

  private frame = (now: number): void => {
    const dt = Math.min(0.033, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    this.wind += (this.windTarget - this.wind) * Math.min(1, dt * 1.5);

    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);

    for (let i = 0; i < this.flakes.length; i++) {
      const f = this.flakes[i];
      f.y += f.speed * dt;
      f.x += this.wind * (0.4 + f.depth) * dt;
      f.rot += f.spin * dt;
      const sx = f.x + Math.sin(this.time * f.swaySpeed + f.phase) * f.sway;

      if (f.y > this.h + f.size || sx < -40 || sx > this.w + 40) {
        this.flakes[i] = this.spawn(false);
        if (sx < -40) this.flakes[i].x = this.w + 20;
        else if (sx > this.w + 40) this.flakes[i].x = -20;
        continue;
      }

      const s = f.size;
      ctx.globalAlpha = f.alpha;
      if (f.sprite === undefined) continue;
      // Sprites carry their own padding for the halo, so scale the whole canvas
      const pad = s * 0.55;
      const d = s + pad * 2;
      ctx.save();
      ctx.translate(sx, f.y);
      ctx.rotate(f.rot);
      ctx.drawImage(f.sprite, -d / 2, -d / 2, d, d);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    this.raf = requestAnimationFrame(this.frame);
  };

  /**
   * Pre-render each flake shape once (shadowBlur is too slow to run per flake per frame).
   * Layout of every sprite: the shape occupies the middle 1/(1+2*0.55) of the canvas, the rest
   * is padding for the icy halo, matching the `pad` maths in `frame`.
   */
  private buildSprites(): void {
    const SIZE = 64;
    const core = SIZE / (1 + 2 * 0.55); // ≈ 30px shape inside a 64px canvas
    const mk = (draw: (c: CanvasRenderingContext2D) => void) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = SIZE;
      const c = cv.getContext('2d')!;
      c.translate(SIZE / 2, SIZE / 2);
      draw(c);
      return cv;
    };
    const halo = (c: CanvasRenderingContext2D, blur: number, a = 0.55) => {
      c.shadowColor = `rgba(110, 168, 220, ${a})`;
      c.shadowBlur = blur;
    };

    // Six-arm snowflake crystals with side branches. Indexes 0-1 are delicate (large flakes),
    // 2-3 have thicker arms so the small flakes stay readable.
    const variants: { arm: number; line: number; branch: number }[] = [
      { arm: 0.5, line: 2.4, branch: 0.28 },
      { arm: 0.42, line: 2.2, branch: 0.34 },
      { arm: 0.5, line: 3.6, branch: 0.3 },
      { arm: 0.45, line: 3.4, branch: 0.36 },
    ];
    for (const { arm, line, branch } of variants) {
      this.sprites.crystal.push(
        mk((c) => {
          halo(c, 4, 0.6);
          c.strokeStyle = 'rgba(255,255,255,1)';
          c.lineCap = 'round';
          c.lineWidth = line;
          const R = core / 2;
          for (let i = 0; i < 6; i++) {
            c.save();
            c.rotate((i * Math.PI) / 3);
            c.beginPath();
            c.moveTo(0, 0);
            c.lineTo(0, -R);
            c.moveTo(0, -R * arm * 1.4);
            c.lineTo(R * branch, -R * (arm * 1.4 + branch));
            c.moveTo(0, -R * arm * 1.4);
            c.lineTo(-R * branch, -R * (arm * 1.4 + branch));
            c.stroke();
            c.restore();
          }
          c.shadowBlur = 0;
          c.fillStyle = 'rgba(255,255,255,1)';
          c.beginPath();
          c.arc(0, 0, line * 0.9, 0, Math.PI * 2);
          c.fill();
        })
      );
    }
  }
}
