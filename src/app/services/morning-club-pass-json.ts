import { HttpErrorResponse } from '@angular/common/http';
import { TimeoutError } from 'rxjs';

/** Loose readers for Loya JSON. The OpenAPI file documents requests, not response bodies. */

export type Json = Record<string, unknown>;

export function isObject(value: unknown): value is Json {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function camelKeys<T>(value: unknown): T {
  if (Array.isArray(value)) return value.map(v => camelKeys(v)) as T;
  if (!isObject(value)) return value as T;
  const out: Json = {};
  for (const [k, v] of Object.entries(value)) out[k.charAt(0).toLowerCase() + k.slice(1)] = camelKeys(v);
  return out as T;
}

const ENVELOPES = ['data', 'result', 'value', 'items', 'payload'];

export function unwrap(body: unknown): unknown {
  let current = camelKeys<unknown>(body);
  for (let depth = 0; depth < 3 && isObject(current); depth++) {
    const inner = ENVELOPES.map(k => (current as Json)[k]).find(v => v != null);
    if (inner === undefined) break;
    current = inner;
  }
  return current;
}

export function asArray<T = Json>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (isObject(value)) {
    const inner = ENVELOPES.map(k => value[k]).find(Array.isArray);
    if (inner) return inner as T[];
  }
  return [];
}

function at(obj: unknown, path: string): unknown {
  let current: unknown = obj;
  for (const part of path.split('.')) {
    if (!isObject(current)) return undefined;
    current = current[part];
  }
  return current;
}

export function pick(obj: unknown, ...keys: string[]): unknown {
  for (const key of keys) {
    const v = at(obj, key);
    if (v != null && v !== '') return v;
  }
  return undefined;
}

export function str(obj: unknown, ...keys: string[]): string | null {
  const v = pick(obj, ...keys);
  if (typeof v === 'string') return v.trim() || null;
  if (typeof v === 'number') return String(v);
  return null;
}

export function num(obj: unknown, ...keys: string[]): number | null {
  const v = pick(obj, ...keys);
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() && Number.isFinite(Number(v))) return Number(v);
  return null;
}

export function bool(obj: unknown, ...keys: string[]): boolean | null {
  const v = pick(obj, ...keys);
  if (typeof v === 'boolean') return v;
  if (v === 'true' || v === 1) return true;
  if (v === 'false' || v === 0) return false;
  return null;
}

export function date(obj: unknown, ...keys: string[]): string | null {
  const v = str(obj, ...keys);
  if (!v || v.startsWith('0001-')) return null;
  return Number.isNaN(Date.parse(v)) ? null : v;
}

export function findToken(body: unknown, depth = 0): string | null {
  if (typeof body === 'string') return body.split('.').length === 3 ? body : null;
  if (!isObject(body) || depth > 3) return null;
  for (const [k, v] of Object.entries(body)) {
    if (typeof v === 'string' && /^(token|accessToken|access_token|jwt|jwtToken|bearerToken)$/i.test(k) && v) return v;
  }
  for (const v of Object.values(body)) {
    const found = findToken(v, depth + 1);
    if (found) return found;
  }
  return null;
}

function serverText(body: unknown): string | null {
  if (typeof body === 'string') {
    const text = body.trim();
    return text && !text.startsWith('<') && text.length <= 300 ? text : null;
  }
  if (Array.isArray(body)) {
    const parts = body
      .map(e => (typeof e === 'string' ? e : str(e, 'description', 'message', 'errorMessage')))
      .filter(Boolean);
    return parts.length ? parts.join(' — ') : null;
  }
  if (!isObject(body)) return null;

  const errors = body['errors'] ?? body['Errors'];
  if (Array.isArray(errors)) {
    const text = serverText(errors);
    if (text) return text;
  } else if (isObject(errors)) {
    const parts = Object.values(errors)
      .flatMap(v => (Array.isArray(v) ? v : [v]))
      .filter((v): v is string => typeof v === 'string');
    if (parts.length) return parts.join(' — ');
  }

  const direct = str(body, 'message', 'error', 'detail', 'errorMessage', 'title');
  if (direct && !/^One or more validation errors occurred/i.test(direct)) return direct;
  const nested = body['data'] ?? body['result'];
  return nested ? serverText(nested) : direct;
}

const ARABIC_ERRORS: readonly [RegExp, string][] = [
  [/invalid email\/phone or password/i, 'بيانات الدخول مش صحيحة.'],
  [/invalid credentials/i, 'بيانات الدخول مش صحيحة.'],
  [/already (exists|registered)|email already|phone already/i, 'البيانات دي متسجلة قبل كده.'],
  [/unauthorized/i, 'سجّل دخولك الأول.'],
  [/بيانات التكامل غير صالحة|invalid integration|integration.*(invalid|unauthorized)/i, 'سجّل دخولك برقم الموبايل أو الإيميل المسجّل وقت تفعيل الكارت في الفرع'],
];

function arabicError(text: string): string {
  return ARABIC_ERRORS.find(([re]) => re.test(text))?.[1] ?? text;
}

export function loyaErrorMessage(err: unknown, fallback = 'حصلت مشكلة، جرّب تاني.'): string {
  if (err instanceof TimeoutError) return 'السيرفر اتأخر في الرد. اتأكد من النت وجرّب تاني.';
  if (!(err instanceof HttpErrorResponse)) return err instanceof Error && err.message ? arabicError(err.message) : fallback;
  if (err.status === 0) return 'مش قادرين نوصل لسيرفر Loya دلوقتي. اتأكد من النت وجرّب تاني.';
  const text = serverText(err.error);
  if (text) return arabicError(text);
  if (err.status === 401) return 'بيانات الدخول مش صحيحة، أو الجلسة انتهت.';
  if (err.status === 403) return 'الحساب ده مش مسموح له بالعملية دي.';
  if (err.status === 404) return 'المطلوب مش موجود على السيرفر.';
  if (err.status === 409) return 'البيانات دي متسجلة قبل كده.';
  if (err.status >= 500) return 'حصلت مشكلة في السيرفر. جرّب كمان شوية.';
  return fallback;
}

export function looksRegistered(err: unknown): boolean {
  const text = loyaErrorMessage(err, '').toLowerCase();
  return /exist|already|مسجل|موجود|مستخدم/.test(text) || (err instanceof HttpErrorResponse && err.status === 409);
}

export function isIntegrationRejected(err: unknown): boolean {
  const text = err instanceof HttpErrorResponse ? `${serverText(err.error) ?? ''} ${err.status}` : loyaErrorMessage(err, '');
  return /تكامل|integration/i.test(text) || (err instanceof HttpErrorResponse && (err.status === 400 || err.status === 401 || err.status === 403));
}
