import { isPlatformBrowser } from '@angular/common';
import { Component, ElementRef, HostListener, Inject, OnDestroy, OnInit, PLATFORM_ID, ViewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import * as QRCode from 'qrcode';
import { firstValueFrom } from 'rxjs';
import { LOYA_WEEK } from 'src/app/data/loya-morning-club.data';
import { MORNING_CLUB_PASS } from 'src/app/data/morning-club-pass.config';
import { AuthService } from 'src/app/services/auth.service';
import { TokenService } from 'src/app/services/token.service';
import {
  MorningClubPassApiService,
  offerOnWeekday,
} from 'src/app/services/morning-club-pass-api.service';
import { isIntegrationRejected, loyaErrorMessage, looksRegistered } from 'src/app/services/morning-club-pass-json';
import {
  MemberBenefit,
  MerchantPlan,
  PassSession,
  STATUS_LABEL,
} from 'src/app/services/morning-club-pass.models';

type EntryTab = 'login' | 'join';
type MemberTab = 'card' | 'benefits' | 'usage' | 'account';

@Component({
  selector: 'app-morning-club-pass',
  templateUrl: './morning-club-pass.component.html',
  styleUrls: ['./morning-club-pass.component.scss'],
})
export class MorningClubPassComponent implements OnInit, OnDestroy {
  trackByIndex = (index: number): number => index;

  readonly statusLabel = STATUS_LABEL;
  readonly whatsappUrl = MORNING_CLUB_PASS.whatsappUrl;
  readonly today = LOYA_WEEK[new Date().getDay()];
  readonly weekday = new Date().getDay();

  @ViewChild('guestForm') guestForm?: ElementRef<HTMLElement>;

  booting = true;
  busy = false;
  error = '';
  notice = '';

  entryTab: EntryTab = 'login';
  memberTab: MemberTab = 'card';
  showLink = false;
  session: PassSession | null = null;
  plan: MerchantPlan | null = null;

  loginId = '';
  loginPassword = '';
  showLoginPassword = false;

  joinName = '';
  joinPhone = '';
  joinEmail = '';
  joinPassword = '';
  showJoinPassword = false;

  linkCode = '';
  linkPhone = '';
  linkEmail = '';

  qrOpen = false;
  qrImage = '';
  copied = false;
  sheetStartY = 0;

  drawerOpen = false;
  drawerDrag = 0;
  planModalOpen = false;
  private drawerStartY = 0;
  private drawerMoved = false;

  private readonly isBrowser: boolean;

  constructor(
    private api: MorningClubPassApiService,
    private tokens: TokenService,
    private auth: AuthService,
    private router: Router,
    @Inject(PLATFORM_ID) platformId: object
  ) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  ngOnInit(): void {
    if (!this.isBrowser) {
      this.booting = false;
      return;
    }
    void this.boot();
  }

  ngOnDestroy(): void {
    this.unlockScroll();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.planModalOpen) this.closePlanModal();
  }

  get previewName(): string {
    return this.joinName.trim() || 'اسمك هنا';
  }

  get planDays(): number {
    return this.plan?.durationDays && this.plan.durationDays > 0 ? this.plan.durationDays : 30;
  }

  get planPriceText(): string {
    const price = this.plan?.price;
    if (price == null) return '';
    return Number.isInteger(price) ? String(price) : price.toFixed(2).replace(/\.?0+$/, '');
  }

  /** Four short highlights for the desktop plan card, taken from the loaded Loya plan. */
  get planGlimpse(): { icon: string; label: string }[] {
    const benefits = this.plan?.benefits ?? [];
    const offers = this.plan?.offers ?? [];
    const items: { icon: string; label: string }[] = [];
    const used = new Set<string>();

    const coffee = benefits.find(b => /قهوة|coffee/i.test(b.name) && b.percentage != null);
    if (coffee?.percentage != null) {
      items.push({ icon: 'bi-cup-hot-fill', label: `خصم ${coffee.percentage}% على القهوة` });
      used.add(coffee.key);
    }

    const drinks = benefits.find(b => /مشروب|drink/i.test(b.name) && b.percentage != null);
    const sweets = benefits.find(b => /حلو|dessert|cake/i.test(b.name) && b.percentage != null);
    if (drinks?.percentage != null && sweets?.percentage != null && drinks.percentage === sweets.percentage) {
      items.push({ icon: 'bi-cup-straw', label: `خصم ${drinks.percentage}% مشروبات وحلويات` });
      used.add(drinks.key);
      used.add(sweets.key);
    } else {
      if (drinks?.percentage != null) {
        items.push({ icon: 'bi-cup-straw', label: `خصم ${drinks.percentage}% على المشروبات` });
        used.add(drinks.key);
      }
      if (sweets?.percentage != null) {
        items.push({ icon: 'bi-cake2-fill', label: `خصم ${sweets.percentage}% على الحلويات` });
        used.add(sweets.key);
      }
    }

    if (offers.length) items.push({ icon: 'bi-calendar-week-fill', label: 'عروض يومية وأسبوعية' });

    const kids = benefits.find(b => /kids|أطفال/i.test(b.name));
    if (kids) {
      const price = kids.specialPrice ?? kids.fixedAmount;
      items.push({
        icon: 'bi-balloon-fill',
        label: price != null ? `Kids Area بـ ${price} ج` : kids.name,
      });
      used.add(kids.key);
    }

    for (const benefit of benefits) {
      if (items.length >= 4) break;
      if (used.has(benefit.key)) continue;
      items.push({ icon: this.benefitIcon(benefit), label: this.glimpseLabel(benefit) });
      used.add(benefit.key);
    }

    const fallbacks = [
      { icon: 'bi-shop', label: 'تفعيل واستخدام داخل الفروع' },
      { icon: 'bi-calendar3', label: `عضوية ${this.planDays} يوم` },
      { icon: 'bi-stars', label: 'مزايا يومية داخل الفرع' },
    ];
    for (const fallback of fallbacks) {
      if (items.length >= 4) break;
      if (!benefits.length && !offers.length) break;
      items.push(fallback);
    }

    return items.slice(0, 4);
  }

  get planChips(): string[] {
    const chips: string[] = [];
    const coffee = this.plan?.benefits.find(b => /قهوة|coffee/i.test(b.name) && b.percentage != null);
    if (coffee?.percentage != null) chips.push(`خصم ${coffee.percentage}% قهوة`);
    if ((this.plan?.offers.length ?? 0) > 0) chips.push('عروض يومية');
    if (this.plan?.offers.some(o => /جمعة|family/i.test(`${o.name} ${o.category ?? ''}`))) chips.push('جمعة العيلة');
    if (!chips.length) {
      for (const b of this.plan?.benefits ?? []) {
        if (chips.length === 3) break;
        chips.push(b.percentage != null ? `خصم ${b.percentage}%` : b.name);
      }
    }
    return chips.slice(0, 3);
  }

  get dailyBenefits(): MemberBenefit[] {
    return this.plan?.benefits ?? [];
  }

  get weeklyOffers(): MemberBenefit[] {
    return this.plan?.offers ?? [];
  }

  get benefits(): MemberBenefit[] {
    const fromDetails = this.session?.details?.benefits ?? [];
    if (fromDetails.length) return fromDetails;
    return this.plan?.benefits ?? [];
  }

  get offers(): MemberBenefit[] {
    const fromDetails = this.session?.details?.offers ?? [];
    if (fromDetails.length) return fromDetails;
    return this.plan?.offers ?? [];
  }

  get todayOffers(): MemberBenefit[] {
    return this.offers.filter(o => offerOnWeekday(o.daysOfWeek, this.weekday));
  }

  get daysLeft(): number | null {
    const sub = this.session?.subscription;
    if (!sub) return null;
    if (sub.remainingDays != null) return Math.max(0, sub.remainingDays);
    if (!sub.endDate) return null;
    return Math.max(0, Math.ceil((Date.parse(sub.endDate) - Date.now()) / 86_400_000));
  }

  get progress(): number {
    const sub = this.session?.subscription;
    if (!sub?.startDate || !sub.endDate) return 0;
    const start = Date.parse(sub.startDate);
    const end = Date.parse(sub.endDate);
    if (!(end > start)) return 0;
    return Math.min(100, Math.max(0, ((Date.now() - start) / (end - start)) * 100));
  }

  get usageCount(): number {
    return this.session?.details?.totalUses ?? this.session?.details?.usage.length ?? 0;
  }

  get visitCount(): number {
    return this.session?.details?.totalVisits ?? this.usageCount;
  }

  get lastVisit(): string | null {
    return this.session?.details?.lastVisitAt ?? this.session?.details?.usage[0]?.date ?? null;
  }

  get needsSubscribe(): boolean {
    return !!this.session && !this.session.subscription && this.api.token() != null;
  }

  async boot(): Promise<void> {
    this.booting = true;
    this.error = '';
    this.notice = '';
    try {
      this.plan = await firstValueFrom(this.api.morningClubPlan()).catch(() => null);
      if (this.api.token()) {
        try {
          this.session = await firstValueFrom(this.api.loadMember());
        } catch {
          this.api.clearToken();
          this.session = null;
        }
      }
    } finally {
      this.booting = false;
    }
  }

  setTab(tab: EntryTab): void {
    this.entryTab = tab;
    this.error = '';
    this.notice = '';
  }

  async login(): Promise<void> {
    this.error = '';
    if (!this.loginId.trim() || !this.loginPassword) {
      this.error = 'اكتب الإيميل أو الموبايل وكلمة المرور.';
      return;
    }
    await this.run(async () => {
      await firstValueFrom(this.api.login(this.loginId.trim(), this.loginPassword));
      this.session = await firstValueFrom(this.api.loadMember());
    });
  }

  async join(): Promise<void> {
    this.error = '';
    const phone = this.normalizePhone(this.joinPhone);
    if (!this.joinName.trim() || !phone || !this.joinEmail.trim() || this.joinPassword.length < 6) {
      this.error = 'كمّل الاسم والموبايل المصري والإيميل وكلمة مرور من 6 حروف على الأقل.';
      return;
    }
    await this.run(async () => {
      try {
        await firstValueFrom(this.api.register(this.joinName.trim(), this.joinEmail.trim(), phone, this.joinPassword));
      } catch (err) {
        if (looksRegistered(err)) {
          this.entryTab = 'login';
          this.loginId = phone;
          this.notice = 'الرقم أو الإيميل متسجل قبل كده. ادخل بكلمة المرور.';
          return;
        }
        throw err;
      }
      await this.requestPlan();
      this.session = await firstValueFrom(this.api.loadMember());
      this.notice = 'طلب الاشتراك اتبعت. فعّله في الفرع.';
    });
  }

  async requestPlan(): Promise<void> {
    const plan = this.plan ?? (await firstValueFrom(this.api.morningClubPlan()));
    this.plan = plan;
    await firstValueFrom(this.api.subscribe(plan.id));
  }

  async subscribeNow(): Promise<void> {
    await this.run(async () => {
      await this.requestPlan();
      this.session = await firstValueFrom(this.api.loadMember());
      this.notice = 'طلب الاشتراك اتبعت. فعّله في الفرع.';
    });
  }

  async linkCard(): Promise<void> {
    this.error = '';
    const phone = this.normalizePhone(this.linkPhone);
    if (!this.linkCode.trim() || !phone || !this.linkEmail.trim()) {
      this.error = 'اكتب رقم الكارت والموبايل والإيميل.';
      return;
    }
    this.busy = true;
    try {
      const externalUserId = await this.bubbleHopeUserId();
      const body = await firstValueFrom(
        this.api.linkCard(this.linkCode.trim(), phone, this.linkEmail.trim(), externalUserId)
      );
      const mapped = this.api.sessionFromIntegration(body, {
        id: externalUserId,
        fullName: '',
        email: this.linkEmail.trim(),
        phoneNumber: phone,
      });
      if (this.api.token()) {
        this.session = await firstValueFrom(this.api.loadMember());
      } else if (mapped) {
        this.session = mapped;
      } else {
        this.notice = 'الكارت اتربط. سجّل دخولك لو العضوية ما ظهرتش.';
        this.entryTab = 'login';
        this.loginId = phone;
      }
    } catch (err) {
      this.error = this.linkError(err);
    } finally {
      this.busy = false;
    }
  }

  async refresh(): Promise<void> {
    await this.run(async () => {
      if (this.api.token()) this.session = await firstValueFrom(this.api.loadMember());
    });
  }

  logout(): void {
    this.api.clearToken();
    this.session = null;
    this.qrOpen = false;
    this.memberTab = 'card';
    this.notice = '';
    this.error = '';
  }

  async openQr(): Promise<void> {
    const card = this.session?.card;
    const value = card?.qrValue || card?.number;
    if (card?.qrImage) {
      this.qrImage = card.qrImage;
      this.qrOpen = true;
      return;
    }
    if (!value) {
      this.error = 'رقم الكارت لسه مش ظاهر.';
      return;
    }
    this.qrImage = await QRCode.toDataURL(value, {
      margin: 1,
      width: 320,
      color: { dark: '#1b2744', light: '#ffffff' },
    });
    this.qrOpen = true;
  }

  onSheetStart(event: TouchEvent): void {
    this.sheetStartY = event.touches[0]?.clientY ?? 0;
  }

  onSheetEnd(event: TouchEvent): void {
    const endY = event.changedTouches[0]?.clientY ?? this.sheetStartY;
    if (endY - this.sheetStartY > 70) this.qrOpen = false;
  }

  toggleDrawer(): void {
    if (this.drawerMoved) {
      this.drawerMoved = false;
      return;
    }
    this.drawerOpen = !this.drawerOpen;
  }

  onDrawerDown(event: PointerEvent): void {
    this.drawerStartY = event.clientY;
    this.drawerDrag = 0;
    this.drawerMoved = false;
  }

  onDrawerMove(event: PointerEvent): void {
    if (!this.drawerStartY) return;
    const delta = event.clientY - this.drawerStartY;
    if (Math.abs(delta) > 8) this.drawerMoved = true;
    this.drawerDrag = this.drawerOpen ? Math.max(0, delta) : Math.min(0, delta);
  }

  onDrawerUp(): void {
    if (this.drawerOpen && this.drawerDrag > 70) this.drawerOpen = false;
    if (!this.drawerOpen && this.drawerDrag < -50) this.drawerOpen = true;
    this.drawerDrag = 0;
    this.drawerStartY = 0;
  }

  registerFromDrawer(): void {
    this.drawerOpen = false;
    this.setTab('join');
    setTimeout(() => this.guestForm?.nativeElement.querySelector('input')?.focus(), 40);
  }

  openPlanModal(): void {
    this.planModalOpen = true;
    this.lockScroll();
  }

  closePlanModal(): void {
    this.planModalOpen = false;
    this.unlockScroll();
  }

  subscribeFromPlan(): void {
    this.closePlanModal();
    this.registerFromDrawer();
  }

  private glimpseLabel(benefit: MemberBenefit): string {
    if (benefit.percentage != null) return `خصم ${benefit.percentage}% ${this.perkName(benefit)}`;
    if (benefit.specialPrice != null) return `${benefit.name} بـ ${benefit.specialPrice} ج`;
    return benefit.name;
  }

  private lockScroll(): void {
    if (this.isBrowser) document.body.style.overflow = 'hidden';
  }

  private unlockScroll(): void {
    if (this.isBrowser) document.body.style.overflow = '';
  }

  async copyCode(): Promise<void> {
    const code = this.session?.card?.number;
    if (!code || !this.isBrowser) return;
    try {
      await navigator.clipboard.writeText(code);
      this.copied = true;
      setTimeout(() => (this.copied = false), 1400);
    } catch {
      this.error = 'النسخ مش متاح على المتصفح ده.';
    }
  }

  private static readonly WEEKDAYS = ['السبت', 'الأحد', 'الاثنين', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];

  /** "الأحد – خصم 25% على القهوة" → "الأحد"; names without a leading weekday give ''. */
  offerDay(b: MemberBenefit): string {
    const [head, ...rest] = (b.name || '').split(/\s+[–-]\s+/);
    return rest.length && MorningClubPassComponent.WEEKDAYS.includes(head.trim()) ? head.trim() : '';
  }

  /** The offer name without its leading weekday. */
  offerTitle(b: MemberBenefit): string {
    return this.offerDay(b) ? (b.name || '').split(/\s+[–-]\s+/).slice(1).join(' – ') : b.name;
  }

  /** Icon for a package or add-on tile, picked from its name. */
  packIcon(b: MemberBenefit): string {
    const n = b.name || '';
    if (/^إضافة/.test(n)) return 'bi-plus-lg';
    if (/فطار|breakfast/i.test(n)) return 'bi-egg-fried';
    if (/قهوة|coffee/i.test(n)) return 'bi-cup-hot-fill';
    if (/مذاكرة|study/i.test(n)) return 'bi-book-fill';
    if (/موهيتو|بوبا|مشروب|mojito|boba/i.test(n)) return 'bi-cup-straw';
    if (/لعب|play/i.test(n)) return 'bi-controller';
    if (/كافيه|تشوكليت|سويت|شيرينج/i.test(n)) return 'bi-cake2-fill';
    return 'bi-stars';
  }

  /** Icon for a daily benefit card, picked from its name. */
  benefitIcon(b: MemberBenefit): string {
    const n = b.name || '';
    if (/kids|أطفال/i.test(n)) return 'bi-balloon-fill';
    if (/قهوة|coffee/i.test(n)) return 'bi-cup-hot-fill';
    if (/حلو|dessert|cake/i.test(n)) return 'bi-cake2-fill';
    if (/مشروب|drink/i.test(n)) return 'bi-cup-straw';
    return 'bi-stars';
  }

  /** Daily benefit name without the trailing figure the card already shows big ("خصم القهوة 15%" → "خصم القهوة"). */
  perkName(b: MemberBenefit): string {
    return (b.name || '').replace(/\s*\d+\s*%\s*$/, '').trim() || b.name;
  }

  /** Offers tied to a weekday, in week order. */
  get weekOffers(): MemberBenefit[] {
    return this.weeklyOffers.filter((b) => !!this.offerDay(b));
  }

  /** Deal text without the figure the row already shows ("خصم 25% على القهوة" → "خصم على القهوة"). */
  dealText(b: MemberBenefit): string {
    return this.offerTitle(b).replace(/\s*\d+\s*%/, '').replace(/\s{2,}/g, ' ').trim() || this.offerTitle(b);
  }

  /** Index of the first offer that is not tied to a weekday (packages, add-ons). */
  get firstPackageIndex(): number {
    return this.weeklyOffers.findIndex((b) => !this.offerDay(b));
  }

  benefitValue(b: MemberBenefit): string {
    if (b.kind === 'percentage' && b.percentage != null) return `${b.percentage}%`;
    if (b.kind === 'fixed' && b.fixedAmount != null) return `${b.fixedAmount} ج`;
    if (b.kind === 'special' && b.specialPrice != null) return `${b.specialPrice} ج`;
    if (b.unlimited) return 'استخدام غير محدود';
    if (b.remaining != null && b.limit != null) return `${b.remaining} من ${b.limit}`;
    return '';
  }

  availabilityLabel(b: MemberBenefit): string | null {
    if (b.available === true) return 'متاحة الآن';
    if (b.available === false) return b.availabilityNote || 'غير متاحة الآن';
    return b.availabilityNote;
  }

  formatDate(value: string | null | undefined): string {
    if (!value) return '—';
    return new Date(value).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  goDetails(): void {
    void this.router.navigateByUrl('/morning-club');
  }

  private linkError(err: unknown): string {
    if (isIntegrationRejected(err) || (err instanceof HttpErrorResponse && (err.status === 400 || err.status === 401))) {
      return 'سجّل دخولك برقم الموبايل أو الإيميل المسجّل وقت تفعيل الكارت في الفرع';
    }
    return loyaErrorMessage(err);
  }

  private async bubbleHopeUserId(): Promise<string | null> {
    if (!this.isBrowser || !this.tokens.hasToken() || this.tokens.isExpired()) return null;
    try {
      const userId = await firstValueFrom(this.auth.getUserId());
      const id = typeof userId === 'string' ? userId : userId?.userId ?? userId?.id;
      return id ? String(id) : null;
    } catch {
      return null;
    }
  }

  private normalizePhone(value: string): string | null {
    const digits = value.replace(/\D/g, '');
    const local = digits.startsWith('20') ? `0${digits.slice(2)}` : digits;
    return /^01[0125]\d{8}$/.test(local) ? local : null;
  }

  private async run(work: () => Promise<void>): Promise<void> {
    this.busy = true;
    this.error = '';
    try {
      await work();
    } catch (err) {
      this.error = loyaErrorMessage(err);
    } finally {
      this.busy = false;
    }
  }
}
