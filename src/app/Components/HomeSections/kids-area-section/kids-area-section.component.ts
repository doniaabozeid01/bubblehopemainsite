import { Component } from '@angular/core';
import { LanguageService } from '../../../services/language.service';
import { LOYA_KIDS_CALLOUT, LOYA_MORNING_CLUB_CONFIG } from '../../../data/loya-morning-club.data';

@Component({
  selector: 'app-kids-area-section',
  templateUrl: './kids-area-section.component.html',
  styleUrls: ['./kids-area-section.component.scss']
})
export class KidsAreaSectionComponent {
  readonly loya = LOYA_MORNING_CLUB_CONFIG;
  readonly callout = LOYA_KIDS_CALLOUT;

  constructor(public languageService: LanguageService) {}
}
