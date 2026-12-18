import { Columns3, ExternalLink, FileText, Plus, Search, StickyNote, Table2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { type Lang, translations } from '../i18n/translations';
import type { ApplicationOut, ApplicationStatus, ApplicationUpdatePayload } from '../types/api';
import {
  formatDate,
  formatSalaryRange,
  formatSourceLabel,
  getCompanyBadgeStyle,
  getMonogram,
  isSafeHttpUrl,
} from '../utils/format';
import { type DrawerHint, getTransitionHint } from '../utils/applications';
import { ApplicationDrawer } from './ApplicationDrawer';

type ViewMode = 'board' | 'table';

const STATUSES: ApplicationStatus[] = ['saved', 'applied', 'interview', 'offer', 'rejected'];

const COLUMN_DOT_CLASS: Record<ApplicationStatus, string> = {
  saved: 'bg-slate-400',
  applied: 'bg-[#4F46E5]',
  interview: 'bg-[#8B5CF6]',
  offer: 'bg-emerald-500',
  rejected: 'bg-rose-400',
};

// Static class strings so Tailwind v4 keeps every grid breakpoint variant.
const BOARD_GRID_CLASS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 md:grid-cols-2',
  3: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4',
  5: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5',
};

interface ApplicationsViewProps {
  applications: ApplicationOut[];
  loading: boolean;
  error: string | null;
  lang: Lang;
  onRetry: () => void;
  onOpenAddModal: () => void;
  onUpdate: (
    applicationId: number,
    payload: ApplicationUpdatePayload,
    silentToast?: 'moved' | 'moved-deferred' | 'updated'
  ) => Promise<void>;
  onDelete: (applicationId: number) => Promise<void>;
  onFlushDeferredToast?: () => void;
}

