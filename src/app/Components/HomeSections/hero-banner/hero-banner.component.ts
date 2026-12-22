import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  OnInit,
  ViewChild,
} from '@angular/core';
import gsap from 'gsap';
import { Subscription } from 'rxjs';
import { ApiService } from 'src/app/services/api.service';
import { BranchService } from 'src/app/services/branch.service';
import { LanguageService } from 'src/app/services/language.service';
import { isLaunchCampaignVisible } from '../launch-campaign/launch-campaign.config';
import { AdvertisementDto, HeroAdSlide } from './hero-banner.model';

type HeroCup = { src: string; alt: string; slot: string };
type FocusProduct = { src: string; label: string; labelAr: string };

const CLOUD = 'https://res.cloudinary.com/dvo2qoi4s/image/upload';
const cup = (path: string, alt: string) => ({ src: `${CLOUD}/${path}`, alt });
const focus = (path: string, label: string, labelAr: string): FocusProduct => ({
  src: `${CLOUD}/${path}`,
  label,
  labelAr,
});

const SLOTS = ['back-left', 'back-right', 'mid-left', 'mid-right', 'front'] as const;

@Component({
  selector: 'app-hero-banner',
  templateUrl: './hero-banner.component.html',
  styleUrls: ['./hero-banner.component.scss'],
})
export class HeroBannerComponent implements OnInit, AfterViewInit, OnDestroy {
  trackByIndex = (index: number): number => index;

  @ViewChild('heroRoot', { static: true }) heroRoot!: ElementRef<HTMLElement>;

  drinkImage = `${CLOUD}/v1772444895/categories/a6yylqur6ifgnlx9mp02.png`;
  readonly promoImage = '/assets/Untitled-1 (4).png';
  readonly appPhoneImage = '/assets/9 1.png';
  readonly appLogo = '/assets/Group 73.png';
  /**
   * Coded app-download hero slide — kept in code but hidden.
   * Set to `true` when you want it visible in the carousel.
   */
  readonly showAppSlide = true;

  /** Christmas specials showcase — the first slide of the hero carousel. */
  readonly showXmasSlide = true;

  /** New-product launch (Scoop Cookies), shown between the brand slides and the API ads. */
  readonly showLaunchSlide = isLaunchCampaignVisible();

  /** Coded HOPE20 / 20% off slide — replaces the flat Discounts API creative. */
  readonly showOfferSlide = true;
  readonly offerCode = 'HOPE20';
  offerDrinkIndex = 0;
  offerCopied = false;
  private offerCopyTimer?: ReturnType<typeof setTimeout>;
  private offerTimer?: ReturnType<typeof setInterval>;

  offerCopy = {
    useCode: 'Use code',
    off: 'to enjoy 20% off',
    flavorTag: "Today's sip",
    flavorNote: 'Tropical · layered · loud',
    hint: 'Fresh tropical layers — limited drop',
    cta: 'Grab the deal',
    copied: 'Copied!',
    copy: 'Copy code',
  };

  /** Per-branch hero cups — different look for each store. */
  chillDrinks: HeroCup[] = [];
  focusProducts: FocusProduct[] = [];

  /**
   * Branch packs:
   * 2 Hadayek Al-Ahram — tropical fruit
   * 3 Fuel Up — coffee & frappe energy
   * 5 Zeweil — matcha & signature
   */
  private readonly branchCupPacks: Record<number, { src: string; alt: string }[]> = {
    2: [
      cup('v1772444696/categories/szquqljudeihvjfp2unq.png', 'Taro milk tea'),
      cup('v1772445356/categories/zszfyegnznz5ezpcaoln.png', 'Lemon green tea'),
      cup('v1772444816/categories/g8j6nmccogirfsqtn3eo.png', 'Strawberry latte boba'),
      cup('v1772445376/categories/f9rqgamglpnfuo4t1cud.png', 'Green lemon mojito'),
      cup('v1772445265/categories/kotlzcxxdrsu8fqzipyd.png', 'Mango colada boba'),
    ],
    3: [
      cup('v1772531237/categories/yksyjixsllozws5pmij4.png', 'Iced americano'),
      cup('v1772444653/categories/cgfjbbg8r7ms5n3wtx34.png', 'Vanilla frappe'),
      cup('v1772445400/categories/vybbx6tzm7etzyjrjnny.png', 'Chocolate frappe'),
      cup('v1772531362/categories/f1dyunwqg9cmcqldy3wq.png', 'Iced mocha'),
      cup('v1772445503/categories/ub3a9izosm7utzcvnlzq.png', 'Brown sugar latte boba'),
    ],
    5: [
      cup('v1772444671/categories/x3xlemrbgw24umdzxqot.png', 'Thai milk tea'),
      cup('v1772445287/categories/rxzlusq6cn6tczdwhlkc.png', 'Lychee mojito'),
      cup('v1772445309/categories/hwggjyyy3azfxtfg1b5x.png', 'Lotus frappe'),
      cup('v1772445329/categories/xurvmewaspoh2wdvwt8p.png', 'Hawaii vibes'),
      cup('v1772444986/categories/i2jysbf2nfntm2we75el.png', 'Matcha strawberry boba'),
    ],
  };

