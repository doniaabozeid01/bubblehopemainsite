import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Observable, catchError, defer, forkJoin, map, of, switchMap, tap, timeout } from 'rxjs';
import { MORNING_CLUB_PASS, loyaUrl } from '../data/morning-club-pass.config';
import {
  BenefitKind,
  LoyaUser,
  MemberBenefit,
  MemberCard,
  MemberDetails,
  MemberSubscription,
  MerchantPlan,
  PassSession,
  PassStatus,
  UsageRecord,
} from './morning-club-pass.models';
import {
  Json,
  asArray,
  bool,
  camelKeys,
  date,
  findToken,
  isObject,
  num,
  pick,
  str,
  unwrap,
} from './morning-club-pass-json';

const STATUS_CODES: Record<number, PassStatus> = {
  1: 'pending',
  2: 'active',
  3: 'suspended',
  4: 'expired',
  5: 'cancelled',
  6: 'cancelled',
};

const STATUS_WORDS: readonly [RegExp, PassStatus][] = [
  [/pend|await|request|review|انتظار|معلق/i, 'pending'],
  [/suspend|pause|hold|موقوف/i, 'suspended'],
  [/expir|ended|منتهي/i, 'expired'],
  [/cancel|reject|ملغ|مرفوض/i, 'cancelled'],
  [/active|confirm|نشط|مفعل/i, 'active'],
];

function mapStatus(o: unknown): PassStatus {
  const v = pick(o, 'status', 'subscriptionStatus', 'statusName', 'state');
  if (typeof v === 'number') return STATUS_CODES[v] ?? 'unknown';
  if (typeof v === 'string') {
    if (/^\d+$/.test(v)) return STATUS_CODES[Number(v)] ?? 'unknown';
    return STATUS_WORDS.find(([re]) => re.test(v))?.[1] ?? 'unknown';
  }
  if (bool(o, 'isPending') === true) return 'pending';
  const end = date(o, 'endDate', 'endsAt', 'expiresAt', 'expiryDate');
  if (end && Date.parse(end) < Date.now()) return 'expired';
  if (bool(o, 'isActive') === true) return 'active';
  return 'unknown';
}

function benefitKind(
  type: unknown,
  percentage: number | null,
  fixed: number | null,
  special: number | null
): BenefitKind | null {
  if ((percentage ?? 0) > 0) return 'percentage';
  if ((fixed ?? 0) > 0) return 'fixed';
  if ((special ?? 0) > 0) return 'special';
  const text = typeof type === 'number' ? String(type) : typeof type === 'string' ? type : '';
  if (text === '1' || /percent/i.test(text)) return 'percentage';
  if (text === '2' || /fixed|amount/i.test(text)) return 'fixed';
  if (text === '3' || /free|quantity/i.test(text)) return 'free';
  if (/special/i.test(text)) return 'special';
  return null;
}

/** Loya sends weekday masks: Sunday = 1, Monday = 2, … Saturday = 64. */
export function offerOnWeekday(daysOfWeek: number | null, jsDay: number): boolean {
  if (daysOfWeek == null || daysOfWeek === 0) return true;
  return (daysOfWeek & (1 << jsDay)) !== 0;
}

function periodLabel(type: unknown): string | null {
  const text = typeof type === 'number' ? String(type) : typeof type === 'string' ? type.toLowerCase() : '';
  if (!text || text === '1' || text.includes('unlimited')) return null;
  if (text === '3' || text.includes('day')) return 'في اليوم';
  if (text === '4' || text.includes('week')) return 'في الأسبوع';
  if (text === '5' || text.includes('month')) return 'في الشهر';
  if (text === '2' || text.includes('subscription')) return 'طول مدة الاشتراك';
  return null;
}

function isUnlimited(type: unknown, flag: boolean | null): boolean {
  if (flag === true) return true;
  const text = typeof type === 'number' ? String(type) : typeof type === 'string' ? type.toLowerCase() : '';
  return text === '1' || text.includes('unlimited');
}

export function mapUser(body: unknown): LoyaUser {
  const root = unwrap(body);
  const nested = pick(root, 'user', 'profile', 'account');
  const o = isObject(nested) ? nested : root;
  return {
    id: str(o, 'id', 'userId', 'sub'),
    fullName: str(o, 'fullName', 'name', 'displayName', 'userName') ?? '',
    email: str(o, 'email', 'emailAddress'),
    phoneNumber: str(o, 'phoneNumber', 'phone', 'mobile'),
  };
}

