import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslateModule } from '@ngx-translate/core';
import {
  APP_STORE_URL,
  PLAY_STORE_URL,
  StorePlatform,
  detectStorePlatform
} from 'src/app/config/store-links';

/**
 * The one "download the app" button used by every app announcement.
 * One button, no menu: it checks the device and links straight to the matching store
 * (iPhone / iPad / Mac -> App Store, Android / Windows / everything else -> Google Play).
 */
@Component({
  selector: 'app-store-button',
  standalone: true,
  imports: [CommonModule, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './store-button.component.html',
  styleUrls: ['./store-button.component.scss']
})
export class StoreButtonComponent {
  /** `solid` = orange gradient (for light backgrounds), `light` = white (for orange/dark backgrounds). */
  @Input() variant: 'solid' | 'light' = 'solid';
  /** `sm` = compact one-line pill (announcement strip). */
  @Input() size: 'md' | 'sm' = 'md';
  /** Override the store links (e.g. a different app). Defaults to Bubble Hope. */
  @Input() iosUrl = APP_STORE_URL;
  @Input() androidUrl = PLAY_STORE_URL;
  /** Fires on click; the link itself still opens normally in a new tab. */
  @Output() storeClick = new EventEmitter<MouseEvent>();

  readonly platform: StorePlatform = detectStorePlatform();

  get url(): string {
    return this.platform === 'ios' ? this.iosUrl : this.androidUrl;
  }

  get storeName(): string {
    return this.platform === 'ios' ? 'App Store' : 'Google Play';
  }

  get icon(): string {
    return this.platform === 'ios' ? 'assets/apple.png' : 'assets/google_play1-removebg-preview.png';
  }
}
