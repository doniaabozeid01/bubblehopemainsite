/**
 * Loya x Bubble Hope — Morning Club.
 *
 * Single source of truth for the homepage section, the /morning-club page, the top marquee item,
 * the Kids Area callout and the timed ad modal. Edit prices, branches and rules here only.
 * Copy is bilingual: `ar` is Egyptian Arabic (primary), `en` is the supporting language.
 */

export type Lang = 'ar' | 'en';

export interface Bi {
  ar: string;
  en: string;
}

// ---------------------------------------------------------------------------
// Config & assets
// ---------------------------------------------------------------------------

export interface LoyaMorningClubConfig {
  /** Master toggle: off hides the section, the marquee item, the callout and the modal slot. */
  enabled: boolean;
  /** Alternate the timed ad modal between Rabehni and Loya (never two popups in one session). */
  enableModalRotation: boolean;
  /** Paths under src/assets. */
  mockupImagePath: string;
  previewVideoWebmPath: string;
  previewVideoMp4Path: string;
  previewPosterPath: string;
  route: string;
}

export const LOYA_MORNING_CLUB_CONFIG: LoyaMorningClubConfig = {
  enabled: true,
  enableModalRotation: true,
  mockupImagePath: 'assets/images/loya-card-mockup.webp',
  previewVideoWebmPath: 'assets/videos/loya-card-preview.webm',
  previewVideoMp4Path: 'assets/videos/loya-card-preview.mp4',
  previewPosterPath: 'assets/images/loya-card-preview-poster.webp',
  route: '/morning-club',
};

export const LOYA_BRAND_COLORS = {
  magenta: '#E11D6B',
  magentaDeep: '#D81B60',
  coral: '#FF5C8A',
  white: '#FFFFFF',
} as const;

// ---------------------------------------------------------------------------
// Core offer
// ---------------------------------------------------------------------------

export const LOYA_OFFER = {
  title: { ar: 'Loya Morning Club', en: 'Loya Morning Club' } as Bi,
  issuer: {
    ar: 'صادر من Loya | يُستخدم حصريًا في Bubble Hope',
    en: 'Issued by Loya | Redeemable exclusively at Bubble Hope',
  } as Bi,
  price: 99,
  validityDays: 30,
  priceLabel: { ar: '99 جنيه / 30 يوم', en: '99 EGP / 30 days' } as Bi,
  tagline: {
    ar: 'كارت واحد.. 4 أسباب تزورنا كل يوم',
    en: 'One card. Four reasons to visit.',
  } as Bi,
  dineInOnly: { ar: 'داخل الفرع فقط', en: 'Dine-in only' } as Bi,
  pilot: { ar: 'فترة تجريبية في فرعين', en: '30-day pilot · 2 branches' } as Bi,
};

export interface LoyaBranch {
  id: 'hadayek' | 'fuelup';
  name: Bi;
  detail: Bi;
  hasPlay: boolean;
}

/** Pilot branches — add or remove entries here. */
export const LOYA_BRANCHES: LoyaBranch[] = [
  {
    id: 'hadayek',
    name: { ar: 'حدائق أكتوبر', en: 'Hadayek October' },
    detail: { ar: 'كافيه + Little Hope Kids Area', en: 'Café + Little Hope Kids Area' },
    hasPlay: true,
  },
  {
    id: 'fuelup',
    name: { ar: 'Fuel Up 2 أكتوبر', en: 'Fuel Up 2 October' },
    detail: { ar: 'كافيه فقط', en: 'Café only' },
    hasPlay: false,
  },
];

// ---------------------------------------------------------------------------
// Offers
// ---------------------------------------------------------------------------

export interface LoyaOfferItem {
  name: Bi;
  price: number;
  /** What the combo includes, when known. */
  includes?: Bi;
  tag?: Bi;
}

export type LoyaPillarId = 'morning' | 'study' | 'chill' | 'family';

