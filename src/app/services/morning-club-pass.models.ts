/** View models for the Morning Club pass. Response field names are tried in the API service. */

export type PassStatus = 'pending' | 'active' | 'suspended' | 'expired' | 'cancelled' | 'unknown';
export type BenefitKind = 'percentage' | 'fixed' | 'free' | 'special';

export interface LoyaUser {
  id: string | null;
  fullName: string;
  email: string | null;
  phoneNumber: string | null;
}

export interface MemberCard {
  id: number | null;
  number: string | null;
  qrValue: string | null;
  qrImage: string | null;
  subscriptionId: number | null;
  merchantId: number | null;
  holderName: string | null;
  status: string | null;
}

export interface MemberSubscription {
  id: number | null;
  reference: string | null;
  planId: number | null;
  planName: string | null;
  merchantId: number | null;
  status: PassStatus;
  startDate: string | null;
  endDate: string | null;
  remainingDays: number | null;
  price: number | null;
}

export interface MemberBenefit {
  key: string;
  name: string;
  description: string | null;
  kind: BenefitKind | null;
  percentage: number | null;
  fixedAmount: number | null;
  specialPrice: number | null;
  originalPrice: number | null;
  unlimited: boolean;
  limit: number | null;
  used: number | null;
  remaining: number | null;
  periodLabel: string | null;
  available: boolean | null;
  availabilityNote: string | null;
  nextAvailableAt: string | null;
  category: string | null;
  daysOfWeek: number | null;
  startTime: string | null;
  endTime: string | null;
}

export interface UsageRecord {
  key: string;
  benefitName: string;
  branchName: string | null;
  date: string | null;
  statusLabel: string;
}

export interface MemberDetails {
  subscription: MemberSubscription | null;
  benefits: MemberBenefit[];
  offers: MemberBenefit[];
  usage: UsageRecord[];
  card: MemberCard | null;
  totalUses: number | null;
  totalVisits: number | null;
  lastVisitAt: string | null;
}

export interface MerchantPlan {
  id: number;
  nameAr: string;
  nameEn: string;
  price: number | null;
  durationDays: number | null;
  benefits: MemberBenefit[];
  offers: MemberBenefit[];
}

export interface PassSession {
  user: LoyaUser;
  subscription: MemberSubscription | null;
  card: MemberCard | null;
  details: MemberDetails | null;
  branches: string[];
}

export const STATUS_LABEL: Record<PassStatus, string> = {
  pending: 'قيد التفعيل',
  active: 'نشط',
  suspended: 'موقوف',
  expired: 'منتهي',
  cancelled: 'ملغي',
  unknown: 'غير معروف',
};
