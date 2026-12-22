/**
 * Loya API for the Morning Club member pass.
 *
 * The live Loya server used by the Loya dashboard and Forto Pass is site8.
 * site12 (named in an earlier note) answers 404 for /api/Merchants, so it is not used.
 * The browser calls the absolute URL: site8 already allows this site's origin.
 * Bubble Hope's merchant id and the Morning Club plan are resolved at runtime
 * from GET /api/Merchants and GET /api/subscription-plans/merchant/{id}.
 */
export const MORNING_CLUB_PASS = {
  loyaApiBaseUrl: 'https://alhendalcompany-001-site8.jtempurl.com',
  merchantNameEn: 'Bubble Hope',
  merchantNameAr: 'بابل هوب',
  planNameHint: /morning|صباح|بابل/i,
  customerRole: 'User',
  tokenStorageKey: 'bh.morning-club.loya-token',
  timeoutMs: 15_000,
  whatsappUrl: 'https://wa.me/201006767722',
} as const;

export function loyaUrl(path: string): string {
  return `${MORNING_CLUB_PASS.loyaApiBaseUrl}/api/${path.replace(/^\//, '')}`;
}

export function isLoyaRequest(url: string): boolean {
  return url.startsWith(MORNING_CLUB_PASS.loyaApiBaseUrl);
}