export interface LoyaPillar {
  id: LoyaPillarId;
  title: Bi;
  /** Short label for the tab / compact card. */
  short: Bi;
  icon: string; // bootstrap-icons class
  schedule: Bi;
  limit: Bi;
  note?: Bi;
  items: LoyaOfferItem[];
  /** Extra group of items under the main list (Sip & Chill sharing specials). */
  extraTitle?: Bi;
  extraItems?: LoyaOfferItem[];
}

const MORNING: LoyaPillar = {
  id: 'morning',
  title: { ar: 'عروض الفطار', en: 'Morning Deals' },
  short: { ar: 'عروض الفطار', en: 'Morning Deals' },
  icon: 'bi-sunrise-fill',
  schedule: { ar: 'يوميًا من 7 ص لـ 1 م', en: 'Daily · 7 am – 1 pm' },
  limit: { ar: 'فطار واحد في اليوم', en: '1 breakfast redemption per day' },
  items: [
    {
      name: { ar: 'فطار', en: 'Breakfast' },
      includes: { ar: 'قهوة + كرواسون', en: 'Coffee + Croissant' },
      price: 79,
    },
    {
      name: { ar: 'فطار لاتنين', en: 'Morning Together' },
      includes: { ar: '2 قهوة + 2 كرواسون', en: '2 Coffees + 2 Croissants' },
      price: 149,
    },
  ],
};

const STUDY: LoyaPillar = {
  id: 'study',
  title: { ar: 'مذاكرة وقهوة للطلاب', en: 'Study & Sip' },
  short: { ar: 'مذاكرة وقهوة', en: 'Study & Sip' },
  icon: 'bi-mortarboard-fill',
  schedule: { ar: 'الأحد – الخميس · 10 ص لـ 10 م', en: 'Sun – Thu · 10 am – 10 pm' },
  limit: { ar: 'عرض واحد للفرد في اليوم', en: '1 individual student offer per day' },
  note: {
    ar: 'لازم كارنيه الطالب. الواي فاي والشحن متاحين في الفروع اللي فيها الخدمة.',
    en: 'Student ID required. Wi-Fi & charging where available.',
  },
  items: [
    { name: { ar: 'قهوة الطلبة', en: 'Student Coffee' }, includes: { ar: 'لاتيه سخن أو مثلج', en: 'Hot or Iced Latte' }, price: 59 },
    { name: { ar: 'فطار الكامبس', en: 'Campus Breakfast' }, includes: { ar: 'قهوة + كرواسون', en: 'Coffee + Croissant' }, price: 79 },
    { name: { ar: 'بريك المذاكرة', en: 'Study Break' }, includes: { ar: 'لاتيه + براوني/مافن', en: 'Latte + Brownie/Muffin' }, price: 99 },
    { name: { ar: 'بوبا آند بايت', en: 'Boba & Bite' }, includes: { ar: 'بابل تي مختار + براوني/مافن', en: 'Selected Bubble Tea + Brownie/Muffin' }, price: 129 },
    { name: { ar: 'مذاكرة سوا', en: 'Study Together' }, includes: { ar: '2 لاتيه + 2 براوني/مافن', en: '2 Lattes + 2 Brownies/Muffins' }, price: 179 },
  ],
};