  private readonly defaultCupPack = [
    cup('v1772531539/categories/qqtzq47gt4xmfiyfux0p.png', 'Iced white mocha'),
    cup('v1772445242/categories/cyakiekalpj1rqmogxqc.png', 'Mango black tea'),
    cup('v1772445769/categories/ppbug6qihbsmyfw6zf9s.png', 'Brown sugar milk boba'),
    cup('v1772531394/categories/c0gflykeaqkhfgqkgufz.png', 'Iced salted caramel latte'),
    cup('v1772444895/categories/a6yylqur6ifgnlx9mp02.png', 'Mix berries mojito'),
  ];

  private readonly branchFocusPacks: Record<number, FocusProduct[]> = {
    2: [
      focus('v1772445265/categories/kotlzcxxdrsu8fqzipyd.png', 'Mango Colada', 'مانجو كولادا'),
      focus('v1772444696/categories/szquqljudeihvjfp2unq.png', 'Taro Milk Tea', 'تارو ميلك تي'),
      focus('v1772444816/categories/g8j6nmccogirfsqtn3eo.png', 'Strawberry Latte', 'فراولة لاتيه'),
      focus('v1772445376/categories/f9rqgamglpnfuo4t1cud.png', 'Green Lemon', 'جرين ليمون'),
      focus('v1772445356/categories/zszfyegnznz5ezpcaoln.png', 'Lemon Green Tea', 'شاي ليمون أخضر'),
    ],
    3: [
      focus('v1772445503/categories/ub3a9izosm7utzcvnlzq.png', 'Brown Sugar Latte', 'براون شوجر لاتيه'),
      focus('v1772531362/categories/f1dyunwqg9cmcqldy3wq.png', 'Iced Mocha', 'آيسد موكا'),
      focus('v1772445400/categories/vybbx6tzm7etzyjrjnny.png', 'Chocolate Frappe', 'شوكولاتة فرابيه'),
      focus('v1772444653/categories/cgfjbbg8r7ms5n3wtx34.png', 'Vanilla Frappe', 'فانيلا فرابيه'),
      focus('v1772531237/categories/yksyjixsllozws5pmij4.png', 'Iced Americano', 'آيسد أمريكانو'),
    ],
    5: [
      focus('v1772444986/categories/i2jysbf2nfntm2we75el.png', 'Matcha Strawberry', 'ماتشا فراولة'),
      focus('v1772444671/categories/x3xlemrbgw24umdzxqot.png', 'Thai Milk Tea', 'شاي تايلاندي'),
      focus('v1772445309/categories/hwggjyyy3azfxtfg1b5x.png', 'Lotus Frappe', 'لوتس فرابيه'),
      focus('v1772445329/categories/xurvmewaspoh2wdvwt8p.png', 'Hawaii Vibes', 'هاواي فايبس'),
      focus('v1772445009/categories/pbwyere0xxw9agj99s9k.png', 'Matcha Mango', 'ماتشا مانجو'),
    ],
  };

  private readonly defaultFocusPack: FocusProduct[] = [
    focus('v1772444895/categories/a6yylqur6ifgnlx9mp02.png', 'Mix Berries', 'مكس بيريز'),
    focus('v1772445078/categories/aqz3lbb06tle9fnclol9.png', 'Matcha Latte', 'ماتشا لاتيه'),
    focus('v1772444609/categories/z1g1g18lmcbqeffqduzv.png', 'Brown Sugar', 'براون شوجر'),
    focus('v1772444875/categories/tnnt8qxl1ok02yq2gynl.png', 'Peach Black Tea', 'شاي خوخ'),
    focus('v1772445242/categories/cyakiekalpj1rqmogxqc.png', 'Mango Black Tea', 'مانجو بلاك تي'),
  ];

  focusIndex = 0;

