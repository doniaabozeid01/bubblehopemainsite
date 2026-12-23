import { isPlatformBrowser } from '@angular/common';
import { AfterViewChecked, ChangeDetectorRef, Component, ElementRef, HostListener, Inject, OnDestroy, OnInit, PLATFORM_ID, ViewChild } from '@angular/core';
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
type BenefitsPane = 'daily' | 'package' | 'week';

@Component({
  selector: 'app-morning-club-pass',
  templateUrl: './morning-club-pass.component.html',
  styleUrls: ['./morning-club-pass.component.scss'],
})
export class MorningClubPassComponent implements OnInit, AfterViewChecked, OnDestroy {
  trackByIndex = (index: number): number => index;

  readonly statusLabel = STATUS_LABEL;
  readonly whatsappUrl = MORNING_CLUB_PASS.whatsappUrl;
  readonly today = LOYA_WEEK[new Date().getDay()];
  readonly weekday = new Date().getDay();
  readonly weekDays = LOYA_WEEK;
  selectedDayId: (typeof LOYA_WEEK)[number]['id'] = LOYA_WEEK[(new Date().getDay() + 1) % 7].id;
  benefitsPane: BenefitsPane = 'daily';

  @ViewChild('guestForm') guestForm?: ElementRef<HTMLElement>;
  @ViewChild('entrySeg') entrySeg?: ElementRef<HTMLElement>;
  @ViewChild('dock') dock?: ElementRef<HTMLElement>;
  @ViewChild('benefitsSeg') benefitsSeg?: ElementRef<HTMLElement>;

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
  copiedOrder = false;
  copiedPhone = false;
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
    private cdr: ChangeDetectorRef,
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

  ngAfterViewChecked(): void {
    if (!this.isBrowser || this.booting) return;
    if (this.session) {
      this.entryThumbReady = false;
      if (this.needsSubscribe) {
        this.dockThumbReady = false;
        this.benefitsThumbReady = false;
        return;
      }
      if (!this.dockThumbReady && this.dock) {
        this.dockThumbReady = true;
        this.placeDockThumb(false);
      }
      if (this.memberTab === 'benefits' && this.benefitsSeg) {
        if (!this.benefitsThumbReady) {
          this.benefitsThumbReady = true;
          this.placeBenefitsThumb(false);
        }
      } else {
        this.benefitsThumbReady = false;
      }
      return;
    }
    this.dockThumbReady = false;
    this.benefitsThumbReady = false;
    if (!this.entryThumbReady && this.entrySeg) {
      this.entryThumbReady = true;
      this.placeEntryThumb(false);
    }
  }

  ngOnDestroy(): void {
    this.entryThumbAnim?.cancel();
    this.dockThumbAnim?.cancel();
    this.benefitsThumbAnim?.cancel();
    this.unlockScroll();
  }

  @HostListener('window:resize')
  onEntrySegResize(): void {
    this.placeEntryThumb(false);
    this.placeDockThumb(false);
    this.placeBenefitsThumb(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.planModalOpen) this.closePlanModal();
  }

  get previewName(): string {
    return this.joinName.trim() || 'اسمك هنا';
  }

  get memberShortName(): string {
    const name = this.session?.user.fullName?.trim() || this.session?.card?.holderName?.trim() || '';
    if (!name) return 'عضو';
    const parts = name.split(/\s+/);
    return parts.length > 1 ? `${parts[0]} ${parts[1].charAt(0)}.` : parts[0];
  }

  get memberFirstName(): string {
    const name = this.session?.user.fullName?.trim() || this.session?.card?.holderName?.trim() || '';
    return name.split(/\s+/)[0] || 'عضو';
  }

  get memberFirstLetter(): string {
    return (this.memberFirstName || 'ع').charAt(0);
  }

  get cardCodeLabel(): string {
    return (this.session?.card?.number || '').replace(/\s*-\s*/g, ' - ');
  }

  get todayGlanceOffer(): MemberBenefit | null {
    return this.todayOffers[0] ?? null;
  }