const CHILL: LoyaPillar = {
  id: 'chill',
  title: { ar: 'خروجة الصحاب', en: 'Sip & Chill' },
  short: { ar: 'خروجة الصحاب', en: 'Sip & Chill' },
  icon: 'bi-cup-straw',
  schedule: { ar: 'الأحد – الخميس · 2 م لـ 7 م', en: 'Sun – Thu · 2 pm – 7 pm' },
  limit: { ar: 'لكل الأعضاء النشطين', en: 'All active members' },
  items: [
    { name: { ar: 'موهيتو بريك', en: 'Mojito Break' }, price: 69 },
    { name: { ar: 'بوبا بريك', en: 'Boba Break' }, price: 89 },
    { name: { ar: 'بوبا لاتيه بريك', en: 'Boba Latte Break' }, price: 99 },
    { name: { ar: 'شيل آند بليند', en: 'Chill & Blend' }, price: 99 },
    { name: { ar: 'بوبا آند بايت', en: 'Boba & Bite' }, includes: { ar: 'بابل تي مختار + براوني/مافن', en: 'Selected Bubble Tea + Brownie/Muffin' }, price: 129 },
    { name: { ar: 'بوبا بيستيز', en: 'Boba Besties' }, price: 169, includes: { ar: '2 بابل تي', en: '2 Bubble Teas' } },
    { name: { ar: 'شيل توجيذر', en: 'Chill Together' }, price: 249, includes: { ar: '2 بليندد + فادج', en: '2 Blended + Fudge' } },
  ],
  extraTitle: { ar: 'عروض المشاركة', en: 'Sharing Specials' },
  extraItems: [
    { name: { ar: 'سويت شيل', en: 'Sweet Chill' }, price: 109, includes: { ar: 'موهيتو + براوني/مافن', en: 'Mojito + Brownie/Muffin' } },
    { name: { ar: 'موهيتو بيستيز', en: 'Mojito Besties' }, price: 119, includes: { ar: '2 موهيتو', en: '2 Mojitos' } },
    { name: { ar: 'ميكس آند ماتش', en: 'Mix & Match' }, price: 149, includes: { ar: 'بابل تي + موهيتو', en: 'Bubble Tea + Mojito' } },
    { name: { ar: 'بوبا سكواد', en: 'Boba Squad' }, price: 249, includes: { ar: '3 بابل تي', en: '3 Bubble Teas' } },
  ],
};

export interface LoyaFamilyPackage {
  code: string;
  name: Bi;
  price: number;
  includes: Bi[];
}

export interface LoyaFamilyBranchMenu {
  branchId: LoyaBranch['id'];
  title: Bi;
  packages: LoyaFamilyPackage[];
}

export const LOYA_FAMILY_MENUS: LoyaFamilyBranchMenu[] = [
  {
    branchId: 'hadayek',
    title: { ar: 'حدائق أكتوبر (مع Little Hope Play)', en: 'Hadayek October (with Little Hope Play)' },
    packages: [
      {
        code: 'FP01',
        name: { ar: 'ميني', en: 'Mini' },
        price: 249,
        includes: [
          { ar: '2 لاتيه', en: '2 Lattes' },
          { ar: '1 مشروب أطفال', en: '1 Kids Drink' },
          { ar: '1 براوني/مافن', en: '1 Brownie/Muffin' },
          { ar: 'دخول بلاي واحد', en: '1 Play Admission' },
        ],
      },
      {
        code: 'FP02',
        name: { ar: 'فيستا', en: 'Fiesta' },
        price: 399,
        includes: [
          { ar: '2 لاتيه', en: '2 Lattes' },
          { ar: '2 مشروب أطفال', en: '2 Kids Drinks' },
          { ar: '1 براوني/مافن + فادج', en: '1 Brownie/Muffin + Fudge' },
          { ar: 'دخولين بلاي', en: '2 Play Admissions' },
        ],
      },
      {
        code: 'FP03',
        name: { ar: 'فيست', en: 'Feast' },
        price: 499,
        includes: [
          { ar: '2 لاتيه', en: '2 Lattes' },
          { ar: '2 مشروب أطفال', en: '2 Kids Drinks' },
          { ar: '2 كرواسون', en: '2 Croissants' },
          { ar: '1 براوني/مافن + مولتن كيك', en: '1 Brownie/Muffin + Molten Cake' },
          { ar: 'دخولين بلاي', en: '2 Play Admissions' },
        ],
      },
    ],
  },
  {
    branchId: 'fuelup',
    title: { ar: 'Fuel Up 2 أكتوبر (كافيه فقط)', en: 'Fuel Up 2 October (Café Only)' },
    packages: [
      {
        code: 'FC01',
        name: { ar: 'سويت تايم', en: 'Sweet Time' },
        price: 199,
        includes: [
          { ar: '2 لاتيه', en: '2 Lattes' },
          { ar: '1 مشروب أطفال', en: '1 Kids Drink' },
          { ar: '1 براوني/مافن', en: '1 Brownie/Muffin' },
        ],
      },
      {
        code: 'FC02',
        name: { ar: 'شيرينج', en: 'Sharing' },
        price: 299,
        includes: [
          { ar: '2 لاتيه', en: '2 Lattes' },
          { ar: '2 مشروب أطفال', en: '2 Kids Drinks' },
          { ar: '2 براوني/مافن', en: '2 Brownies/Muffins' },
        ],
      },
      {
        code: 'FC03',
        name: { ar: 'تشوكليت فيست', en: 'Chocolate Feast' },
        price: 349,
        includes: [
          { ar: '2 لاتيه', en: '2 Lattes' },
          { ar: '2 مشروب أطفال', en: '2 Kids Drinks' },
          { ar: '1 براوني/مافن', en: '1 Brownie/Muffin' },
          { ar: '1 مولتن كيك', en: '1 Molten Cake' },
        ],
      },
    ],
  },
];