export function mapSubscription(raw: unknown): MemberSubscription {
  const o = camelKeys<Json>(raw);
  return {
    id: num(o, 'id', 'userSubscriptionId', 'subscriptionId'),
    reference: str(o, 'referenceNumber', 'reference', 'orderNumber', 'requestNumber', 'code'),
    planId: num(o, 'planId', 'subscriptionPlanId', 'plan.id', 'subscriptionPlan.id'),
    planName: str(o, 'planNameAr', 'planName', 'plan.nameAr', 'subscriptionPlan.nameAr', 'planNameEn', 'plan.nameEn'),
    merchantId: num(o, 'merchantId', 'merchantProfileId', 'plan.merchantId', 'subscriptionPlan.merchantId', 'merchant.id'),
    status: mapStatus(o),
    startDate: date(o, 'startDate', 'startsAt', 'activatedAt', 'activationDate'),
    endDate: date(o, 'endDate', 'endsAt', 'expiresAt', 'expiryDate'),
    remainingDays: num(o, 'remainingDays', 'daysRemaining', 'daysLeft'),
    price: num(o, 'price', 'amount', 'paidAmount', 'plan.price'),
  };
}

function looksLikeImage(value: string): boolean {
  return value.startsWith('data:image') || /^https?:\/\/\S+\.(png|svg|jpe?g|webp|gif)(\?|$)/i.test(value);
}

export function mapCard(raw: unknown): MemberCard {
  const o = camelKeys<Json>(raw);
  const number = str(o, 'cardNumber', 'number', 'code', 'cardCode', 'serialNumber');
  let qr = str(o, 'qrCode', 'qrValue', 'qrPayload', 'qrData', 'qrCodeValue');
  let image = str(o, 'qrImageUrl', 'qrCodeUrl', 'qrCodeImage', 'qrImage');
  if (qr && looksLikeImage(qr)) {
    image ??= qr;
    qr = null;
  }
  return {
    id: num(o, 'id', 'cardId'),
    number,
    qrValue: qr ?? (image ? null : number),
    qrImage: image,
    subscriptionId: num(o, 'userSubscriptionId', 'subscriptionId', 'userSubscription.id'),
    merchantId: num(o, 'merchantId', 'merchantProfileId', 'batch.merchantId', 'plan.merchantId'),
    holderName: str(o, 'holderName', 'fullName', 'customerName', 'user.fullName'),
    status: str(o, 'status', 'cardStatus', 'statusName'),
  };
}

export function mapBenefit(raw: unknown, index: number): MemberBenefit {
  const o = camelKeys<Json>(raw);
  const percentage = num(o, 'percentage', 'discountPercentage', 'benefit.percentage', 'planBenefit.percentage');
  const fixedAmount = num(o, 'fixedAmount', 'discountAmount', 'benefit.fixedAmount');
  const specialPrice = num(o, 'specialPrice', 'benefit.specialPrice', 'planBenefit.specialPrice');
  const type = pick(o, 'benefitType', 'type', 'benefit.benefitType', 'planBenefit.benefitType');
  const shared = asArray(pick(o, 'sharedUsageRules'))[0];
  const limitType = pick(o, 'usageLimitType', 'limitType', 'benefit.usageLimitType') ?? pick(shared, 'usageLimitType');
  const unlimited = isUnlimited(limitType, bool(o, 'isUnlimited', 'unlimited'));
  const limit = num(o, 'usageLimit', 'limit', 'totalAllowed', 'allowedQuantity', 'maxUses') ?? num(shared, 'usageLimit');
  const used = num(o, 'usedCount', 'used', 'usedQuantity', 'usageCount', 'redeemedCount');
  const remaining = num(o, 'remaining', 'remainingCount', 'remainingQuantity', 'remainingUses', 'balance');
  return {
    key: str(o, 'periodBenefitId', 'id', 'benefitId', 'offerVersionId') ?? `b${index}`,
    name: str(o, 'nameAr', 'benefitNameAr', 'benefit.nameAr', 'name', 'benefitName', 'nameEn') ?? 'ميزة',
    description: str(o, 'descriptionAr', 'description', 'benefit.descriptionAr', 'termsAr'),
    kind: benefitKind(type, percentage, fixedAmount, specialPrice),
    percentage,
    fixedAmount,
    specialPrice,
    originalPrice: num(o, 'originalPrice', 'benefit.originalPrice'),
    unlimited,
    limit: unlimited ? null : limit,
    used,
    remaining: unlimited ? null : remaining ?? (limit != null && used != null ? Math.max(0, limit - used) : null),
    periodLabel: unlimited ? null : periodLabel(limitType),
    available: bool(o, 'isAvailable', 'available', 'canRedeem', 'canUse', 'isRedeemable'),
    availabilityNote: str(o, 'availabilityMessage', 'availabilityReason', 'unavailableReason', 'statusMessage'),
    nextAvailableAt: date(o, 'nextAvailableAt', 'nextResetAt', 'resetsAt'),
    category: str(o, 'categoryNameAr', 'categoryName', 'category.nameAr'),
    daysOfWeek: num(o, 'daysOfWeek'),
    startTime: str(o, 'startTime'),
    endTime: str(o, 'endTime'),
  };
}

