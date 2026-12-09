import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewChild
} from '@angular/core';
import {
  RABEHNI_APP_STORE_URL,
  RABEHNI_PLAY_STORE_URL,
  RABEHNI_WEB_URL
} from 'src/app/config/store-links';

@Component({
  selector: 'app-rabahni-section',
  templateUrl: './rabahni-section.component.html',
  styleUrls: ['./rabahni-section.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RabahniSectionComponent implements AfterViewInit, OnDestroy {
  @ViewChild('root', { static: true }) root!: ElementRef<HTMLElement>;

  readonly iosUrl = RABEHNI_APP_STORE_URL;
  readonly androidUrl = RABEHNI_PLAY_STORE_URL;
  readonly webUrl = RABEHNI_WEB_URL;

  private observer?: IntersectionObserver;

  constructor(private zone: NgZone) {}

  ngAfterViewInit(): void {
    const el = this.root.nativeElement;
    if (typeof IntersectionObserver === 'undefined') {
      el.classList.add('is-in');
      return;
    }
    // Pure DOM class toggle: keep it outside Angular so scrolling never triggers change detection.
    this.zone.runOutsideAngular(() => {
      this.observer = new IntersectionObserver(
        entries => {
          if (entries.some(e => e.isIntersecting)) {
            el.classList.add('is-in');
            this.observer?.disconnect();
          }
        },
        { threshold: 0.15 }
      );
      this.observer.observe(el);
    });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }
}