export const LOYA_SWEET_EXTRAS = {
  title: { ar: 'إضافات حلوة', en: 'Sweet Extras' } as Bi,
  note: {
    ar: 'لحد إضافتين داخل الفرع مع باقة العيلة',
    en: 'Max 2 dine-in add-ons with a Family Package',
  } as Bi,
  items: [
    { name: { ar: 'كرواسون', en: 'Croissant' }, price: 45 },
    { name: { ar: 'براوني/مافن', en: 'Brownie/Muffin' }, price: 69 },
    { name: { ar: 'فادج', en: 'Fudge' }, price: 79 },
    { name: { ar: 'مولتن كيك', en: 'Molten Cake' }, price: 99 },
  ] as LoyaOfferItem[],
};

export interface LoyaUpgrade {
  name: Bi;
  /** null = included. */
  price: number | null;
}

export const LOYA_UPGRADES = {
  title: { ar: 'ترقيات الباقة', en: 'Package Upgrades' } as Bi,
  note: { ar: 'على الأحجام والمشروبات المعتمدة', en: 'Approved sizes & drinks' } as Bi,
  items: [
    { name: { ar: 'لاتيه سخن/مثلج', en: 'Hot/Iced Latte' }, price: null },
    { name: { ar: 'موهيتو مختار', en: 'Selected Mojito' }, price: 10 },
    { name: { ar: 'بابل تي مختار', en: 'Selected Bubble Tea' }, price: 25 },
    { name: { ar: 'بليندد مختار', en: 'Selected Blended' }, price: 35 },
    { name: { ar: 'براوني/مافن ← فادج', en: 'Brownie/Muffin → Fudge' }, price: 15 },
    { name: { ar: 'براوني/مافن ← مولتن كيك', en: 'Brownie/Muffin → Molten Cake' }, price: 30 },
    { name: { ar: 'فادج ← مولتن كيك', en: 'Fudge → Molten Cake' }, price: 20 },
  ] as LoyaUpgrade[],
};

const FAMILY: LoyaPillar = {
  id: 'family',
  title: { ar: 'جمعة العيلة', en: 'Family Friday' },
  short: { ar: 'جمعة العيلة', en: 'Family Friday' },
  icon: 'bi-people-fill',
  schedule: { ar: 'كل جمعة · 12 ظ لـ 6 م', en: 'Fridays · 12 pm – 6 pm' },
  limit: { ar: 'باقة واحدة لكل أسرة', en: '1 package per household' },
  items: LOYA_FAMILY_MENUS.flatMap(m =>
    m.packages.map(p => ({ name: p.name, price: p.price }))
  ),
};

export const LOYA_PILLARS: LoyaPillar[] = [MORNING, STUDY, CHILL, FAMILY];

/** Lowest price of a pillar, used for the "From X EGP" chips. */
export function pillarFromPrice(pillar: LoyaPillar): number {
  const all = [...pillar.items, ...(pillar.extraItems ?? [])];
  return Math.min(...all.map(i => i.price));
}

// ---------------------------------------------------------------------------
// Everyday privileges & weekly calendar
// ---------------------------------------------------------------------------