function mapUsage(raw: unknown, index: number): UsageRecord {
  const o = camelKeys<Json>(raw);
  const status = str(o, 'status', 'state', 'redemptionStatus');
  const cancelled = bool(o, 'isCancelled', 'cancelled') === true;
  return {
    key: str(o, 'id', 'redemptionId') ?? `u${index}`,
    benefitName: str(o, 'benefitNameAr', 'benefitName', 'serviceName', 'nameAr', 'name') ?? 'زيارة',
    branchName: str(o, 'branchNameAr', 'branchName', 'branch.nameAr', 'branch.name'),
    date: date(o, 'redeemedAt', 'usedAt', 'redemptionDate', 'visitDate', 'createdAt'),
    statusLabel: cancelled ? 'ملغية' : status && /pend|انتظار/i.test(status) ? 'قيد التأكيد' : 'تمت',
  };
}

const USAGE_KEYS = ['redemptions', 'usageHistory', 'history', 'visits', 'usages', 'transactions'];

export function mapDetails(body: unknown): MemberDetails {
  const root = unwrap(body);
  const subRaw = pick(root, 'subscription', 'userSubscription');
  const cardRaw = pick(root, 'card', 'subscriptionCard');
  const nested = isObject(subRaw) ? subRaw : root;
  const usageRaw =
    USAGE_KEYS.map(k => asArray(pick(root, k))).find(list => list.length) ??
    USAGE_KEYS.map(k => asArray(pick(nested, k))).find(list => list.length) ??
    [];
  const benefitsRaw =
    asArray(pick(root, 'benefits', 'periodBenefits', 'currentPeriodBenefits', 'subscriptionBenefits', 'planBenefits'));
  const offersRaw = asArray(pick(root, 'offers', 'planOffers', 'subscriptionOffers', 'currentPeriod.offers'));
  return {
    subscription: isObject(subRaw) ? mapSubscription(subRaw) : isObject(root) && pick(root, 'status', 'planId', 'startDate') ? mapSubscription(root) : null,
    benefits: (benefitsRaw.length ? benefitsRaw : asArray(pick(nested, 'benefits', 'periodBenefits', 'planBenefits'))).map(mapBenefit),
    offers: (offersRaw.length ? offersRaw : asArray(pick(nested, 'offers', 'planOffers'))).map(mapBenefit),
    usage: usageRaw.map(mapUsage).sort((a, b) => (b.date ? Date.parse(b.date) : 0) - (a.date ? Date.parse(a.date) : 0)),
    card: isObject(cardRaw) ? mapCard(cardRaw) : str(root, 'cardNumber', 'cardCode') ? mapCard(root) : null,
    totalUses: num(root, 'totalRedemptions', 'totalUses', 'redemptionsCount', 'usageCount'),
    totalVisits: num(root, 'totalVisits', 'visitsCount', 'visitCount'),
    lastVisitAt: date(root, 'lastVisitAt', 'lastRedemptionAt', 'lastUsedAt', 'lastVisit'),
  };
}

function mapPlan(raw: unknown): MerchantPlan | null {
  const o = camelKeys<Json>(raw);
  const id = num(o, 'id');
  if (id == null) return null;
  return {
    id,
    nameAr: str(o, 'nameAr', 'name') ?? '',
    nameEn: str(o, 'nameEn', 'name') ?? '',
    price: num(o, 'price'),
    durationDays: num(o, 'durationDays'),
    benefits: asArray(pick(o, 'benefits', 'planBenefits')).map(mapBenefit),
    offers: asArray(pick(o, 'offers', 'planOffers')).map(mapBenefit),
  };
}

@Injectable({ providedIn: 'root' })
export class MorningClubPassApiService {
  private readonly isBrowser: boolean;
  private merchantId: number | null = null;