  /** Slide colour + giant background word for each flavour (first matching rule wins). */
  private readonly flavorThemes: { test: RegExp; a: string; b: string; word: string; wordAr: string }[] = [
    { test: /matcha/i, a: '#7fb83a', b: '#d9efb6', word: 'Matcha', wordAr: 'ماتشا' },
    { test: /strawberry/i, a: '#ff5c8a', b: '#ffd3e0', word: 'Strawberry', wordAr: 'فراولة' },
    { test: /taro/i, a: '#9b7bd8', b: '#e3d8f7', word: 'Taro', wordAr: 'تارو' },
    { test: /berr/i, a: '#6f5fe0', b: '#d9d3fa', word: 'Berries', wordAr: 'توت' },
    { test: /hawaii/i, a: '#ffae1a', b: '#ffe9a8', word: 'Tropical', wordAr: 'استوائي' },
    { test: /mango/i, a: '#ffb21e', b: '#ffe7a6', word: 'Mango', wordAr: 'مانجو' },
    { test: /lemon/i, a: '#a9d12e', b: '#eef7b4', word: 'Lemon', wordAr: 'ليمون' },
    { test: /peach/i, a: '#ff9a76', b: '#ffdccd', word: 'Peach', wordAr: 'خوخ' },
    { test: /thai/i, a: '#ff8a2b', b: '#ffd9b3', word: 'Thai Tea', wordAr: 'شاي تايلاندي' },
    { test: /brown\s*sugar/i, a: '#b8733a', b: '#f0d4b0', word: 'Caramel', wordAr: 'كراميل' },
    { test: /mocha|chocolate/i, a: '#8a5238', b: '#e8cdbb', word: 'Chocolate', wordAr: 'شوكولاتة' },
    { test: /americano|coffee/i, a: '#6e4a33', b: '#e4d0c1', word: 'Coffee', wordAr: 'قهوة' },
    { test: /vanilla/i, a: '#e6bd72', b: '#fbeacb', word: 'Vanilla', wordAr: 'فانيلا' },
    { test: /lotus/i, a: '#c98a4b', b: '#f3dcc0', word: 'Lotus', wordAr: 'لوتس' },
  ];
  private readonly defaultFlavorTheme = { a: '#f47524', b: '#c8ebf1', word: 'Bubble', wordAr: 'بابل' };

  themeFor(p: { label: string }): { a: string; b: string; word: string; wordAr: string } {
    return this.flavorThemes.find((t) => t.test.test(p.label)) || this.defaultFlavorTheme;
  }

  get focusTheme(): { a: string; b: string; word: string; wordAr: string } {
    const p = this.focusProducts[this.focusIndex];
    return p ? this.themeFor(p) : this.defaultFlavorTheme;
  }

  get focusWord(): string {
    const t = this.focusTheme;
    return this.isArabic() ? t.wordAr : t.word;
  }

  focusCopy = {
    brand: 'Bubble Hope',
    eyebrow: 'Ultimate taste',
    title1: 'Pick',
    title2: 'your pour',
    subtitle: 'Spin the drop — every cup hits different.',
    cta: 'Explore menu',
    order: 'Order now',
  };

  appCopy = {
    ticker: 'DOWNLOAD APP',
    watermark: "BURSTIN' TASTES, POPPIN' DELIGHT!",
    line1: 'Download the',
    accent1: 'App',
    line2: 'and get',
    accent2: '20%',
    line3: 'Off',
    subtitle: 'Order ahead, earn rewards, and unlock exclusive offers.',
    storeSmall: 'Download on the',
    storeApple: 'App Store',
    playSmall: 'Get it on',
    playGoogle: 'Google Play',
  };

  /** 0 = chill, 1 = promo, 2 = focus, (3 = app, 4 = offer), (launch), then API ads */
  activeIndex = 0;
  adSlides: HeroAdSlide[] = [];

  chillCopy = {
    brand: 'Bubble Hope',
    eyebrow: 'Iced · Layered · Loud',
    title1: 'Mood',
    title2: 'Loaded',
    subtitle: 'Matcha over mango. Soft foam. Zero rush.',
    cta: 'Sip this',
  };

  promoCopy = {
    brand: 'Bubble Hope',
    eyebrow: "Burstin' bites · Poppin' delight",
    title1: "Burstin'",
    title2: 'Bubble',
    title3: 'Delight',
    subtitle: 'Sip, smile & enjoy the fun — fresh cups made for every moment.',
    order: 'Order Now',
    menu: 'View Menu',
  };

  private gsapCtx?: gsap.Context;
  private autoTimer?: ReturnType<typeof setInterval>;
  private focusTimer?: ReturnType<typeof setInterval>;
  private langSub?: { unsubscribe: () => void };
  private adsSub?: { unsubscribe: () => void };
  private branchSub?: Subscription;
  private swipeStartX: number | null = null;
  private swipeStartY: number | null = null;
  private inView = true;
  private observer?: IntersectionObserver;
  private readonly onVisibility = (): void => {
    if (document.hidden) {
      this.stopAutoplay();
      this.stopFocusSpin();
      this.stopOfferSpin();
    } else if (this.inView) {
      this.startAutoplay();
      if (this.is('focus')) this.startFocusSpin();
      if (this.is('offer')) this.startOfferSpin();
    }
  };
  private readonly onResize = (): void => {
    if (this.is('focus')) this.layoutFocus(false);
  };

