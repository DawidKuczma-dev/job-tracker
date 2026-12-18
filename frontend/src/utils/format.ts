import type { Lang } from '../i18n/translations';
import type { OfferOut } from '../types/api';

const COMPANY_BADGE_STYLES = [
  'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-400/30',
  'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-700/50 dark:text-slate-200 dark:border-slate-600/80',
  'bg-violet-50 text-violet-700 border-violet-200/80 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-400/30',
  'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/30',
  'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/30',
  'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-400/30',
];

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) % 100000;
  }
  return hash;
}

export function getCompanyBadgeStyle(name: string): string {
  return COMPANY_BADGE_STYLES[hashString(name.toLowerCase()) % COMPANY_BADGE_STYLES.length];
}

export function getMonogram(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function formatNumber(value: number, lang: Lang): string {
  return new Intl.NumberFormat(lang === 'pl' ? 'pl-PL' : 'en-US', {
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatSalaryRange(
  min: number | null,
  max: number | null,
  currency: string,
  lang: Lang
): string | null {
  const validMin = min !== null && min > 0 ? min : null;
  const validMax = max !== null && max > 0 ? max : null;

  if (validMin === null && validMax === null) return null;

  const locale = lang === 'pl' ? 'pl-PL' : 'en-US';
  const fmt = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });

  if (validMin !== null && validMax !== null) {
    if (Math.round(validMin) === Math.round(validMax)) {
      return `${fmt.format(validMin)} ${currency}`;
    }
    return `${fmt.format(validMin)} – ${fmt.format(validMax)} ${currency}`;
  }

  const single = validMin ?? validMax;
  return single !== null ? `${fmt.format(single)} ${currency}` : null;
}

export function formatOfferPlnSalary(offer: OfferOut, lang: Lang): string | null {
  return formatSalaryRange(offer.salary_min_pln, offer.salary_max_pln, 'PLN', lang);
}

export function formatOfferOriginalSalary(offer: OfferOut, lang: Lang): string | null {
  if (!offer.salary_currency || offer.salary_currency.toUpperCase() === 'PLN') {
    return null;
  }
  return formatSalaryRange(
    offer.salary_min,
    offer.salary_max,
    offer.salary_currency.toUpperCase(),
    lang
  );
}

export function formatDate(iso: string | null, lang: Lang): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(lang === 'pl' ? 'pl-PL' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatSourceLabel(source: string): string {
  const map: Record<string, string> = {
    solidjobs: 'Solid.jobs',
    justjoinit: 'JustJoin.it',
    remotive: 'Remotive',
    jobicy: 'Jobicy',
  };
  return map[source.toLowerCase()] ?? source;
}

export function isSafeHttpUrl(url: string | null): boolean {
  if (!url) return false;
  return /^https?:\/\//i.test(url.trim());
}