  constructor(private http: HttpClient, @Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  token(): string | null {
    if (!this.isBrowser) return null;
    try {
      return localStorage.getItem(MORNING_CLUB_PASS.tokenStorageKey);
    } catch {
      return null;
    }
  }

  saveToken(token: string): void {
    if (!this.isBrowser) return;
    try {
      localStorage.setItem(MORNING_CLUB_PASS.tokenStorageKey, token);
    } catch {
      /* private mode */
    }
  }

  clearToken(): void {
    if (!this.isBrowser) return;
    try {
      localStorage.removeItem(MORNING_CLUB_PASS.tokenStorageKey);
    } catch {
      /* private mode */
    }
  }

  login(emailOrPhone: string, password: string): Observable<string> {
    return this.http.post<unknown>(loyaUrl('Auth/login'), { emailOrPhone, password }).pipe(
      timeout(MORNING_CLUB_PASS.timeoutMs),
      map(body => {
        const token = findToken(body);
        if (!token) throw new Error('السيرفر ما رجّعش بيانات الدخول. جرّب تاني.');
        return token;
      }),
      tap(token => this.saveToken(token))
    );
  }

  register(fullName: string, email: string, phoneNumber: string, password: string): Observable<string> {
    return this.http
      .post<unknown>(loyaUrl('Auth/register'), {
        fullName,
        email,
        phoneNumber,
        password,
        role: MORNING_CLUB_PASS.customerRole,
      })
      .pipe(
        timeout(MORNING_CLUB_PASS.timeoutMs),
        switchMap(body => {
          const token = findToken(body);
          if (token) {
            this.saveToken(token);
            return of(token);
          }
          return this.login(email, password);
        })
      );
  }

  /** Resolve Bubble Hope's merchant, then the Morning Club plan. No hardcoded ids or prices. */
  morningClubPlan(): Observable<MerchantPlan> {
    return this.resolveMerchantId().pipe(
      switchMap(merchantId =>
        this.http.get<unknown>(loyaUrl(`subscription-plans/merchant/${merchantId}`)).pipe(timeout(MORNING_CLUB_PASS.timeoutMs))
      ),
      map(body => {
        const plans = asArray(unwrap(body)).map(mapPlan).filter((p): p is MerchantPlan => !!p);
        const plan =
          plans.find(p => MORNING_CLUB_PASS.planNameHint.test(`${p.nameAr} ${p.nameEn}`)) ?? plans[0];
        if (!plan) throw new Error('باقة Morning Club مش ظاهرة على Loya دلوقتي.');
        return plan;
      })
    );
  }

  merchantBranches(): Observable<string[]> {
    return this.http.get<unknown>(loyaUrl('Merchants')).pipe(
      timeout(MORNING_CLUB_PASS.timeoutMs),
      map(body => {
        const merchant = this.findMerchant(body);
        return asArray(pick(merchant, 'branches'))
          .map(b => str(b, 'branchNameAr', 'branchNameEn', 'nameAr', 'name'))
          .filter((name): name is string => !!name);
      }),
      catchError(() => of([] as string[]))
    );
  }

  subscribe(planId: number): Observable<MemberSubscription | null> {
    return this.authed(headers =>
      this.http.post<unknown>(loyaUrl(`user-subscriptions/subscribe/${planId}`), null, { headers }).pipe(
        map(body => {
          const value = unwrap(body);
          return isObject(value) ? mapSubscription(value) : null;
        })
      )
    );
  }

  bubbleHopeSubscriptions(email: string, externalUserId: string): Observable<unknown> {
    return this.http
      .post<unknown>(loyaUrl('integrations/bubble-hope/my-subscriptions'), { email, externalUserId })
      .pipe(timeout(MORNING_CLUB_PASS.timeoutMs));
  }

  linkCard(cardCode: string, phoneNumber: string, email: string, externalUserId: string | null): Observable<unknown> {
    return this.http
      .post<unknown>(loyaUrl('integrations/bubble-hope/link-card'), {
        cardCode,
        phoneNumber,
        email,
        externalUserId,
      })
      .pipe(
        timeout(MORNING_CLUB_PASS.timeoutMs),
        tap(body => {
          const token = findToken(body);
          if (token) this.saveToken(token);
        })
      );
  }

  loadMember(): Observable<PassSession> {
    return forkJoin({
      user: this.authed(headers => this.http.get<unknown>(loyaUrl('Auth/me'), { headers }).pipe(map(mapUser))),
      cards: this.authed(headers =>
        this.http.get<unknown>(loyaUrl('subscription-cards/me'), { headers }).pipe(map(body => asArray(unwrap(body)).map(mapCard)))
      ),
      subscriptions: this.authed(headers =>
        this.http
          .get<unknown>(loyaUrl('user-subscriptions/me'), { headers })
          .pipe(map(body => asArray(unwrap(body)).map(mapSubscription)))
      ),
      branches: this.merchantBranches(),
      merchantId: this.resolveMerchantId(),
    }).pipe(
      switchMap(({ user, cards, subscriptions, branches, merchantId }) => {
        const mine = subscriptions.filter(s => s.merchantId == null || s.merchantId === merchantId);
        const subscription =
          mine.find(s => s.status === 'active') ?? mine.find(s => s.status === 'pending') ?? mine[0] ?? null;
        const card =
          cards.find(c => c.merchantId == null || c.merchantId === merchantId) ?? cards[0] ?? null;
        if (!subscription?.id) {
          return of({ user, subscription, card, details: null, branches });
        }
        return this.authed(headers =>
          this.http.get<unknown>(loyaUrl(`user-subscriptions/me/${subscription.id}/details`), { headers }).pipe(map(mapDetails))
        ).pipe(
          switchMap(details => this.withPlanFallback(details)),
          map(details => ({
            user,
            subscription: details.subscription ?? subscription,
            card: details.card ?? card,
            details,
            branches,
          })),
          catchError(() =>
            this.morningClubPlan().pipe(
              map(plan => ({
                user,
                subscription,
                card,
                details: {
                  subscription,
                  benefits: plan.benefits,
                  offers: plan.offers,
                  usage: [],
                  card,
                  totalUses: null,
                  totalVisits: null,
                  lastVisitAt: null,
                },
                branches,
              })),
              catchError(() => of({ user, subscription, card, details: null, branches }))
            )
          )
        );
      })
    );
  }

  /** Turn a Bubble Hope integration payload into the same member session when it carries one. */
  sessionFromIntegration(body: unknown, fallback: LoyaUser): PassSession | null {
    const token = findToken(body);
    if (token) this.saveToken(token);
    const root = unwrap(body);
    const list = asArray(root);
    const source = list[0] ?? root;
    if (!isObject(source) && !list.length) return null;
    const details = mapDetails(body);
    const subscription = details.subscription ?? (isObject(source) ? mapSubscription(source) : null);
    const card = details.card ?? (isObject(source) ? mapCard(source) : null);
    if (!subscription?.id && !card?.number && !details.benefits.length && !details.offers.length) return null;
    const user = mapUser(body);
    return {
      user: user.fullName || user.email ? user : fallback,
      subscription,
      card,
      details: details.benefits.length || details.offers.length || details.usage.length ? details : null,
      branches: [],
    };
  }

  private withPlanFallback(details: MemberDetails): Observable<MemberDetails> {
    if (details.benefits.length || details.offers.length) return of(details);
    return this.morningClubPlan().pipe(
      map(plan => ({ ...details, benefits: plan.benefits, offers: plan.offers })),
      catchError(() => of(details))
    );
  }

  private resolveMerchantId(): Observable<number> {
    if (this.merchantId != null) return of(this.merchantId);
    return this.http.get<unknown>(loyaUrl('Merchants')).pipe(
      timeout(MORNING_CLUB_PASS.timeoutMs),
      map(body => {
        const merchant = this.findMerchant(body);
        const id = num(merchant, 'id');
        if (id == null) throw new Error('مش لاقيين حساب بابل هوب على Loya.');
        this.merchantId = id;
        return id;
      })
    );
  }

  private findMerchant(body: unknown): unknown {
    const list = asArray(unwrap(body));
    return (
      list.find(m => {
        const en = str(m, 'businessNameEn', 'nameEn', 'name') ?? '';
        const ar = str(m, 'businessNameAr', 'nameAr') ?? '';
        return en.toLowerCase() === MORNING_CLUB_PASS.merchantNameEn.toLowerCase() || ar === MORNING_CLUB_PASS.merchantNameAr;
      }) ?? null
    );
  }

  private authed<T>(call: (headers: HttpHeaders) => Observable<T>): Observable<T> {
    return defer(() => {
      const token = this.token();
      if (!token) throw new Error('سجّل دخولك الأول.');
      return call(new HttpHeaders({ Authorization: `Bearer ${token}` }));
    }).pipe(timeout(MORNING_CLUB_PASS.timeoutMs));
  }
}