  constructor(
    private api: ApiService,
    private branchService: BranchService,
    public languageService: LanguageService,
    private ngZone: NgZone,
    private cdr: ChangeDetectorRef
  ) {
    this.applyBranchPack(this.branchService.getCurrentBranch() ?? 2);
  }

  /**
   * Coded slides in display order: Christmas specials, chill, focus, (app), (offer), (launch).
   * API ads follow. Every index below is derived from this list.
   */
  private get brandKeys(): string[] {
    const keys: string[] = [];
    if (this.showXmasSlide) keys.push('xmas');
    keys.push('chill', 'focus');
    if (this.showAppSlide) keys.push('app');
    if (this.showOfferSlide) keys.push('offer');
    if (this.showLaunchSlide) keys.push('launch');
    return keys;
  }

  /** Is the slide with this key the one on screen? */
  is(key: string): boolean {
    return this.brandKeys[this.activeIndex] === key;
  }

  private indexOfKey(key: string): number {
    return this.brandKeys.indexOf(key);
  }

  get brandSlideCount(): number {
    return this.brandKeys.length;
  }

  get xmasSlideIndex(): number {
    return this.indexOfKey('xmas');
  }

  get chillSlideIndex(): number {
    return this.indexOfKey('chill');
  }

  get focusSlideIndex(): number {
    return this.indexOfKey('focus');
  }

  get offerSlideIndex(): number {
    return this.indexOfKey('offer');
  }

  get appSlideIndex(): number {
    return this.indexOfKey('app');
  }

  get offerDrinks(): FocusProduct[] {
    return this.focusProducts.length ? this.focusProducts : this.defaultFocusPack;
  }

  get offerDrink(): FocusProduct {
    const list = this.offerDrinks;
    return list[this.offerDrinkIndex] || list[0];
  }

  /** Colours of the drink currently on the offer slide (see flavorThemes). */
  get offerTheme(): { a: string; b: string; word: string; wordAr: string } {
    return this.offerDrink ? this.themeFor(this.offerDrink) : this.defaultFlavorTheme;
  }

  get offerDrinkImage(): string {
    return this.offerDrink?.src || '';
  }

  get offerDrinkName(): string {
    if (!this.offerDrink) return '';
    return this.isArabic() ? this.offerDrink.labelAr : this.offerDrink.label;
  }

  get launchSlideIndex(): number {
    return this.indexOfKey('launch');
  }

  get adSlideOffset(): number {
    return this.brandSlideCount;
  }

  get slideCount(): number {
    return this.adSlideOffset + this.adSlides.length;
  }

  get dotIndexes(): number[] {
    return Array.from({ length: this.slideCount }, (_, i) => i);
  }

  trackById = (_: number, s: HeroAdSlide) => s.id;

  ngOnInit(): void {
    this.syncCopy(this.isArabic() ? 'ar' : 'en');
    this.langSub = this.languageService.languageChanged$.subscribe((lang) => {
      this.syncCopy(lang);
      this.cdr.detectChanges();
    });

    this.branchSub = this.branchService.currentBranch$.subscribe((id) => {
      if (!id) return;
      this.applyBranchPack(id);
      this.cdr.detectChanges();
      if (this.is('chill') || this.is('focus')) {
        setTimeout(() => this.playIntro(), 40);
      }
      if (this.is('focus')) {
        setTimeout(() => this.layoutFocus(true), 80);
      }
    });

    this.adsSub = this.api.GetAllAdvertisements().subscribe({
      next: (res) => {
        this.adSlides = this.mapAds(this.unwrapAds(res));
        if (this.activeIndex >= this.slideCount) this.activeIndex = 0;
        this.cdr.detectChanges();
        this.startAutoplay();
      },
      error: () => undefined,
    });
  }

  private applyBranchPack(branchId: number): void {
    const cups = this.branchCupPacks[branchId] || this.defaultCupPack;
    this.chillDrinks = cups.map((d, i) => ({
      ...d,
      slot: SLOTS[i] || 'front',
    }));
    this.focusProducts = this.branchFocusPacks[branchId] || this.defaultFocusPack;
    this.focusIndex = Math.floor(this.focusProducts.length / 2);
    this.offerDrinkIndex = 0;
    this.drinkImage = this.chillDrinks[this.chillDrinks.length - 1]?.src || this.drinkImage;
  }

  ngAfterViewInit(): void {
    this.startAutoplay();
    setTimeout(() => this.playIntro(), 80);
    this.ngZone.runOutsideAngular(() => {
      window.addEventListener('resize', this.onResize, { passive: true });
      document.addEventListener('visibilitychange', this.onVisibility);
      if (typeof IntersectionObserver !== 'undefined') {
        this.observer = new IntersectionObserver(
          ([entry]) => {
            this.inView = !!entry?.isIntersecting;
            if (!this.inView || document.hidden) {
              this.stopAutoplay();
              this.stopFocusSpin();
              this.stopOfferSpin();
            } else {
              this.startAutoplay();
              if (this.is('focus')) this.startFocusSpin();
              if (this.is('offer')) this.startOfferSpin();
            }
          },
          { threshold: 0.08 }
        );
        this.observer.observe(this.heroRoot.nativeElement);
      }
    });
  }