export interface LoyaPrivilege {
  icon: string;
  title: Bi;
  detail: Bi;
  /** Big number shown on the card, e.g. "15%". */
  value: Bi;
  branchNote?: Bi;
}

export const LOYA_PRIVILEGES: LoyaPrivilege[] = [
  {
    icon: 'bi-cup-hot-fill',
    title: { ar: 'القهوة السخنة والمثلجة', en: 'Hot & Iced Coffee' },
    detail: { ar: 'على الأسعار العادية', en: 'On regular-priced items' },
    value: { ar: 'خصم 15%', en: '15% off' },
  },
  {
    icon: 'bi-cup-straw',
    title: { ar: 'المشروبات', en: 'Drinks' },
    detail: {
      ar: 'بابل تي، موكتيل، بليندد، فرابيه والمشروبات الجديدة',
      en: 'Bubble tea, mocktails, blended, frappe & new drinks',
    },
    value: { ar: 'خصم 10%', en: '10% off' },
  },
  {
    icon: 'bi-cake2-fill',
    title: { ar: 'حاجات حلوة أكتر', en: 'More Treats' },
    detail: {
      ar: 'حلويات، وافل، ميرشانديز والمنتجات الجديدة',
      en: 'Desserts, waffles, merchandise & new arrivals',
    },
    value: { ar: 'خصم 10%', en: '10% off' },
  },
  {
    icon: 'bi-balloon-heart-fill',
    title: { ar: 'Little Hope Kids Area', en: 'Little Hope Kids Area' },
    detail: {
      ar: 'دخول بـ 99 ج بدل 150 ج كل يوم، و79 ج يوم الإثنين',
      en: '99 EGP daily instead of 150 EGP, and 79 EGP on Mondays',
    },
    value: { ar: '99 ج', en: '99 EGP' },
    branchNote: { ar: 'حدائق أكتوبر فقط', en: 'Hadayek October only' },
  },
];

export const LOYA_PRIVILEGES_NOTE: Bi = {
  ar: 'الخصومات على الأصناف بسعرها العادي، ومش بتتجمع مع أي عرض تاني.',
  en: 'Discounts apply to regular-priced items and cannot be stacked.',
};

export interface LoyaWeekDay {
  id: 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';
  day: Bi;
  offer: Bi;
  highlight?: boolean;
  branchNote?: Bi;
}

export const LOYA_WEEK: LoyaWeekDay[] = [
  { id: 'sun', day: { ar: 'الأحد', en: 'Sun' }, offer: { ar: 'خصم 25% على قهوة مختارة', en: '25% off selected coffee' } },
  {
    id: 'mon',
    day: { ar: 'الإثنين', en: 'Mon' },
    offer: { ar: 'دخول Kids Area بـ 79 ج', en: 'Kids admission 79 EGP' },
    branchNote: { ar: 'حدائق أكتوبر', en: 'Hadayek October' },
  },
  { id: 'tue', day: { ar: 'الثلاثاء', en: 'Tue' }, offer: { ar: 'خصم 25% على حلويات مختارة', en: '25% off selected desserts' } },
  { id: 'wed', day: { ar: 'الأربعاء', en: 'Wed' }, offer: { ar: 'المشروب التاني المختار بنص السعر', en: 'Second selected drink 50% off' } },
  { id: 'thu', day: { ar: 'الخميس', en: 'Thu' }, offer: { ar: 'خصم 20% على مشروبات مختارة من المنيو', en: '20% off selected menu drinks' } },
  { id: 'fri', day: { ar: 'الجمعة', en: 'Fri' }, offer: { ar: 'باقات جمعة العيلة', en: 'Family Friday packages' }, highlight: true },
  { id: 'sat', day: { ar: 'السبت', en: 'Sat' }, offer: { ar: 'عرض مفاجأة بيتغير', en: 'Rotating surprise offer' } },
];

// ---------------------------------------------------------------------------
// Journey, rules, printed card note
// ---------------------------------------------------------------------------