export function ApplicationsView({
  applications,
  loading,
  error,
  lang,
  onRetry,
  onOpenAddModal,
  onUpdate,
  onDelete,
  onFlushDeferredToast,
}: ApplicationsViewProps) {
  const t = translations[lang].applications;

  const [viewMode, setViewMode] = useState<ViewMode>('board');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatuses, setSelectedStatuses] = useState<Set<ApplicationStatus>>(
    () => new Set(STATUSES)
  );
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedHint, setSelectedHint] = useState<DrawerHint | null>(null);

  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<ApplicationStatus | null>(null);

  const allCheckboxRef = useRef<HTMLInputElement>(null);

  const allSelected = selectedStatuses.size === STATUSES.length;
  const someSelected = selectedStatuses.size > 0 && !allSelected;

  useEffect(() => {
    if (allCheckboxRef.current) {
      allCheckboxRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  const selectedApp =
    selectedId !== null ? (applications.find((app) => app.id === selectedId) ?? null) : null;

  const countByStatus = new Map<ApplicationStatus, number>();
  for (const status of STATUSES) {
    countByStatus.set(status, 0);
  }
  for (const app of applications) {
    countByStatus.set(app.status, (countByStatus.get(app.status) ?? 0) + 1);
  }

  const visibleStatuses = STATUSES.filter((status) => selectedStatuses.has(status));

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredApps = applications.filter((app) => {
    if (!selectedStatuses.has(app.status)) return false;
    if (!normalizedQuery) return true;
    return (
      app.title.toLowerCase().includes(normalizedQuery) ||
      app.company_name.toLowerCase().includes(normalizedQuery) ||
      app.source.toLowerCase().includes(normalizedQuery) ||
      (app.cv_version ?? '').toLowerCase().includes(normalizedQuery) ||
      (app.notes ?? '').toLowerCase().includes(normalizedQuery)
    );
  });

  const handleToggleAllStatuses = () => {
    if (allSelected) {
      setSelectedStatuses(new Set());
    } else {
      setSelectedStatuses(new Set(STATUSES));
    }
  };

  const handleToggleStatus = (status: ApplicationStatus) => {
    setSelectedStatuses((prev) => {
      const next = new Set(prev);
      if (next.has(status)) {
        next.delete(status);
      } else {
        next.add(status);
      }
      return next;
    });
  };

  const openDrawer = (id: number, hint: DrawerHint | null = null) => {
    setSelectedHint(hint);
    setSelectedId(id);
  };

  const closeDrawer = () => {
    setSelectedId(null);
    setSelectedHint(null);
    onFlushDeferredToast?.();
  };

  const handleStatusChange = async (id: number, targetStatus: ApplicationStatus) => {
    const app = applications.find((item) => item.id === id);
    if (!app || app.status === targetStatus) return;

    const hint = getTransitionHint(app.status, targetStatus, {
      cvVersion: app.cv_version,
      notes: app.notes,
    });
    try {
      await onUpdate(id, { status: targetStatus }, hint ? 'moved-deferred' : 'moved');
      if (hint) {
        openDrawer(id, hint);
      }
    } catch {
      // Error toast is handled in App.tsx.
    }
  };

  const handleDropOnColumn = async (targetStatus: ApplicationStatus) => {
    const id = draggedId;
    setDraggedId(null);
    setDragOverStatus(null);
    if (id === null) return;

    await handleStatusChange(id, targetStatus);
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {STATUSES.map((status) => (
          <div
            key={status}
            className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#1E293B]"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-white p-8 text-center dark:border-rose-500/30 dark:bg-[#1E293B]">
        <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">{t.errorTitle}</p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {t.errorDesc} ({error})
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 cursor-pointer rounded-lg bg-[#4F46E5] px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          {t.retry}
        </button>
      </div>
    );
  }

  const boardGridClass = BOARD_GRID_CLASS[visibleStatuses.length] ?? BOARD_GRID_CLASS[5];

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <section className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 shadow-xs dark:border-slate-800 dark:bg-[#1E293B]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100"
            />
          </div>

          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all ${
                viewMode === 'board'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0F172A] dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" />
              {t.viewBoard}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0F172A] dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              {t.viewTable}
            </button>
          </div>
        </div>

        {/* Multi-select status checkboxes (shared across Board & Table) */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-700/70">
          <label
            className={`inline-flex cursor-pointer select-none items-center gap-2 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
              allSelected
                ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-300'
            }`}
          >
            <input
              ref={allCheckboxRef}
              type="checkbox"
              checked={allSelected}
              onChange={handleToggleAllStatuses}
              className="h-3.5 w-3.5 cursor-pointer rounded accent-[#4F46E5] dark:accent-indigo-400"
            />
            <span>{t.allStatusesShort}</span>
            <span className="tabular-nums opacity-70">{applications.length}</span>
          </label>

          {STATUSES.map((status) => {
            const checked = selectedStatuses.has(status);
            const count = countByStatus.get(status) ?? 0;
            return (
              <label
                key={status}
                className={`inline-flex cursor-pointer select-none items-center gap-2 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  checked
                    ? 'border-slate-300 bg-white text-slate-800 shadow-2xs dark:border-slate-600 dark:bg-[#0F172A] dark:text-slate-100'
                    : 'border-slate-200 bg-slate-50/70 text-slate-400 hover:border-slate-300 hover:text-slate-600 dark:border-slate-800 dark:bg-[#0F172A]/40 dark:text-slate-500'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => handleToggleStatus(status)}
                  className="h-3.5 w-3.5 cursor-pointer rounded accent-[#4F46E5] dark:accent-indigo-400"
                />
                <span
                  className={`h-2 w-2 rounded-full ${COLUMN_DOT_CLASS[status]} ${
                    checked ? '' : 'opacity-40'
                  }`}
                />
                <span>{t.statuses[status]}</span>
                <span className="tabular-nums opacity-70">{count}</span>
              </label>
            );
          })}
        </div>
      </section>

      {/* States: empty tracker -> no matching results -> board / table */}
      {applications.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-700 dark:bg-[#1E293B]">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            {t.emptyBoardTitle}
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
            {t.emptyBoardDesc}
          </p>
          <button
            type="button"
            onClick={onOpenAddModal}
            className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#4F46E5] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600"
          >
            <Plus className="h-3.5 w-3.5" />
            {t.addButton}
          </button>
        </div>
      ) : filteredApps.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#1E293B]">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            {t.emptyFilterTitle}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t.emptyFilterDesc}</p>
          {!allSelected && (
            <button
              type="button"
              onClick={() => setSelectedStatuses(new Set(STATUSES))}
              className="mt-4 cursor-pointer rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200"
            >
              {t.showAllStatuses}
            </button>
          )}
        </div>
      ) : viewMode === 'board' ? (
        /* Kanban board — columns stretch dynamically to fill available width */
        <div className={`grid gap-3 ${boardGridClass}`}>
          {visibleStatuses.map((status) => {
            const columnItems = filteredApps.filter((app) => app.status === status);
            const isOver = dragOverStatus === status;

            return (
              <section
                key={status}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverStatus !== status) setDragOverStatus(status);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setDragOverStatus(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleDropOnColumn(status);
                }}
                className={`flex min-h-[260px] flex-col rounded-xl border p-2.5 transition-colors ${
                  isOver
                    ? 'border-indigo-400 bg-indigo-50/70 dark:border-indigo-500/70 dark:bg-indigo-500/10'
                    : 'border-slate-200/90 bg-slate-100/70 dark:border-slate-800 dark:bg-[#0B1120]/60'
                }`}
              >
                {/* Column header */}
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${COLUMN_DOT_CLASS[status]}`} />
                    <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                      {t.statuses[status]}
                    </h2>
                  </div>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600 shadow-xs dark:bg-[#1E293B] dark:text-slate-300">
                    {columnItems.length}
                  </span>
                </div>

                {/* Cards */}
                <div className="flex flex-1 flex-col gap-2">
                  {columnItems.length === 0 ? (
                    <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-slate-200 p-4 text-center text-[11px] text-slate-400 dark:border-slate-700/80 dark:text-slate-500">
                      {t.emptyColumn}
                    </div>
                  ) : (
                    columnItems.map((app) => {
                      const salary = formatSalaryRange(
                        app.salary_min_pln,
                        app.salary_max_pln,
                        'PLN',
                        lang
                      );
                      const isDragging = draggedId === app.id;

                      return (
                        <article
                          key={app.id}
                          draggable
                          onDragStart={(e) => {
                            setDraggedId(app.id);
                            e.dataTransfer.setData('text/plain', String(app.id));
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragEnd={() => {
                            setDraggedId(null);
                            setDragOverStatus(null);
                          }}
                          onClick={() => openDrawer(app.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              openDrawer(app.id);
                            }
                          }}
                          className={`group cursor-pointer rounded-lg border border-slate-200 bg-white p-3 shadow-xs transition-all hover:border-indigo-300 hover:shadow-md dark:border-slate-700/80 dark:bg-[#1E293B] dark:hover:border-indigo-500/60 ${
                            isDragging ? 'opacity-45 ring-2 ring-indigo-400' : ''
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <div
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-[10px] font-semibold ${getCompanyBadgeStyle(
                                app.company_name
                              )}`}
                            >
                              {getMonogram(app.company_name)}
                            </div>
                            <div className="min-w-0 flex-1">
                              <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-slate-900 group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-400">
                                {app.title}
                              </h3>
                              <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                                {app.company_name}
                              </p>
                            </div>
                          </div>

                          {salary && (
                            <div className="mt-2.5">
                              <span className="inline-flex rounded-md border border-indigo-200/70 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-indigo-700 dark:border-indigo-400/25 dark:bg-indigo-500/15 dark:text-indigo-300">
                                {salary}
                              </span>
                            </div>
                          )}

                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100 pt-2 text-[10px] text-slate-400 dark:border-slate-700/60 dark:text-slate-500">
                            <span className="truncate font-medium">
                              {formatSourceLabel(app.source)}
                            </span>

                            <div className="flex items-center gap-2">
                              {app.cv_version && (
                                <span
                                  className="inline-flex max-w-[100px] items-center gap-1 truncate text-slate-500 dark:text-slate-400"
                                  title={app.cv_version}
                                >
                                  <FileText className="h-3 w-3 shrink-0" />
                                  <span className="truncate">{app.cv_version}</span>
                                </span>
                              )}
                              {app.notes && (
                                <span title={app.notes}>
                                  <StickyNote className="h-3 w-3 text-violet-500 dark:text-violet-400" />
                                </span>
                              )}
                              {isSafeHttpUrl(app.url) && (
                                <a
                                  href={app.url ?? undefined}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                                  aria-label={t.form.openOffer}
                                >
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        /* Table view */
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#1E293B]">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:bg-[#0F172A]/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5">{t.table.role}</th>
                <th className="px-3 py-2.5">{t.table.status}</th>
                <th className="px-3 py-2.5">{t.table.salary}</th>
                <th className="px-3 py-2.5">{t.table.cv}</th>
                <th className="px-3 py-2.5">{t.table.source}</th>
                <th className="px-3 py-2.5">{t.table.applied}</th>
                <th className="px-4 py-2.5 text-right">{t.table.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredApps.map((app) => {
                const salary = formatSalaryRange(
                  app.salary_min_pln,
                  app.salary_max_pln,
                  'PLN',
                  lang
                );
                return (
                  <tr
                    key={app.id}
                    className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => openDrawer(app.id)}
                        className="cursor-pointer text-left"
                      >
                        <div className="font-semibold text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400">
                          {app.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {app.company_name}
                        </div>
                      </button>
                    </td>
                    <td className="px-3 py-2.5">
                      <select
                        value={app.status}
                        aria-label={t.table.status}
                        onChange={(e) => {
                          void handleStatusChange(app.id, e.target.value as ApplicationStatus);
                        }}
                        className="cursor-pointer rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200"
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {t.statuses[s]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2.5 font-medium tabular-nums text-indigo-700 dark:text-indigo-300">
                      {salary ?? '—'}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                      {app.cv_version ?? '—'}
                    </td>
                    <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400">
                      {formatSourceLabel(app.source)}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-slate-500 dark:text-slate-400">
                      {formatDate(app.applied_at, lang)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => openDrawer(app.id)}
                        className="cursor-pointer rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-200 dark:hover:border-indigo-500/60"
                      >
                        {t.table.edit}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Slide-over edit drawer */}
      {selectedApp && (
        <ApplicationDrawer
          key={`${selectedApp.id}-${selectedHint ?? 'none'}`}
          application={selectedApp}
          initialHint={selectedHint}
          lang={lang}
          onClose={closeDrawer}
          onSave={async (id, payload) => {
            await onUpdate(id, payload, 'updated');
            closeDrawer();
          }}
          onDelete={async (id) => {
            await onDelete(id);
            closeDrawer();
          }}
        />
      )}
    </div>
  );
}
