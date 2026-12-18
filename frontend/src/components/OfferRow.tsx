import {
  Bookmark,
  BookmarkCheck,
  Building2,
  Clock,
  ExternalLink,
  Globe,
  MapPin,
} from 'lucide-react';
import type { Lang } from '../i18n/translations';
import { translations } from '../i18n/translations';
import type { OfferOut } from '../types/api';
import {
  formatDate,
  formatOfferOriginalSalary,
  formatOfferPlnSalary,
  formatSourceLabel,
  getCompanyBadgeStyle,
  getMonogram,
} from '../utils/format';

interface OfferRowProps {
  offer: OfferOut;
  lang: Lang;
  isSaved: boolean;
  isSaving: boolean;
  onToggleSave: (offerId: number) => void;
}

const LEVEL_BADGE_STYLE: Record<string, string> = {
  intern:
    'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-500/10 dark:text-sky-300 dark:border-sky-400/25',
  junior:
    'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-400/25',
  mid: 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-500/10 dark:text-indigo-300 dark:border-indigo-400/25',
  senior:
    'bg-violet-50 text-violet-700 border-violet-200/80 dark:bg-violet-500/10 dark:text-violet-300 dark:border-violet-400/25',
};

export function OfferRow({ offer, lang, isSaved, isSaving, onToggleSave }: OfferRowProps) {
  const t = translations[lang].offers;
  const plnSalary = formatOfferPlnSalary(offer, lang);
  const originalSalary = formatOfferOriginalSalary(offer, lang);
  const visibleTechs = offer.technologies.slice(0, 3);
  const extraTechCount = Math.max(0, offer.technologies.length - 3);
  const levelClass = offer.experience_level
    ? (LEVEL_BADGE_STYLE[offer.experience_level.toLowerCase()] ??
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-700/50 dark:text-slate-300 dark:border-slate-600')
    : '';

  return (
    <article
      tabIndex={0}
      className="group relative rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 transition-all duration-200 hover:z-10 hover:border-indigo-300 hover:shadow-md hover:shadow-slate-200/60 focus:outline-none focus-within:z-10 focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-500/15 dark:border-slate-800 dark:bg-[#1E293B] dark:hover:border-indigo-500/50 dark:hover:shadow-black/30"
    >
      {/* Compact main row */}
      <div className="flex items-center gap-3">
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-xs font-semibold ${getCompanyBadgeStyle(
            offer.company_name
          )}`}
        >
          {getMonogram(offer.company_name)}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <h3 className="truncate text-sm font-semibold text-slate-900 transition-colors group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-400">
              {offer.title}
            </h3>
            {offer.experience_level && (
              <span
                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide ${levelClass}`}
              >
                {offer.experience_level}
              </span>
            )}
          </div>

          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1 truncate font-medium text-slate-600 dark:text-slate-300">
              <Building2 className="h-3 w-3 shrink-0 text-slate-400" />
              {offer.company_name}
            </span>
            {offer.location && (
              <span className="inline-flex items-center gap-1 truncate">
                <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                {offer.location}
              </span>
            )}
            <span className="hidden text-slate-400 dark:text-slate-500 sm:inline">
              · {formatSourceLabel(offer.source)}
            </span>
          </div>
        </div>

        {/* Compact tech pills */}
        <div className="hidden items-center gap-1 xl:flex">
          {visibleTechs.map((tech) => (
            <span
              key={tech}
              className="rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300"
            >
              {tech}
            </span>
          ))}
          {extraTechCount > 0 && (
            <span className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              +{extraTechCount}
            </span>
          )}
        </div>

        {/* Salary */}
        <div className="hidden shrink-0 sm:block sm:w-44 sm:text-right">
          {plnSalary ? (
            <span className="inline-flex rounded-md border border-indigo-200/80 bg-indigo-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-indigo-700 transition-colors group-hover:border-[#4F46E5] group-hover:bg-[#4F46E5] group-hover:text-white dark:border-indigo-400/25 dark:bg-indigo-500/15 dark:text-indigo-300 dark:group-hover:bg-indigo-500 dark:group-hover:text-white">
              {plnSalary}
            </span>
          ) : (
            <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
              {t.undisclosed}
            </span>
          )}
        </div>

        {/* Save / unsave icon toggle */}
        <button
          type="button"
          disabled={isSaving}
          aria-pressed={isSaved}
          onClick={() => onToggleSave(offer.id)}
          title={isSaved ? t.removeFromTracker : t.save}
          aria-label={isSaved ? t.removeFromTracker : t.save}
          className={`inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border p-2 transition-colors disabled:cursor-wait disabled:opacity-60 ${
            isSaved
              ? 'border-indigo-200 bg-indigo-50 text-indigo-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/15 dark:hover:text-rose-300'
              : 'border-slate-200 text-slate-500 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-400 dark:hover:border-indigo-400/50 dark:hover:bg-indigo-500/15 dark:hover:text-indigo-300'
          }`}
        >
          {isSaved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
        </button>
      </div>

      {/* Hover / focus expandable drawer */}
      <div className="grid grid-rows-[0fr] opacity-0 transition-all duration-200 group-focus-within:grid-rows-[1fr] group-focus-within:opacity-100 group-hover:grid-rows-[1fr] group-hover:opacity-100 group-hover:delay-150">
        <div className="overflow-hidden">
          <div className="mt-2.5 flex flex-col gap-2.5 border-t border-slate-100 pt-2.5 dark:border-slate-700/70">
            {/* Mobile salary */}
            <div className="sm:hidden">
              {plnSalary ? (
                <span className="inline-flex rounded-md border border-indigo-200/80 bg-indigo-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-indigo-700 dark:border-indigo-400/25 dark:bg-indigo-500/15 dark:text-indigo-300">
                  {plnSalary}
                </span>
              ) : (
                <span className="text-xs text-slate-400">{t.undisclosed}</span>
              )}
            </div>

            {offer.technologies.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {offer.technologies.map((tech) => (
                  <span
                    key={tech}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-300"
                  >
                    {tech}
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="inline-flex items-center gap-1">
                  <Globe className="h-3.5 w-3.5 text-slate-400" />
                  {t.sourceLabel}:{' '}
                  <strong className="font-medium text-slate-700 dark:text-slate-200">
                    {formatSourceLabel(offer.source)}
                  </strong>
                </span>
                {offer.job_type && (
                  <span>
                    {t.jobTypeLabel}:{' '}
                    <strong className="font-medium text-slate-700 dark:text-slate-200">
                      {offer.job_type}
                    </strong>
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  {t.publishedLabel}: {formatDate(offer.published_at, lang)}
                </span>
                {originalSalary && (
                  <span className="tabular-nums">
                    {t.originalSalary}:{' '}
                    <strong className="font-medium text-slate-700 dark:text-slate-200">
                      {originalSalary}
                    </strong>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {offer.url && (
                  <a
                    href={offer.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:border-indigo-400/50 dark:hover:text-indigo-300"
                  >
                    {t.openOriginal}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                <button
                  type="button"
                  disabled={isSaving}
                  aria-pressed={isSaved}
                  onClick={() => onToggleSave(offer.id)}
                  className={`group/save inline-flex cursor-pointer items-center justify-center rounded-lg px-3 py-1 text-xs font-medium transition-colors disabled:cursor-wait disabled:opacity-60 ${
                    isSaved
                      ? 'border border-indigo-200 bg-indigo-50 text-indigo-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:border-rose-500/40 dark:hover:bg-rose-500/15 dark:hover:text-rose-300'
                      : 'bg-[#4F46E5] text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600'
                  }`}
                >
                  {isSaved ? (
                    <span className="inline-grid place-items-center">
                      <span className="col-start-1 row-start-1 group-hover/save:hidden">
                        {t.saved}
                      </span>
                      <span className="invisible col-start-1 row-start-1 group-hover/save:visible">
                        {t.unsave}
                      </span>
                    </span>
                  ) : isSaving ? (
                    t.saving
                  ) : (
                    t.save
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