export const LOYA_STEPS: Bi[] = [
  {
    ar: 'اشترك وفعّل كارت PVC الفعلي في أي فرع مشارك.',
    en: 'Join & activate your physical PVC card at a participating branch.',
  },
  {
    ar: 'زور حدائق أكتوبر أو Fuel Up 2 أكتوبر واختار العرض المناسب.',
    en: 'Visit Hadayek October or Fuel Up 2 October and pick an eligible offer.',
  },
  {
    ar: 'وري الـ QR Code أو رقم الكارت للكاشير.',
    en: 'Show your QR Code or Card ID at the cashier.',
  },
  {
    ar: 'ارجع طول الشهر واستمتع بالعروض اليومية والأسبوعية (صلاحية 30 يوم).',
    en: 'Return all month to unlock daily deals & weekly offers (30 days validity).',
  },
  {
    ar: 'جدّد الكارت من الفرع لما يخلص (مفيش تجديد تلقائي).',
    en: 'Renew at the branch when it ends (no automatic renewal).',
  },
];

export interface LoyaRule {
  icon: string;
  text: Bi;
  /** Rules that must be unmistakable. */
  critical?: boolean;
}

export const LOYA_RULES: LoyaRule[] = [
  {
    icon: 'bi-shop',
    critical: true,
    text: {
      ar: 'العروض داخل الفرع (Dine-in) فقط — مش كود خصم للطلب أونلاين أو الدليفري.',
      en: 'Dine-in only — this is not a checkout promo code for online or delivery orders.',
    },
  },
  {
    icon: 'bi-slash-circle-fill',
    critical: true,
    text: {
      ar: 'مفيش دمج مع أي خصم أو كود تاني (زي HOPE20).',
      en: 'No stacking with other discounts or codes (e.g. HOPE20).',
    },
  },
  {
    icon: 'bi-person-badge-fill',
    text: {
      ar: 'الكارت شخصي ولازم صاحب الكارت يكون موجود (ممكن العيلة ترافقه).',
      en: 'Personal card — the cardholder must be present (family may accompany).',
    },
  },
  {
    icon: 'bi-calendar-check-fill',
    text: {
      ar: 'الحدود اليومية: فطار واحد في اليوم، وعرض طلبة/شباب واحد في اليوم، وباقة Family Friday واحدة لكل أسرة.',
      en: 'Daily limits: 1 breakfast per day, 1 individual student/youth offer per day, 1 Family Friday package per household.',
    },
  },
  {
    icon: 'bi-arrow-repeat',
    text: {
      ar: 'الاشتراك غير قابل للاسترداد، ومينفعش يتجدد أو يتمدد أوتوماتيك.',
      en: 'Non-refundable, and the card cannot be reloaded or extended automatically.',
    },
  },
  {
    icon: 'bi-exclamation-triangle-fill',
    text: {
      ar: 'لو الكارت ضاع بلّغ Loya فورًا لإيقافه وطلب الدعم.',
      en: 'If your card is lost, report it to Loya immediately for blocking & support.',
    },
  },
];

export const LOYA_PRINTED_CARD_NOTE = {
  title: { ar: 'ملحوظة عن الكارت المطبوع', en: 'Note on the printed card' } as Bi,
  printed: {
    ar: 'One breakfast per day 7am–1pm • Bubble Hope branches',
    en: 'One breakfast per day 7am–1pm • Bubble Hope branches',
  } as Bi,
  body: {
    ar: 'الكارت الحالي مطبوع على ظهره الشروط الأصلية للفطار ("فطار واحد في اليوم 7 ص – 1 م • فروع Bubble Hope"). خلال الفترة التجريبية (30 يوم) في حدائق أكتوبر و Fuel Up 2 أكتوبر، نفس الكارت بيفتح تلقائيًا كل مزايا Morning Club الموسّعة الموضحة في الصفحة دي.',
    en: 'The current physical card carries the original breakfast terms printed on its back ("One breakfast per day 7am–1pm • Bubble Hope branches"). During the 30-day pilot at Hadayek October & Fuel Up 2 October, the same card automatically unlocks ALL the expanded Morning Club privileges described on this page.',
  } as Bi,
};