  get todayGlanceValue(): string {
    const offer = this.todayGlanceOffer;
    const value = offer ? this.benefitValue(offer) : '';
    return value ? `${value} • ${this.today.day.ar}` : this.today.day.ar;
  }

  get todayGlanceName(): string {
    return this.todayGlanceOffer ? this.offerTitle(this.todayGlanceOffer) : this.today.offer.ar;
  }

  get daysBalanceLabel(): string {
    if (this.daysLeft != null) return `${this.daysLeft} يوم`;
    return `${this.planDays} يوم`;
  }

  get daysRenewalLabel(): string {
    if (this.pendingWithoutDates || this.isPending) return 'تبدأ بعد التفعيل في الفرع';
    const end = this.session?.subscription?.endDate;
    return end ? `حتى ${this.formatDate(end)}` : 'سارية';
  }

  get glanceBranches(): string[] {
    const branches = this.session?.branches ?? [];
    return branches.length ? branches : ['حدائق أكتوبر', 'Fuel Up 2'];
  }

  get memberInitials(): string {
    const name = this.session?.user.fullName?.trim() || this.session?.card?.holderName?.trim() || '';
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
    return (parts[0] || 'ع').slice(0, 2);
  }

  get selectedWeekDay() {
    return this.weekDays.find((day) => day.id === this.selectedDayId) ?? this.today;
  }

  get selectedWeekOffer(): MemberBenefit | null {
    const day = this.selectedWeekDay.day.ar;
    return this.memberWeekOffers.find((offer) => this.sameWeekDay(this.offerDay(offer), day)) ?? null;
  }

  get orderId(): string {
    const sub = this.session?.subscription;
    if (!sub) return '';
    if (sub.reference) return String(sub.reference);
    return sub.id != null ? String(sub.id) : '';
  }

  get isPending(): boolean {
    return this.session?.subscription?.status === 'pending';
  }

  get pendingWithoutDates(): boolean {
    const sub = this.session?.subscription;
    return sub?.status === 'pending' && !sub.startDate && !sub.endDate;
  }

  get memberBranches(): string {
    const branches = this.session?.branches ?? [];
    return branches.length ? branches.join(' · ') : 'حدائق أكتوبر · Fuel Up 2';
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
    return this.offers.filter((o) => this.isTodayOffer(o));
  }

  get memberWeekOffers(): MemberBenefit[] {
    return this.offers.filter((o) => !!this.offerDay(o) || (o.daysOfWeek != null && o.daysOfWeek !== 0));
  }

  get memberPackageOffers(): MemberBenefit[] {
    return this.offers.filter((o) => !this.offerDay(o) && (o.daysOfWeek == null || o.daysOfWeek === 0));
  }

