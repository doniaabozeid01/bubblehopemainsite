import { Pipe, PipeTransform } from '@angular/core';
import { Bi } from '../data/loya-morning-club.data';

/** Picks the current language from a bilingual `{ ar, en }` value: `{{ item.name | bi: lang }}`. */
@Pipe({ name: 'bi' })
export class BiPipe implements PipeTransform {
  transform(value: Bi | null | undefined, lang: string | null): string {
    if (!value) return '';
    return lang === 'ar' ? value.ar : value.en;
  }
}