// ---------------------------------------------------------------------------
// Cross-promo copy (Kids Area callout, marquee)
// ---------------------------------------------------------------------------

export const LOYA_KIDS_CALLOUT = {
  text: {
    ar: 'دخول منطقة الأطفال بـ 99 ج بدل 150 ج، و79 ج يوم الإثنين',
    en: 'Kids Area entry for 99 EGP instead of 150, and 79 EGP on Mondays',
  } as Bi,
  title: { ar: 'دخول منطقة الأطفال', en: 'Kids Area entry' } as Bi,
  price: '99',
  was: '150',
  currency: { ar: 'ج', en: 'EGP' } as Bi,
  note: { ar: 'مع كارت Loya · و79 ج يوم الإثنين', en: 'with the Loya card · 79 EGP on Mondays' } as Bi,
  cta: { ar: 'اعرف التفاصيل', en: 'See details' } as Bi,
  fragment: 'family-friday',
};

export const LOYA_MARQUEE: Bi = {
  ar: 'Loya Morning Club — كارت واحد بـ 99 جنيه / 30 يوم لعروض الفطار والمذاكرة وخروجة الصحاب وجمعة العيلة',
  en: 'Loya Morning Club — one card, 99 EGP / 30 days: breakfast, study, friends & family offers',
};

// ---------------------------------------------------------------------------
// UI copy
// ---------------------------------------------------------------------------