  get memberWeekOffersOrdered(): MemberBenefit[] {
    const order = ['السبت', 'الأحد', 'الاثنين', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
    return [...this.memberWeekOffers].sort((a, b) => {
      const ai = order.indexOf(this.offerDay(a));
      const bi = order.indexOf(this.offerDay(b));
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    });
  }

  offerIsToday(b: MemberBenefit): boolean {
    return this.isTodayOffer(b);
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
    if (!sub) return 0;
    if (sub.startDate && sub.endDate) {
      const start = Date.parse(sub.startDate);
      const end = Date.parse(sub.endDate);
      if (end > start) {
        return Math.min(100, Math.max(0, ((end - Date.now()) / (end - start)) * 100));
      }
    }
    if (sub.remainingDays != null && this.planDays > 0) {
      return Math.min(100, Math.max(0, (sub.remainingDays / this.planDays) * 100));
    }
    return 0;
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

  entrySegDir: 'to-join' | 'to-login' | '' = '';
  private entryThumbReady = false;
  private entryThumbAnim?: Animation;
  private dockThumbReady = false;
  private dockThumbAnim?: Animation;
  private benefitsThumbReady = false;
  private benefitsThumbAnim?: Animation;

  setTab(tab: EntryTab): void {
    const changed = tab !== this.entryTab;
    if (changed) {
      this.entrySegDir = tab === 'join' ? 'to-join' : 'to-login';
    }
    this.entryTab = tab;
    this.error = '';
    this.notice = '';
    this.cdr.detectChanges();
    this.placeEntryThumb(changed);
  }

  private placeEntryThumb(animate: boolean): void {
    if (!this.isBrowser || window.innerWidth > 768) return;
    const root = this.entrySeg?.nativeElement;
    const thumb = root?.querySelector<HTMLElement>('.mcp-entry-seg__thumb');
    const active = root?.querySelector<HTMLElement>('button.is-on');
    if (!root || !thumb || !active) return;

    const styles = getComputedStyle(root);
    const padL = parseFloat(styles.paddingLeft) || 0;
    const padR = parseFloat(styles.paddingRight) || 0;
    const padT = parseFloat(styles.paddingTop) || 0;
    const padB = parseFloat(styles.paddingBottom) || 0;
    const width = (root.clientWidth - padL - padR) / 2;
    const height = root.clientHeight - padT - padB;
    const rootBox = root.getBoundingClientRect();
    const btnBox = active.getBoundingClientRect();
    const onLeft = btnBox.left + btnBox.width / 2 < rootBox.left + rootBox.width / 2;
    const left = onLeft ? padL : padL + width;
    const top = padT;
    const minLeft = padL;
    const maxRight = root.clientWidth - padR;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const current = thumb.getBoundingClientRect();
    const fromLeft = current.left - rootBox.left - root.clientLeft;
    const fromWidth = current.width;

    thumb.style.top = `${top}px`;
    thumb.style.height = `${height}px`;
    thumb.style.borderRadius = `${height / 2}px`;
    thumb.style.right = 'auto';
    thumb.style.bottom = 'auto';

    const settle = () => {
      thumb.style.left = `${left}px`;
      thumb.style.width = `${width}px`;
    };

    if (!animate || reduce || fromWidth < 8 || Math.abs(fromLeft - left) < 1) {
      this.entryThumbAnim?.cancel();
      thumb.getAnimations().forEach((anim) => anim.cancel());
      settle();
      return;
    }

    const movingLeft = left < fromLeft;
    const stretchLeft = Math.max(minLeft, movingLeft ? left : fromLeft);
    const stretchRight = Math.min(maxRight, movingLeft ? fromLeft + fromWidth : left + width);
    const stretchWidth = Math.max(width, stretchRight - stretchLeft);

    this.entryThumbAnim?.cancel();
    this.entryThumbAnim = thumb.animate(
      [
        { left: `${fromLeft}px`, width: `${fromWidth}px` },
        { left: `${stretchLeft}px`, width: `${stretchWidth}px`, offset: 0.42 },
        { left: `${left}px`, width: `${width}px` },
      ],
      { duration: 380, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)', fill: 'forwards' }
    );
    this.entryThumbAnim.onfinish = () => {
      settle();
      this.entryThumbAnim?.cancel();
      this.entryThumbAnim = undefined;
    };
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
      this.cdr.detectChanges();
      return;
    }
    if (!value) {
      this.error = 'رقم الكارت لسه مش ظاهر.';
      this.cdr.detectChanges();
      return;
    }
    this.qrImage = await QRCode.toDataURL(value, {
      margin: 1,
      width: 320,
      color: { dark: '#1b2744', light: '#ffffff' },
    });
    this.qrOpen = true;
    this.cdr.detectChanges();
  }

  closeQr(): void {
    this.qrOpen = false;
    this.cdr.detectChanges();
  }

  onSheetStart(event: TouchEvent): void {
    this.sheetStartY = event.touches[0]?.clientY ?? 0;
  }

  onSheetEnd(event: TouchEvent): void {
    const endY = event.changedTouches[0]?.clientY ?? this.sheetStartY;
    if (endY - this.sheetStartY > 70) this.closeQr();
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

  async copyOrder(): Promise<void> {
    const id = this.orderId;
    if (!id || !this.isBrowser) return;
    try {
      await navigator.clipboard.writeText(id);
      this.copiedOrder = true;
      setTimeout(() => (this.copiedOrder = false), 1400);
    } catch {
      this.error = 'النسخ مش متاح على المتصفح ده.';
    }
  }

  async copyPhone(): Promise<void> {
    const phone = this.session?.user.phoneNumber;
    if (!phone || !this.isBrowser) return;
    try {
      await navigator.clipboard.writeText(phone);
      this.copiedPhone = true;
      setTimeout(() => (this.copiedPhone = false), 1400);
    } catch {
      this.error = 'النسخ مش متاح على المتصفح ده.';
    }
  }

  selectWeekDay(id: (typeof LOYA_WEEK)[number]['id']): void {
    this.selectedDayId = id;
    this.cdr.detectChanges();
  }

  setBenefitsPane(pane: BenefitsPane): void {
    const changed = pane !== this.benefitsPane;
    this.benefitsPane = pane;
    this.cdr.detectChanges();
    this.placeBenefitsThumb(changed);
  }

  private placeBenefitsThumb(animate: boolean): void {
    if (!this.isBrowser || window.innerWidth > 768) return;
    const root = this.benefitsSeg?.nativeElement;
    const thumb = root?.querySelector<HTMLElement>('.mcp-benefit-seg__thumb');
    const active = root?.querySelector<HTMLElement>('button.is-on');
    if (!root || !thumb || !active) return;

    const rootBox = root.getBoundingClientRect();
    const btnBox = active.getBoundingClientRect();
    const left = btnBox.left - rootBox.left - root.clientLeft;
    const top = btnBox.top - rootBox.top - root.clientTop;
    const width = btnBox.width;
    const height = btnBox.height;
    const styles = getComputedStyle(root);
    const minLeft = parseFloat(styles.paddingLeft) || 0;
    const maxRight = root.clientWidth - (parseFloat(styles.paddingRight) || 0);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const current = thumb.getBoundingClientRect();
    const fromLeft = current.left - rootBox.left - root.clientLeft;
    const fromWidth = current.width;

    thumb.style.top = `${top}px`;
    thumb.style.height = `${height}px`;
    thumb.style.borderRadius = '12px';
    thumb.style.right = 'auto';
    thumb.style.bottom = 'auto';

    const settle = () => {
      thumb.style.left = `${left}px`;
      thumb.style.width = `${width}px`;
    };

    if (!animate || reduce || fromWidth < 8 || (Math.abs(fromLeft - left) < 1 && Math.abs(fromWidth - width) < 1)) {
      this.benefitsThumbAnim?.cancel();
      thumb.getAnimations().forEach((anim) => anim.cancel());
      settle();
      return;
    }

    const movingLeft = left < fromLeft;
    const stretchLeft = Math.max(minLeft, movingLeft ? left : fromLeft);
    const stretchRight = Math.min(maxRight, movingLeft ? fromLeft + fromWidth : left + width);
    const stretchWidth = Math.max(width, fromWidth, stretchRight - stretchLeft);

    this.benefitsThumbAnim?.cancel();
    this.benefitsThumbAnim = thumb.animate(
      [
        { left: `${fromLeft}px`, width: `${fromWidth}px` },
        { left: `${stretchLeft}px`, width: `${stretchWidth}px`, offset: 0.42 },
        { left: `${left}px`, width: `${width}px` },
      ],
      { duration: 380, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)', fill: 'forwards' }
    );
    this.benefitsThumbAnim.onfinish = () => {
      settle();
      this.benefitsThumbAnim?.cancel();
      this.benefitsThumbAnim = undefined;
    };
  }

  openDockQr(): void {
    if (this.isPending) {
      this.setMemberTab('card');
      return;
    }
    void this.openQr();
  }

  private sameWeekDay(a: string, b: string): boolean {
    if (!a || !b) return false;
    if (a === b) return true;
    const monday = (value: string) => value === 'الاثنين' || value === 'الإثنين';
    return monday(a) && monday(b);
  }

  setMemberTab(tab: MemberTab): void {
    const changed = tab !== this.memberTab;
    this.memberTab = tab;
    this.cdr.detectChanges();
    this.placeDockThumb(changed);
  }

  private placeDockThumb(animate: boolean): void {
    if (!this.isBrowser || window.innerWidth > 768) return;
    const root = this.dock?.nativeElement;
    const thumb = root?.querySelector<HTMLElement>('.mcp-dock__thumb');
    const active = root?.querySelector<HTMLElement>('button.is-on');
    if (!root || !thumb || !active) return;

    const rootBox = root.getBoundingClientRect();
    const btnBox = active.getBoundingClientRect();
    const left = btnBox.left - rootBox.left - root.clientLeft;
    const top = btnBox.top - rootBox.top - root.clientTop;
    const width = btnBox.width;
    const height = btnBox.height;
    const styles = getComputedStyle(root);
    const minLeft = parseFloat(styles.paddingLeft) || 0;
    const maxRight = root.clientWidth - (parseFloat(styles.paddingRight) || 0);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const current = thumb.getBoundingClientRect();
    const fromLeft = current.left - rootBox.left - root.clientLeft;
    const fromWidth = current.width;

    thumb.style.top = `${top}px`;
    thumb.style.height = `${height}px`;
    thumb.style.borderRadius = `${height / 2}px`;
    thumb.style.right = 'auto';
    thumb.style.bottom = 'auto';

    const settle = () => {
      thumb.style.left = `${left}px`;
      thumb.style.width = `${width}px`;
    };

    if (!animate || reduce || fromWidth < 8 || (Math.abs(fromLeft - left) < 1 && Math.abs(fromWidth - width) < 1)) {
      this.dockThumbAnim?.cancel();
      thumb.getAnimations().forEach((anim) => anim.cancel());
      settle();
      return;
    }

    const movingLeft = left < fromLeft;
    const stretchLeft = Math.max(minLeft, movingLeft ? left : fromLeft);
    const stretchRight = Math.min(maxRight, movingLeft ? fromLeft + fromWidth : left + width);
    const stretchWidth = Math.max(width, fromWidth, stretchRight - stretchLeft);

    this.dockThumbAnim?.cancel();
    this.dockThumbAnim = thumb.animate(
      [
        { left: `${fromLeft}px`, width: `${fromWidth}px` },
        { left: `${stretchLeft}px`, width: `${stretchWidth}px`, offset: 0.42 },
        { left: `${left}px`, width: `${width}px` },
      ],
      { duration: 380, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)', fill: 'forwards' }
    );
    this.dockThumbAnim.onfinish = () => {
      settle();
      this.dockThumbAnim?.cancel();
      this.dockThumbAnim = undefined;
    };
  }

  openBenefitsTab(): void {
    this.setMemberTab('benefits');
  }

  private static readonly WEEKDAYS = ['السبت', 'الأحد', 'الاثنين', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];

  /** "الأحد – خصم 25% على القهوة" → "الأحد"; names without a leading weekday give ''. */
  offerDay(b: MemberBenefit): string {
    const [head, ...rest] = (b.name || '').split(/\s+[–-]\s+/);
    return rest.length && MorningClubPassComponent.WEEKDAYS.includes(head.trim()) ? head.trim() : '';
  }

  private isTodayOffer(b: MemberBenefit): boolean {
    if (b.daysOfWeek != null && b.daysOfWeek !== 0) {
      return offerOnWeekday(b.daysOfWeek, this.weekday);
    }
    const day = this.offerDay(b);
    if (!day) return false;
    const today = this.today.day.ar;
    if (day === today) return true;
    const monday = day === 'الاثنين' || day === 'الإثنين';
    const todayMonday = today === 'الاثنين' || today === 'الإثنين';
    return monday && todayMonday;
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
    return this.offerTitle(b)
      .replace(/\s*\d+\s*%/, '')
      .replace(/\s*بـ?\s*\d+\s*ج(?:\.م)?/, '')
      .replace(/\s{2,}/g, ' ')
      .trim() || this.offerTitle(b);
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
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    const date = match
      ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
      : new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' });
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