  ngOnDestroy(): void {
    this.langSub?.unsubscribe();
    this.adsSub?.unsubscribe();
    this.branchSub?.unsubscribe();
    if (this.offerCopyTimer) clearTimeout(this.offerCopyTimer);
    this.stopAutoplay();
    this.stopFocusSpin();
    this.stopOfferSpin();
    this.gsapCtx?.revert();
    this.observer?.disconnect();
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
  }

  copyOfferCode(): void {
    const code = this.offerCode;
    const done = () => {
      this.offerCopied = true;
      this.cdr.detectChanges();
      if (this.offerCopyTimer) clearTimeout(this.offerCopyTimer);
      this.offerCopyTimer = setTimeout(() => {
        this.offerCopied = false;
        this.cdr.detectChanges();
      }, 1800);
    };

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).then(done).catch(() => done());
    } else {
      done();
    }
  }

  goTo(index: number): void {
    const clamped = Math.max(0, Math.min(index, this.slideCount - 1));
    if (clamped === this.activeIndex) return;
    this.activeIndex = clamped;
    this.cdr.detectChanges();
    if (clamped < this.brandSlideCount) setTimeout(() => this.playIntro(), 40);
    if (clamped === this.focusSlideIndex) {
      this.startFocusSpin();
      setTimeout(() => this.layoutFocus(true), 80);
    } else {
      this.stopFocusSpin();
    }
    if (this.showOfferSlide && clamped === this.offerSlideIndex) {
      this.startOfferSpin();
    } else {
      this.stopOfferSpin();
    }
    this.startAutoplay();
  }

  nextOfferDrink(): void {
    const n = this.offerDrinks.length;
    if (n < 2) return;
    this.offerDrinkIndex = (this.offerDrinkIndex + 1) % n;
    this.cdr.detectChanges();
  }

  next(): void {
    this.goTo((this.activeIndex + 1) % this.slideCount);
  }

  prev(): void {
    this.goTo((this.activeIndex - 1 + this.slideCount) % this.slideCount);
  }

  onSwipeStart(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('a, button, input, textarea, select, label')) {
      this.swipeStartX = null;
      this.swipeStartY = null;
      return;
    }
    this.swipeStartX = event.clientX;
    this.swipeStartY = event.clientY;
  }

  onSwipeEnd(event: PointerEvent): void {
    if (this.swipeStartX == null || this.swipeStartY == null) return;
    const dx = event.clientX - this.swipeStartX;
    const dy = event.clientY - this.swipeStartY;
    this.swipeStartX = null;
    this.swipeStartY = null;

    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.15) return;

    const rtl = this.isArabic();
    const goNext = rtl ? dx > 0 : dx < 0;
    if (goNext) this.next();
    else this.prev();
  }

  onSwipeCancel(): void {
    this.swipeStartX = null;
    this.swipeStartY = null;
  }

  setFocus(index: number): void {
    if (index === this.focusIndex) return;
    this.focusIndex = index;
    this.layoutFocus(true);
    this.startFocusSpin();
  }

  focusLabel(p: { label: string; labelAr: string }): string {
    return this.isArabic() ? p.labelAr : p.label;
  }

  /** Signed circular distance from focused card. */
  focusDelta(i: number): number {
    const n = this.focusProducts.length;
    let d = i - this.focusIndex;
    if (d > n / 2) d -= n;
    if (d < -n / 2) d += n;
    return d;
  }

  private isArabic(lang?: string): boolean {
    return (
      (lang || '').startsWith('ar') ||
      document.documentElement.dir === 'rtl' ||
      (document.documentElement.lang || '').startsWith('ar')
    );
  }

  private syncCopy(lang?: string): void {
    if (this.isArabic(lang)) {
      this.chillCopy = {
        brand: 'Bubble Hope',
        eyebrow: 'بارد · طبقات · مود عالي',
        title1: 'المود',
        title2: 'جاهز',
        subtitle: 'ماتشا فوق مانجو. فوم ناعم. من غير استعجال.',
        cta: 'ارشف دي',
      };
      this.promoCopy = {
        brand: 'Bubble Hope',
        eyebrow: 'رشفات مبهجة · نكهات بتفرقع',
        title1: "Burstin'",
        title2: 'Bubble',
        title3: 'Delight',
        subtitle: 'ارشف، ابتسم، واستمتع — أكواب فريش لكل لحظة.',
        order: 'اطلب الآن',
        menu: 'شوف المنيو',
      };
      this.focusCopy = {
        brand: 'Bubble Hope',
        eyebrow: 'الطعم الأقوى',
        title1: 'اختار',
        title2: 'رشفتك',
        subtitle: 'لفّ على الدروب — كل كوباية مود مختلف.',
        cta: 'شوف المنيو',
        order: 'اطلب الآن',
      };
      this.appCopy = {
        ticker: 'حمّل التطبيق',
        watermark: 'نكهات بتفرقع · رشفات مبهجة!',
        line1: 'حمّل',
        accent1: 'التطبيق',
        line2: 'واحصل على',
        accent2: '20%',
        line3: 'خصم',
        subtitle: 'اطلب مقدمًا، اجمع نقاط، وافتح عروض حصرية.',
        storeSmall: 'متاح على',
        storeApple: 'App Store',
        playSmall: 'حمّله من',
        playGoogle: 'Google Play',
      };
      this.offerCopy = {
        useCode: 'استخدم الكود',
        off: 'واستمتع بخصم 20%',
        flavorTag: 'رشفة النهاردة',
        flavorNote: 'استوائي · طبقات · مود عالي',
        hint: 'طبقات استوائية فريش — عرض محدود',
        cta: 'خد العرض',
        copied: 'تم النسخ!',
        copy: 'انسخ الكود',
      };
    } else {
      this.chillCopy = {
        brand: 'Bubble Hope',
        eyebrow: 'Iced · Layered · Loud',
        title1: 'Mood',
        title2: 'Loaded',
        subtitle: 'Matcha over mango. Soft foam. Zero rush.',
        cta: 'Sip this',
      };
      this.promoCopy = {
        brand: 'Bubble Hope',
        eyebrow: "Burstin' bites · Poppin' delight",
        title1: "Burstin'",
        title2: 'Bubble',
        title3: 'Delight',
        subtitle: 'Sip, smile & enjoy the fun — fresh cups made for every moment.',
        order: 'Order Now',
        menu: 'View Menu',
      };
      this.focusCopy = {
        brand: 'Bubble Hope',
        eyebrow: 'Ultimate taste',
        title1: 'Pick',
        title2: 'your pour',
        subtitle: 'Spin the drop — every cup hits different.',
        cta: 'Explore menu',
        order: 'Order now',
      };
      this.appCopy = {
        ticker: 'DOWNLOAD APP',
        watermark: "BURSTIN' TASTES, POPPIN' DELIGHT!",
        line1: 'Download the',
        accent1: 'App',
        line2: 'and get',
        accent2: '20%',
        line3: 'Off',
        subtitle: 'Order ahead, earn rewards, and unlock exclusive offers.',
        storeSmall: 'Download on the',
        storeApple: 'App Store',
        playSmall: 'Get it on',
        playGoogle: 'Google Play',
      };
      this.offerCopy = {
        useCode: 'Use code',
        off: 'to enjoy 20% off',
        flavorTag: "Today's sip",
        flavorNote: 'Tropical · layered · loud',
        hint: 'Fresh tropical layers — limited drop',
        cta: 'Grab the deal',
        copied: 'Copied!',
        copy: 'Copy code',
      };
    }
  }

  private unwrapAds(res: any): AdvertisementDto[] {
    if (!res) return [];
    if (Array.isArray(res)) return res;
    if (Array.isArray(res.value)) return res.value;
    if (Array.isArray(res.data)) return res.data;
    if (Array.isArray(res.result)) return res.result;
    return [];
  }

  private mapAds(list: AdvertisementDto[]): HeroAdSlide[] {
    const isAr = this.isArabic();
    return (list || [])
      .filter((x) => !!(x && (x.imageUrl || x.url || x.image)))
      .filter((x) => {
        // Hide flat creatives replaced by coded slides (app + HOPE20 offer)
        const id = String(x.id ?? '');
        if (id === '6' || id === '4') return false;
        const t = `${x.title || ''} ${x.titleAr || ''} ${x.imageUrl || x.url || x.image || ''}`.toLowerCase();
        if (/ca50aancjdky0ri6r563|hope\s*20|use.?code/i.test(t)) return false;
        return !/(download|تحميل|20\s*%|app.?store|google.?play|get.?it.?on)/i.test(t);
      })
      .map((x, i) => ({
        id: `ad-${x.id ?? i}`,
        image: (x.imageUrl || x.url || x.image) as string,
        imageAlt: (isAr ? x.titleAr || x.title : x.title || x.titleAr) || 'Offer',
        href: `/advertisementProducts/${x.id}`,
      }));
  }

  private startAutoplay(): void {
    this.stopAutoplay();
    if (this.slideCount < 2) return;
    // Stay longer on the focus showcase and the launch deck
    // (the Christmas slide has its own 7s drink rotation, so give it two or three drinks)
    const ms = this.is('launch') ? 24000 : this.is('xmas') ? 18000 : this.is('focus') ? 12000 : 6500;
    this.ngZone.runOutsideAngular(() => {
      this.autoTimer = setInterval(() => {
        if (!this.inView || document.hidden) return;
        this.ngZone.run(() => this.next());
      }, ms);
    });
  }

  private stopAutoplay(): void {
    if (this.autoTimer) {
      clearInterval(this.autoTimer);
      this.autoTimer = undefined;
    }
  }

  private startFocusSpin(): void {
    this.stopFocusSpin();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const isMobile = window.matchMedia('(max-width: 767.98px)').matches;
    this.ngZone.runOutsideAngular(() => {
      this.focusTimer = setInterval(() => {
        if (!this.inView || document.hidden) return;
        this.ngZone.run(() => {
          this.focusIndex = (this.focusIndex + 1) % this.focusProducts.length;
          this.layoutFocus(true);
          this.cdr.detectChanges();
        });
      }, isMobile ? 1800 : 2200);
    });
  }

  private stopFocusSpin(): void {
    if (this.focusTimer) {
      clearInterval(this.focusTimer);
      this.focusTimer = undefined;
    }
  }

  private startOfferSpin(): void {
    this.stopOfferSpin();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (this.offerDrinks.length < 2) return;
    this.ngZone.runOutsideAngular(() => {
      this.offerTimer = setInterval(() => {
        if (!this.inView || document.hidden) return;
        this.ngZone.run(() => this.nextOfferDrink());
      }, 2800);
    });
  }

  private stopOfferSpin(): void {
    if (this.offerTimer) {
      clearInterval(this.offerTimer);
      this.offerTimer = undefined;
    }
  }

  /**
   * Focus Slider — floating full cups (no card frame).
   * On mobile, exaggerate scale / arc / dim so the "spin" reads clearly.
   */
  private layoutFocus(animate: boolean): void {
    const root = this.heroRoot?.nativeElement;
    if (!root) return;
    const stage = root.querySelector('.focus__stage') as HTMLElement | null;
    const cups = root.querySelectorAll<HTMLElement>('.focus__cup');
    const glow = root.querySelector('.focus__glow') as HTMLElement | null;
    if (!stage || !cups.length) return;

    const isMobile = window.matchMedia('(max-width: 767.98px)').matches;
    const w = stage.clientWidth || 1;
    const cupW = Math.min(w * (isMobile ? 0.3 : 0.26), isMobile ? 124 : 190);
    const step = cupW * (isMobile ? 1.36 : 1.28);
    const zig = cupW * (isMobile ? 0.28 : 0.2);
    const centerScale = isMobile ? 1.28 : 1.42;
    const sideScale = isMobile ? 0.55 : 0.82;
    const farScale = isMobile ? 0.36 : 0.55;
    const maxVisible = isMobile ? 2 : 1;

    this.ngZone.runOutsideAngular(() => {
      if (glow && animate && isMobile) {
        gsap.fromTo(
          glow,
          { scale: 0.82, opacity: 0.55 },
          { scale: 1, opacity: 1, duration: 0.7, ease: 'power2.out' }
        );
      }

      cups.forEach((cup, i) => {
        const d = this.focusDelta(i);
        const abs = Math.abs(d);
        const visible = abs <= maxVisible;
        const ySign = d === 0 ? 0 : d < 0 ? -1 : 1;
        const isCenter = abs === 0;
        const isSide = abs === 1;

        const props: gsap.TweenVars = {
          x: d * step,
          y: isCenter ? 0 : ySign * zig + (isMobile && isSide ? 10 : 0),
          xPercent: -50,
          yPercent: -50,
          scale: isCenter ? centerScale : isSide ? sideScale : farScale,
          opacity: !visible ? 0 : isCenter ? 1 : isSide ? (isMobile ? 0.68 : 0.92) : 0.28,
          zIndex: isCenter ? 40 : isSide ? 20 : 8,
          rotate: isCenter ? 0 : d * (isMobile ? 12 : 5),
          filter: isCenter
            ? 'brightness(1.06)'
            : isSide
              ? 'brightness(0.72) saturate(0.85)'
              : 'brightness(0.5) saturate(0.7)',
          pointerEvents: visible && abs <= 1 ? 'auto' : 'none',
          duration: animate ? (isMobile ? 0.8 : 0.65) : 0,
          ease: animate ? (isMobile ? 'back.out(1.55)' : 'power3.out') : 'none',
        };

        if (animate) gsap.to(cup, props);
        else gsap.set(cup, props);
      });
    });
  }

  private playIntro(): void {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    if (this.is('focus')) {
      this.layoutFocus(false);
      this.startFocusSpin();
      return;
    }

    const selector = this.is('chill')
      ? '.chill.is-active'
      : this.is('offer')
        ? '.offer.is-active'
        : this.is('app')
          ? '.app.is-active'
          : null;
    if (!selector) return;

    const slide = this.heroRoot.nativeElement.querySelector(selector) as HTMLElement | null;
    if (!slide) return;

    this.ngZone.runOutsideAngular(() => {
      this.gsapCtx?.revert();
      this.gsapCtx = gsap.context(() => {
        if (this.showOfferSlide && this.activeIndex === this.offerSlideIndex) {
          this.startOfferSpin();
          gsap.set(
            ['.offer__kicker', '.offer__code', '.offer__off', '.offer__actions', '.offer__flavor', '.offer__drink'],
            { clearProps: 'all', opacity: 1 }
          );
          const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
          tl.from('.offer__kicker', { y: 18, duration: 0.4, clearProps: 'transform' })
            .from('.offer__code', { y: 22, scale: 0.96, duration: 0.5, clearProps: 'transform' }, '-=0.15')
            .from('.offer__off', { y: 14, duration: 0.35, clearProps: 'transform' }, '-=0.2')
            .from('.offer__actions > *', { y: 12, duration: 0.35, stagger: 0.06, clearProps: 'transform' }, '-=0.15')
            .from('.offer__drink', { y: 28, scale: 0.92, duration: 0.7, clearProps: 'transform' }, '-=0.45')
            .from('.offer__flavor', { opacity: 0, y: 12, duration: 0.45 }, '-=0.4');
          return;
        }

        if (this.showAppSlide && this.activeIndex === this.appSlideIndex) {
          gsap.set(
            ['.app__title-word', '.app__subtitle', '.app__cta', '.app__phone', '.app__badge', '.app__orb'],
            { clearProps: 'all', opacity: 1 }
          );
          const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
          tl.from('.app__title-word', { y: 28, duration: 0.55, stagger: 0.05, clearProps: 'transform' })
            .from('.app__subtitle', { y: 12, duration: 0.35, clearProps: 'transform' }, '-=0.2')
            .from('.app__cta', { y: 12, duration: 0.35, clearProps: 'transform' }, '-=0.18')
            .from('.app__phone', { y: 24, scale: 0.94, duration: 0.75, clearProps: 'transform' }, '-=0.45')
            .from('.app__badge', { scale: 0.6, duration: 0.45, clearProps: 'transform' }, '-=0.4')
            .from('.app__orb', { scale: 0.5, duration: 0.5, stagger: 0.06, clearProps: 'transform' }, '-=0.45');
          return;
        }

        const targets =
          this.is('chill')
            ? [
                '.chill__brand',
                '.chill__eyebrow',
                '.chill__title-line',
                '.chill__subtitle',
                '.chill__cta',
                '.chill__cup',
              ]
            : [
                '.promo__brand',
                '.promo__eyebrow',
                '.promo__title-line',
                '.promo__subtitle',
                '.promo__cta',
                '.promo__img',
              ];

        gsap.set(targets, { clearProps: 'all', opacity: 1 });
        const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

        if (this.is('chill')) {
          tl.from('.chill__brand', { y: 16, duration: 0.4, clearProps: 'transform' })
            .from('.chill__eyebrow', { y: 12, duration: 0.35, clearProps: 'transform' }, '-=0.2')
            .from(
              '.chill__title-line',
              { y: 28, duration: 0.55, stagger: 0.08, clearProps: 'transform' },
              '-=0.15'
            )
            .from('.chill__subtitle', { y: 12, duration: 0.35, clearProps: 'transform' }, '-=0.22')
            .from('.chill__cta', { y: 10, duration: 0.35, clearProps: 'transform' }, '-=0.18')
            .from(
              '.chill__cup',
              { y: 28, opacity: 0, duration: 0.75, stagger: 0.06, clearProps: 'opacity' },
              '-=0.55'
            );
        } else {
          tl.from('.promo__brand', { y: 16, duration: 0.4, clearProps: 'transform' })
            .from('.promo__eyebrow', { y: 12, duration: 0.35, clearProps: 'transform' }, '-=0.2')
            .from(
              '.promo__title-line',
              { y: 28, duration: 0.55, stagger: 0.08, clearProps: 'transform' },
              '-=0.15'
            )
            .from('.promo__subtitle', { y: 12, duration: 0.35, clearProps: 'transform' }, '-=0.22')
            .from('.promo__cta', { y: 10, duration: 0.35, stagger: 0.06, clearProps: 'transform' }, '-=0.18')
            .from(
              '.promo__img',
              { y: 20, scale: 0.94, duration: 0.8, clearProps: 'transform' },
              '-=0.55'
            );
        }
      }, slide);
    });
  }
}
