import { X } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { type Lang, translations } from '../i18n/translations';
import type { ApplicationCreatePayload, ApplicationStatus } from '../types/api';

const STATUSES: ApplicationStatus[] = ['saved', 'applied', 'interview', 'offer', 'rejected'];

interface ApplicationModalProps {
  lang: Lang;
  onClose: () => void;
  onSubmit: (payload: ApplicationCreatePayload) => Promise<void>;
}

const INPUT_CLASS =
  'h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100 dark:focus:border-indigo-400';

export function ApplicationModal({ lang, onClose, onSubmit }: ApplicationModalProps) {
  const t = translations[lang].applications;
  const tf = t.form;

  const [companyName, setCompanyName] = useState('');
  const [title, setTitle] = useState('');
  const [source, setSource] = useState('manual');
  const [status, setStatus] = useState<ApplicationStatus>('saved');
  const [url, setUrl] = useState('');
  const [salaryMin, setSalaryMin] = useState('');
  const [salaryMax, setSalaryMax] = useState('');
  const [cvVersion, setCvVersion] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, submitting]);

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

    const payload: ApplicationCreatePayload = {
      company_name: trimmedCompany,
      title: trimmedTitle,
      source: source.trim() || 'manual',
      status,
      url: url.trim() || null,
      salary_min_pln: parsedMin,
      salary_max_pln: parsedMax,
      cv_version: cvVersion.trim() || null,
      notes: notes.trim() || null,
    };

    setSubmitting(true);
    try {
      await onSubmit(payload);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : tf.saveError);
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-app-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#1E293B]">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 dark:border-slate-700/80">
          <div>
            <h2
              id="add-app-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-white"
            >
              {tf.addTitle}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{tf.addSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label={tf.closeLabel}
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 px-5 py-4">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="add-company"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {tf.companyLabel} *
              </label>
              <input
                id="add-company"
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder={tf.companyPlaceholder}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="add-title"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {tf.titleLabel} *
              </label>
              <input
                id="add-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={tf.titlePlaceholder}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="add-source"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {tf.sourceLabel}
              </label>
              <input
                id="add-source"
                type="text"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder={tf.sourcePlaceholder}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="add-status"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {tf.statusLabel}
              </label>
              <select
                id="add-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
                className={`${INPUT_CLASS} cursor-pointer`}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t.statuses[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="add-url"
              className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {tf.urlLabel}
            </label>
            <input
              id="add-url"
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={tf.urlPlaceholder}
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="add-salary-min"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {tf.salaryMinLabel}
              </label>
              <input
                id="add-salary-min"
                type="number"
                min={0}
                value={salaryMin}
                onChange={(e) => setSalaryMin(e.target.value)}
                placeholder="8000"
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>

            <div>
              <label
                htmlFor="add-salary-max"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {tf.salaryMaxLabel}
              </label>
              <input
                id="add-salary-max"
                type="number"
                min={0}
                value={salaryMax}
                onChange={(e) => setSalaryMax(e.target.value)}
                placeholder="12000"
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="add-cv"
              className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {tf.cvLabel}
            </label>
            <input
              id="add-cv"
              type="text"
              value={cvVersion}
              onChange={(e) => setCvVersion(e.target.value)}
              placeholder={tf.cvPlaceholder}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label
              htmlFor="add-notes"
              className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {tf.notesLabel}
            </label>
            <textarea
              id="add-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={tf.notesPlaceholder}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100 dark:focus:border-indigo-400"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-700/80">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {tf.cancelBtn}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="cursor-pointer rounded-lg bg-[#4F46E5] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-600"
            >
              {submitting ? tf.creatingBtn : tf.createBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