export const LOYA_COPY = {
  badgeFor: { ar: 'مقابل', en: 'for' } as Bi,
  seoTitle: {
    ar: 'Loya Morning Club | كارت عروض الفطار والمذاكرة والعيلة في Bubble Hope',
    en: 'Loya Morning Club | Breakfast, study, friends & family offers at Bubble Hope',
  } as Bi,
  seoDescription: {
    ar: 'كارت Loya Morning Club بـ 99 جنيه لمدة 30 يوم: عروض فطار، مذاكرة، خروجة الصحاب وجمعة العيلة في حدائق أكتوبر و Fuel Up 2 أكتوبر.',
    en: 'Loya Morning Club card, 99 EGP for 30 days: breakfast, study, friends & Family Friday offers at Hadayek October & Fuel Up 2 October.',
  } as Bi,
  eyebrow: { ar: 'Loya × Bubble Hope', en: 'Loya × Bubble Hope' } as Bi,
  explore: { ar: 'اكتشف كل المزايا', en: 'Explore Morning Club' } as Bi,
  fromPrice: { ar: 'من', en: 'From' } as Bi,
  currency: { ar: 'ج', en: 'EGP' } as Bi,
  days: { ar: 'يوم', en: 'DAYS' } as Bi,
  perDay: { ar: 'يوميًا', en: 'daily' } as Bi,
  homeLead: {
    ar: 'كارت واحد من Loya بـ 99 جنيه / 30 يوم بيفتحلك عروض الفطار والمذاكرة وخروجة الصحاب وجمعة العيلة في Bubble Hope.',
    en: 'One Loya card for 99 EGP / 30 days unlocks breakfast, study, friends and family offers at Bubble Hope.',
  } as Bi,
  pilotLabel: { ar: 'الفروع التجريبية', en: 'Pilot branches' } as Bi,
  pilotBadge: { ar: 'فترة تجريبية', en: 'Pilot' } as Bi,
  modalSkip: { ar: 'اكتشف الكارت', en: 'Discover the card' } as Bi,
  modalHeadline: {
    ar: 'كارت Loya Morning Club\nبـ 99 جنيه بس لمدة 30 يوم',
    en: 'Loya Morning Club\n99 EGP for 30 days',
  } as Bi,
  modalSub: {
    ar: 'فطار، مذاكرة، خروجة الصحاب وجمعة العيلة — كل ده في كارت واحد في حدائق أكتوبر و Fuel Up 2 أكتوبر.',
    en: 'Breakfast, study, friends and family — one card at Hadayek October & Fuel Up 2 October.',
  } as Bi,
  modalFoot: {
    ar: 'داخل الفرع فقط • مفيش دمج مع خصومات تانية • فترة تجريبية محدودة',
    en: 'Dine-in only • No stacking • Limited pilot',
  } as Bi,
  modalBadge: { ar: 'عرض خاص × Bubble Hope', en: 'Special offer × Bubble Hope' } as Bi,

  page: {
    heroLead: {
      ar: 'اشترك مرة واحدة، وارجع كل يوم. فطار الصبح، قهوة المذاكرة، لمّة الصحاب وجمعة العيلة — كلها بكارت واحد.',
      en: 'Join once, visit every day. Morning breakfast, study coffee, friends hang-outs and Family Friday — all on one card.',
    } as Bi,
    jumpOffers: { ar: 'العروض', en: 'Offers' } as Bi,
    jumpPrivileges: { ar: 'المزايا اليومية', en: 'Privileges' } as Bi,
    jumpCard: { ar: 'الكارت', en: 'The card' } as Bi,
    jumpRules: { ar: 'الشروط', en: 'Rules' } as Bi,
    offersEyebrow: { ar: '4 أسباب', en: 'Four reasons' } as Bi,
    offersTitle: { ar: 'اختار العرض المناسب ليك', en: 'Pick your offer' } as Bi,
    branchToggle: { ar: 'اختار الفرع', en: 'Choose branch' } as Bi,
    whenLabel: { ar: 'الميعاد', en: 'When' } as Bi,
    limitLabel: { ar: 'الحد', en: 'Limit' } as Bi,
    includesLabel: { ar: 'تشمل', en: 'Includes' } as Bi,
    packagesLabel: { ar: 'الباقات', en: 'Packages' } as Bi,
    showAll: { ar: 'عرض الكل', en: 'Show all' } as Bi,
    hide: { ar: 'إخفاء', en: 'Hide' } as Bi,
    included: { ar: 'مشمول', en: 'Included' } as Bi,
    privilegesEyebrow: { ar: 'كل يوم', en: 'Every day' } as Bi,
    privilegesTitle: { ar: 'مزايا يومية بمجرد ما تعرض الكارت', en: 'Everyday privileges with your card' } as Bi,
    weekEyebrow: { ar: 'أسبوعك', en: 'Your week' } as Bi,
    weekTitle: { ar: 'جدول العروض الأسبوعي', en: 'Weekly campaign calendar' } as Bi,
    today: { ar: 'النهاردة', en: 'Today' } as Bi,
    cardEyebrow: { ar: 'الكارت الحقيقي', en: 'The real card' } as Bi,
    cardTitle: { ar: 'كارت PVC لامع.. وخمس خطوات بس', en: 'A glossy PVC card. Five easy steps.' } as Bi,
    videoLabel: { ar: 'فيديو الكارت الفعلي', en: 'Preview of the physical card' } as Bi,
    activate: { ar: 'اسأل عن الكارت وفعّله في الفروع المشاركة', en: 'Ask about the card and activate it at a participating branch' } as Bi,
    rulesEyebrow: { ar: 'اعرف قبل ما تيجي', en: 'Good to know' } as Bi,
    rulesTitle: { ar: 'الشروط والأحكام', en: 'Terms & rules' } as Bi,
    unmistakableDine: { ar: 'داخل الفرع فقط', en: 'DINE-IN ONLY' } as Bi,
    unmistakableStack: { ar: 'مفيش دمج مع خصومات', en: 'NO STACKING' } as Bi,
    backHome: { ar: 'الرئيسية', en: 'Home' } as Bi,
    nextStep: { ar: 'الخطوة', en: 'Step' } as Bi,
  },
};

export const LOYA_SESSION_KEYS = {
  modalLast: 'bh-promo-last',
  modalLoyaSnooze: 'loya-promo-snooze-until',
} as const;

/** URL fragments on /morning-club: each opens the matching offer tab. */
export const LOYA_PILLAR_FRAGMENTS: Record<LoyaPillarId, string> = {
  morning: 'morning-deals',
  study: 'study-sip',
  chill: 'sip-chill',
  family: 'family-friday',
};

