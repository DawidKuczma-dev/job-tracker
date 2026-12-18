import { ExternalLink, FileText, StickyNote, Trash2, X } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { type Lang, translations } from '../i18n/translations';
import type { ApplicationOut, ApplicationStatus, ApplicationUpdatePayload } from '../types/api';
import { type DrawerHint, getTransitionHint } from '../utils/applications';
import { formatDate, formatSourceLabel, isSafeHttpUrl } from '../utils/format';

const STATUSES: ApplicationStatus[] = ['saved', 'applied', 'interview', 'offer', 'rejected'];

const STATUS_ACTIVE_STYLE: Record<ApplicationStatus, string> = {
  saved:
    'border-slate-400 bg-slate-100 text-slate-900 dark:border-slate-500 dark:bg-slate-700 dark:text-white',
  applied:
    'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-300',
  interview:
    'border-violet-500 bg-violet-50 text-violet-700 dark:border-violet-400 dark:bg-violet-500/20 dark:text-violet-300',
  offer:
    'border-emerald-500 bg-emerald-50 text-emerald-700 dark:border-emerald-400 dark:bg-emerald-500/20 dark:text-emerald-300',
  rejected:
    'border-rose-400 bg-rose-50 text-rose-700 dark:border-rose-400 dark:bg-rose-500/20 dark:text-rose-300',
};

interface ApplicationDrawerProps {
  application: ApplicationOut;
  initialHint?: DrawerHint | null;
  lang: Lang;
  onClose: () => void;
  onSave: (applicationId: number, payload: ApplicationUpdatePayload) => Promise<void>;
  onDelete: (applicationId: number) => Promise<void>;
}

const INPUT_BASE_CLASS =
  'h-9 w-full rounded-lg border bg-slate-50 px-3 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:bg-white focus:outline-none focus:ring-2 dark:bg-[#0F172A] dark:text-slate-100';
const INPUT_DEFAULT_CLASS =
  'border-slate-200 focus:border-indigo-500 focus:ring-indigo-500/15 dark:border-slate-700 dark:focus:border-indigo-400';

export function ApplicationDrawer({
  application,
  initialHint = null,
  lang,
  onClose,
  onSave,
  onDelete,
}: ApplicationDrawerProps) {
  const t = translations[lang].applications;
  const tf = t.form;

  const [companyName, setCompanyName] = useState(application.company_name);
  const [title, setTitle] = useState(application.title);
  const [source, setSource] = useState(application.source);
  const [status, setStatus] = useState<ApplicationStatus>(application.status);
  const [url, setUrl] = useState(application.url ?? '');
  const [salaryMin, setSalaryMin] = useState(
    application.salary_min_pln !== null ? String(application.salary_min_pln) : ''
  );
  const [salaryMax, setSalaryMax] = useState(
    application.salary_max_pln !== null ? String(application.salary_max_pln) : ''
  );
  const [cvVersion, setCvVersion] = useState(application.cv_version ?? '');
  const [notes, setNotes] = useState(application.notes ?? '');
  const [activeHint, setActiveHint] = useState<DrawerHint | null>(initialHint);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cvInputRef = useRef<HTMLInputElement>(null);
  const notesInputRef = useRef<HTMLTextAreaElement>(null);

  const busy = saving || deleting;
  const suggestCv = activeHint === 'cv' || activeHint === 'both';
  const suggestNotes = activeHint === 'notes' || activeHint === 'both';

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onClose]);

  useEffect(() => {
    if (initialHint === 'cv' || initialHint === 'both') {
      cvInputRef.current?.focus();
    } else if (initialHint === 'notes') {
      notesInputRef.current?.focus();
    }
  }, [initialHint]);

  const handleStatusSelect = (nextStatus: ApplicationStatus) => {
    if (nextStatus === status) return;
    const nextHint = getTransitionHint(status, nextStatus, {
      cvVersion,
      notes,
    });
    setStatus(nextStatus);
    setActiveHint(nextHint);

    if (nextHint) {
      window.setTimeout(() => {
        if (nextHint === 'cv' || nextHint === 'both') {
          cvInputRef.current?.focus();
        } else if (nextHint === 'notes') {
          notesInputRef.current?.focus();
        }
      }, 0);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedCompany = companyName.trim();
    const trimmedTitle = title.trim();
    if (!trimmedCompany || !trimmedTitle) {
      setError(tf.requiredError);
      return;
    }

    const parsedMin = salaryMin.trim() ? Number(salaryMin.trim()) : null;
    const parsedMax = salaryMax.trim() ? Number(salaryMax.trim()) : null;
    if (
      (parsedMin !== null && (!Number.isFinite(parsedMin) || parsedMin < 0)) ||
      (parsedMax !== null && (!Number.isFinite(parsedMax) || parsedMax < 0))
    ) {
      setError(tf.salaryNegativeError);
      return;
    }
    if (parsedMin !== null && parsedMax !== null && parsedMin > parsedMax) {
      setError(tf.salaryOrderError);
      return;
    }

    setSaving(true);
    try {
      await onSave(application.id, {
        company_name: trimmedCompany,
        title: trimmedTitle,
        source: source.trim() || 'manual',
        status,
        url: url.trim() || null,
        salary_min_pln: parsedMin,
        salary_max_pln: parsedMax,
        cv_version: cvVersion.trim() || null,
        notes: notes.trim() || null,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : tf.saveError);
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setError(null);
    setDeleting(true);
    try {
      await onDelete(application.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : tf.deleteError);
      setDeleting(false);
    }
  };

  const safeUrl = isSafeHttpUrl(url.trim() || application.url);
  const statusLabel = t.statuses[status];

  const hintTitle =
    activeHint === 'both'
      ? tf.hints.bothTitle
      : activeHint === 'cv'
        ? tf.hints.cvTitle
        : tf.hints.notesTitle;

  const hintBody = (
    activeHint === 'both'
      ? tf.hints.bothBody
      : activeHint === 'cv'
        ? tf.hints.cvBody
        : tf.hints.notesBody
  ).replace('{status}', statusLabel);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-app-drawer-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#1E293B]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-700/80">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2
                id="edit-app-drawer-title"
                className="truncate text-base font-semibold text-slate-900 dark:text-white"
              >
                {tf.editTitle}
              </h2>
              <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {application.job_offer_id !== null ? tf.fromEtl : tf.manualEntry}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span>{formatSourceLabel(application.source)}</span>
              {safeUrl && (
                <a
                  href={(url.trim() || application.url) ?? undefined}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  {tf.openOffer}
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label={tf.closeLabel}
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable form body */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {activeHint && (
              <div
                className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-xs ${
                  activeHint === 'notes'
                    ? 'border-violet-200 bg-violet-50/80 text-violet-900 dark:border-violet-500/35 dark:bg-violet-500/10 dark:text-violet-200'
                    : 'border-indigo-200 bg-indigo-50/80 text-indigo-900 dark:border-indigo-500/35 dark:bg-indigo-500/10 dark:text-indigo-200'
                }`}
              >
                {activeHint === 'notes' ? (
                  <StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-[#8B5CF6] dark:text-violet-400" />
                ) : (
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#4F46E5] dark:text-indigo-400" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{hintTitle}</p>
                  <p className="mt-0.5 opacity-90">{hintBody}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveHint(null)}
                  aria-label={tf.dismissHint}
                  className="cursor-pointer rounded p-0.5 opacity-60 transition-opacity hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                {error}
              </div>
            )}

            {/* Quick status switcher */}
            <div>
              <p className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                {tf.statusLabel}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {STATUSES.map((s) => {
                  const active = status === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => handleStatusSelect(s)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? STATUS_ACTIVE_STYLE[s]
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {t.statuses[s]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="edit-title"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {tf.titleLabel} *
              </label>
              <input
                id="edit-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={`${INPUT_BASE_CLASS} ${INPUT_DEFAULT_CLASS}`}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="edit-company"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {tf.companyLabel} *
                </label>
                <input
                  id="edit-company"
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className={`${INPUT_BASE_CLASS} ${INPUT_DEFAULT_CLASS}`}
                />
              </div>

              <div>
                <label
                  htmlFor="edit-source"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {tf.sourceLabel}
                </label>
                <input
                  id="edit-source"
                  type="text"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  className={`${INPUT_BASE_CLASS} ${INPUT_DEFAULT_CLASS}`}
                />
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor="edit-cv"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {tf.cvLabel}
                </label>
                {suggestCv && (
                  <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                    {tf.suggestedBadge}
                  </span>
                )}
              </div>
              <input
                ref={cvInputRef}
                id="edit-cv"
                type="text"
                value={cvVersion}
                onChange={(e) => setCvVersion(e.target.value)}
                placeholder={tf.cvPlaceholder}
                className={`${INPUT_BASE_CLASS} ${
                  suggestCv
                    ? 'border-indigo-400 ring-2 ring-indigo-500/20 focus:border-indigo-500 focus:ring-indigo-500/25 dark:border-indigo-400'
                    : INPUT_DEFAULT_CLASS
                }`}
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor="edit-notes"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {tf.notesLabel}
                </label>
                {suggestNotes && (
                  <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                    {tf.suggestedBadge}
                  </span>
                )}
              </div>
              <textarea
                ref={notesInputRef}
                id="edit-notes"
                rows={5}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={tf.notesPlaceholder}
                className={`w-full rounded-lg border bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:bg-white focus:outline-none focus:ring-2 dark:bg-[#0F172A] dark:text-slate-100 ${
                  suggestNotes
                    ? 'border-violet-400 ring-2 ring-violet-500/20 focus:border-violet-500 focus:ring-violet-500/25 dark:border-violet-400'
                    : INPUT_DEFAULT_CLASS
                }`}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="edit-salary-min"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {tf.salaryMinLabel}
                </label>
                <input
                  id="edit-salary-min"
                  type="number"
                  min={0}
                  value={salaryMin}
                  onChange={(e) => setSalaryMin(e.target.value)}
                  className={`${INPUT_BASE_CLASS} ${INPUT_DEFAULT_CLASS} tabular-nums`}
                />
              </div>

              <div>
                <label
                  htmlFor="edit-salary-max"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {tf.salaryMaxLabel}
                </label>
                <input
                  id="edit-salary-max"
                  type="number"
                  min={0}
                  value={salaryMax}
                  onChange={(e) => setSalaryMax(e.target.value)}
                  className={`${INPUT_BASE_CLASS} ${INPUT_DEFAULT_CLASS} tabular-nums`}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="edit-url"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {tf.urlLabel}
              </label>
              <input
                id="edit-url"
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder={tf.urlPlaceholder}
                className={`${INPUT_BASE_CLASS} ${INPUT_DEFAULT_CLASS}`}
              />
            </div>

            {/* Timestamps metadata */}
            <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-100 bg-slate-50/80 p-3 text-[11px] dark:border-slate-700/80 dark:bg-[#0F172A]/60">
              <div>
                <span className="block text-slate-400">{tf.appliedAtLabel}</span>
                <span className="font-medium tabular-nums text-slate-700 dark:text-slate-200">
                  {formatDate(application.applied_at, lang)}
                </span>
              </div>
              <div>
                <span className="block text-slate-400">{tf.createdAtLabel}</span>
                <span className="font-medium tabular-nums text-slate-700 dark:text-slate-200">
                  {formatDate(application.created_at, lang)}
                </span>
              </div>
              <div>
                <span className="block text-slate-400">{tf.updatedAtLabel}</span>
                <span className="font-medium tabular-nums text-slate-700 dark:text-slate-200">
                  {formatDate(application.updated_at, lang)}
                </span>
              </div>
            </div>
          </div>

          {/* Sticky footer actions */}
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-5 py-3.5 dark:border-slate-700/80">
            {confirmDelete ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDelete}
                  className="cursor-pointer rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-60"
                >
                  {deleting ? tf.deletingBtn : tf.confirmDeleteBtn}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmDelete(false)}
                  className="cursor-pointer rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  {tf.cancelBtn}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {tf.deleteBtn}
              </button>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {tf.cancelBtn}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="cursor-pointer rounded-lg bg-[#4F46E5] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-600"
              >
                {saving ? tf.savingBtn : tf.saveBtn}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
