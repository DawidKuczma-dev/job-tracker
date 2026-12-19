import {
  BarChart3,
  Bookmark,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Info,
  MapPin,
  Moon,
  Plus,
  RotateCcw,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState, useRef } from 'react';
import {
  ApiError,
  createApplication,
  deleteApplication,
  getAnalyticsOverview,
  getApplications,
  getHealth,
  getOfferFilters,
  getOffers,
  IS_DEMO_MODE,
  resetDemoData,
  saveOfferAsApplication,
  updateApplication,
} from './api/client';
import { ApplicationModal } from './components/ApplicationModal';
import { ApplicationsView } from './components/ApplicationsView';
import { OfferRow } from './components/OfferRow';
import { type Lang, translations } from './i18n/translations';
import type {
  AnalyticsOverviewResponse,
  ApplicationCreatePayload,
  ApplicationOut,
  ApplicationUpdatePayload,
  OfferFiltersResponse,
  OfferOut,
  SortOption,
} from './types/api';
import { formatNumber, formatSourceLabel } from './utils/format';

type Tab = 'offers' | 'applications' | 'analytics';
type Theme = 'light' | 'dark';
type HealthState = 'checking' | 'connected' | 'demo' | 'offline';

const PAGE_SIZE = 20;

export default function App() {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('jt-theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [lang, setLang] = useState<Lang>(() => {
    const saved = localStorage.getItem('jt-lang');
    return saved === 'pl' ? 'pl' : 'en';
  });
  const [activeTab, setActiveTab] = useState<Tab>('offers');
  const [health, setHealth] = useState<HealthState>('checking');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Search form inputs vs committed filters
  const [queryInput, setQueryInput] = useState('');
  const [locationInput, setLocationInput] = useState('');
  const [minSalaryInput, setMinSalaryInput] = useState('');

  const [q, setQ] = useState('');
  const [location, setLocation] = useState('');
  const [source, setSource] = useState('');
  const [experienceLevel, setExperienceLevel] = useState('');
  const [technology, setTechnology] = useState('');
  const [minSalary, setMinSalary] = useState<number | undefined>(undefined);
  const [sort, setSort] = useState<SortOption>('newest');
  const [offset, setOffset] = useState(0);
  const [reloadTick, setReloadTick] = useState(0);
  const [appsReloadTick, setAppsReloadTick] = useState(0);

  // Metadata state
  const [filters, setFilters] = useState<OfferFiltersResponse>({
    sources: [],
    experience_levels: [],
    technologies: [],
  });
  const [overview, setOverview] = useState<AnalyticsOverviewResponse | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [toasts, setToasts] = useState<string[]>([]);
  const pendingMovedToastRef = useRef(false);

  const setToast = (message: string | null) => {
    setToasts(message ? [message] : []);
  };

  const t = translations[lang];

  const flushDeferredToast = () => {
    if (pendingMovedToastRef.current) {
      pendingMovedToastRef.current = false;
      setToasts([t.applications.toasts.moved]);
    }
  };

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('jt-theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem('jt-lang', lang);
  }, [lang]);

  // Initial metadata: health, filters, live market counts
  useEffect(() => {
    let cancelled = false;

    getHealth()
      .then((res) => {
        if (!cancelled) {
          if (IS_DEMO_MODE && res.database === 'demo-local') {
            setHealth('demo');
          } else {
            setHealth(res.database === 'connected' ? 'connected' : 'offline');
          }
        }
      })
      .catch(() => {
        if (!cancelled) setHealth('offline');
      });

    getOfferFilters(50)
      .then((data) => {
        if (!cancelled) setFilters(data);
      })
      .catch(() => {
        // Offers error state handles unreachable backend.
      });

    getAnalyticsOverview(10)
      .then((data) => {
        if (!cancelled) setOverview(data);
      })
      .catch(() => {
        // Keep header stats hidden if unavailable.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Applications list (single source of truth for board, counters and saved bookmarks)
  const [appsState, setAppsState] = useState<{
    tick: number;
    loaded: boolean;
    items: ApplicationOut[];
    error: string | null;
  }>({
    tick: -1,
    loaded: false,
    items: [],
    error: null,
  });

  useEffect(() => {
    let cancelled = false;

    getApplications()
      .then((data) => {
        if (!cancelled) {
          setAppsState({
            tick: appsReloadTick,
            loaded: true,
            items: data.items,
            error: null,
          });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setAppsState({
            tick: appsReloadTick,
            loaded: true,
            items: [],
            error: err instanceof Error ? err.message : 'Unknown error',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [appsReloadTick]);

  const appsLoading = appsState.tick !== appsReloadTick;
  const appsError = appsLoading ? null : appsState.error;
  const applications = appsState.items;

  const savedAppByOfferId = useMemo(() => {
    const map = new Map<number, ApplicationOut>();
    for (const appItem of applications) {
      if (appItem.job_offer_id !== null) map.set(appItem.job_offer_id, appItem);
    }
    return map;
  }, [applications]);

  // Debounce min salary input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const trimmed = minSalaryInput.trim();
      if (!trimmed) {
        setMinSalary(undefined);
      } else {
        const parsed = Number(trimmed);
        setMinSalary(Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined);
      }
      setOffset(0);
    }, 300);

    return () => window.clearTimeout(timer);
  }, [minSalaryInput]);

  // Offers list keyed by request parameters to avoid synchronous setState in effects
  const requestKey = JSON.stringify({
    q,
    location,
    source,
    experienceLevel,
    technology,
    minSalary,
    sort,
    offset,
    reloadTick,
  });

  const [offersState, setOffersState] = useState<{
    key: string;
    items: OfferOut[];
    total: number;
    error: string | null;
  }>({
    key: '',
    items: [],
    total: 0,
    error: null,
  });

  const loading = offersState.key !== requestKey;
  const error = loading ? null : offersState.error;
  const offers = offersState.items;
  const total = offersState.total;

  useEffect(() => {
    let cancelled = false;

    getOffers({
      q,
      location,
      source: source || undefined,
      experience_level: experienceLevel || undefined,
      technology: technology || undefined,
      min_salary_pln: minSalary,
      sort,
      limit: PAGE_SIZE,
      offset,
    })
      .then((data) => {
        if (!cancelled) {
          setOffersState({
            key: requestKey,
            items: data.items,
            total: data.total,
            error: null,
          });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setOffersState({
            key: requestKey,
            items: [],
            total: 0,
            error: err instanceof Error ? err.message : 'Unknown error',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [requestKey, q, location, source, experienceLevel, technology, minSalary, sort, offset]);

  // Auto-hide toast(s)
  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = window.setTimeout(() => setToasts([]), 2500);
    return () => window.clearTimeout(timer);
  }, [toasts]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setQ(queryInput);
    setLocation(locationInput);
    setOffset(0);
  };

  const handleClearFilters = () => {
    setQueryInput('');
    setLocationInput('');
    setMinSalaryInput('');
    setQ('');
    setLocation('');
    setSource('');
    setExperienceLevel('');
    setTechnology('');
    setMinSalary(undefined);
    setOffset(0);
  };

  const handleToggleSaveOffer = async (offerId: number) => {
    if (savingId === offerId) return;
    const existing = savedAppByOfferId.get(offerId);

    setSavingId(offerId);
    try {
      if (existing) {
        const hasProgress =
          existing.status !== 'saved' ||
          Boolean(existing.cv_version?.trim()) ||
          Boolean(existing.notes?.trim());
        if (hasProgress && !window.confirm(t.offers.confirmUnsaveProgress)) {
          return;
        }
        await deleteApplication(existing.id);
        setAppsState((prev) => ({
          ...prev,
          items: prev.items.filter((item) => item.id !== existing.id),
        }));
        setToast(t.offers.unsavedToast);
      } else {
        const created = await saveOfferAsApplication(offerId);
        setAppsState((prev) => ({
          ...prev,
          loaded: true,
          items: [created, ...prev.items],
        }));
        setToast(t.offers.saved);
      }
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 409) {
        setAppsReloadTick((prev) => prev + 1);
        setToast(t.offers.alreadyTracked);
      } else if (existing && err instanceof ApiError && err.status === 404) {
        setAppsReloadTick((prev) => prev + 1);
        setToast(t.offers.unsavedToast);
      } else {
        setToast(existing ? t.offers.unsaveError : t.offers.saveError);
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleCreateApplication = async (payload: ApplicationCreatePayload) => {
    const created = await createApplication(payload);
    setAppsState((prev) => ({
      ...prev,
      loaded: true,
      items: [created, ...prev.items],
    }));
    setIsAddModalOpen(false);
    setActiveTab('applications');
    setToast(t.applications.toasts.created);
  };

  const handleUpdateApplication = async (
    applicationId: number,
    payload: ApplicationUpdatePayload,
    toastKind: 'moved' | 'moved-deferred' | 'updated' = 'updated'
  ) => {
    try {
      const updated = await updateApplication(applicationId, payload);
      setAppsState((prev) => ({
        ...prev,
        items: prev.items.map((item) => (item.id === applicationId ? updated : item)),
      }));
      if (toastKind === 'moved-deferred') {
        pendingMovedToastRef.current = true;
      } else if (toastKind === 'updated' && pendingMovedToastRef.current) {
        pendingMovedToastRef.current = false;
        setToasts([t.applications.toasts.moved, t.applications.toasts.updated]);
      } else {
        pendingMovedToastRef.current = false;
        setToasts([t.applications.toasts[toastKind]]);
      }
    } catch (err: unknown) {
      if (toastKind === 'moved' || toastKind === 'moved-deferred') {
        pendingMovedToastRef.current = false;
        setToast(t.applications.toasts.moveError);
      } else {
        setToast(t.applications.form.saveError);
      }
      throw err;
    }
  };

  const handleDeleteApplication = async (applicationId: number) => {
    await deleteApplication(applicationId);
    setAppsState((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== applicationId),
    }));
    pendingMovedToastRef.current = false;
    setToast(t.applications.toasts.deleted);
  };

  const handleResetDemo = () => {
    if (!window.confirm(t.demo.resetConfirm)) return;
    resetDemoData();
    pendingMovedToastRef.current = false;
    setAppsReloadTick((prev) => prev + 1);
    setToast(t.demo.resetToast);
  };

  const sourceCounts = new Map<string, number>();
  if (overview) {
    for (const item of overview.market.by_source) {
      sourceCounts.set(item.source.toLowerCase(), item.offers);
    }
  }

  const trackedCount = appsState.loaded ? applications.length : (overview?.applications.total ?? 0);
  const hasActiveFilters = Boolean(
    q || location || source || experienceLevel || technology || minSalaryInput
  );
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const navItems: {
    id: Tab;
    label: string;
    icon: typeof Briefcase;
    badge?: number;
  }[] = [
    { id: 'offers', label: t.nav.offers, icon: Briefcase },
    {
      id: 'applications',
      label: t.nav.applications,
      icon: Bookmark,
      badge: trackedCount > 0 ? trackedCount : undefined,
    },
    { id: 'analytics', label: t.nav.analytics, icon: BarChart3 },
  ];

  const pageTitle = navItems.find((item) => item.id === activeTab)?.label ?? '';

  const healthDotColor =
    health === 'connected'
      ? 'bg-emerald-500'
      : health === 'demo'
        ? 'bg-indigo-500'
        : health === 'offline'
          ? 'bg-rose-500'
          : 'bg-amber-400';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#0F172A] dark:text-slate-100">
      {/* Collapsible left icon rail (expands cleanly over content on hover) */}
      <aside className="group/sidebar fixed inset-x-0 bottom-0 z-40 flex h-14 items-center justify-around border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B1120] md:inset-y-0 md:right-auto md:h-auto md:w-16 md:flex-col md:items-stretch md:justify-between md:border-r md:border-t-0 md:px-3 md:py-4 md:transition-[width,box-shadow] md:duration-200 md:ease-out md:hover:w-56 md:hover:shadow-xl md:hover:shadow-slate-300/40 md:focus-within:w-56 md:dark:hover:shadow-black/50">
        <div className="flex w-full items-center justify-around md:flex-col md:items-stretch md:gap-4">
          {/* Brand mark */}
          <div className="hidden h-10 items-center gap-3 overflow-hidden whitespace-nowrap md:flex">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#4F46E5] to-[#8B5CF6] text-xs font-extrabold tracking-tight text-white shadow-sm">
              JT
            </div>
            <span className="text-sm font-bold tracking-tight text-slate-900 opacity-0 transition-opacity duration-150 group-hover/sidebar:opacity-100 group-focus-within/sidebar:opacity-100 dark:text-white">
              {t.brandName}
            </span>
          </div>

          {/* Nav items */}
          <nav className="flex items-center gap-1 md:flex-col md:items-stretch md:gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  onClick={(e) => {
                    setActiveTab(item.id);
                    if (e.detail > 0) e.currentTarget.blur();
                  }}
                  className={`flex cursor-pointer items-center overflow-hidden whitespace-nowrap rounded-lg transition-colors md:h-10 md:w-full md:gap-2.5 ${
                    isActive
                      ? 'bg-indigo-50 text-[#4F46E5] dark:bg-indigo-500/15 dark:text-indigo-400'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center">
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <span className="hidden flex-1 text-left text-sm font-medium opacity-0 transition-opacity duration-150 group-hover/sidebar:opacity-100 group-focus-within/sidebar:opacity-100 md:inline">
                    {item.label}
                  </span>
                  {item.badge !== undefined && (
                    <span className="mr-2.5 hidden rounded-full bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-indigo-700 opacity-0 transition-opacity duration-150 group-hover/sidebar:opacity-100 group-focus-within/sidebar:opacity-100 dark:bg-indigo-500/20 dark:text-indigo-300 md:inline">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom API health indicator */}
        <div
          className="hidden h-10 items-center gap-2.5 overflow-hidden whitespace-nowrap md:flex"
          title={t.health[health]}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center">
            <span className={`h-2.5 w-2.5 rounded-full ${healthDotColor}`} />
          </span>
          <span className="text-xs font-medium text-slate-500 opacity-0 transition-opacity duration-150 group-hover/sidebar:opacity-100 group-focus-within/sidebar:opacity-100 dark:text-slate-400">
            {t.health[health]}
          </span>
        </div>
      </aside>

      {/* Main wrapper offset strictly by collapsed rail width */}
      <div className="pb-16 md:pb-8 md:pl-16">
        {/* Top header */}
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-[#0F172A]/90">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
            {/* Left: Title + live stats chips */}
            <div className="flex min-w-0 items-center gap-4">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#4F46E5] to-[#8B5CF6] text-[10px] font-extrabold text-white md:hidden">
                  JT
                </div>
                <h1 className="truncate text-base font-semibold tracking-tight text-slate-900 dark:text-white sm:text-lg">
                  {pageTitle}
                </h1>
              </div>

              {overview && (
                <div className="hidden items-center gap-2 border-l border-slate-200 pl-4 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400 lg:flex">
                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium tabular-nums text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                    {formatNumber(overview.market.total_offers, lang)} {t.stats.offers}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium tabular-nums text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                    {t.stats.activeApps}: {trackedCount}
                  </span>
                  {overview.market.avg_salary_pln !== null && (
                    <span className="hidden items-center gap-1 rounded-full border border-indigo-200/80 bg-indigo-50 px-2.5 py-1 font-medium tabular-nums text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300 xl:inline-flex">
                      {t.stats.avgSalary}: {formatNumber(overview.market.avg_salary_pln, lang)}{' '}
                      {t.stats.perMonth}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Right: Language switch, theme switch, Add Offer (locked EN/PL width) */}
            <div className="flex shrink-0 items-center gap-2.5">
              {/* Language segmented switch */}
              <div
                role="group"
                aria-label={t.header.languageLabel}
                className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
              >
                {(['en', 'pl'] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={lang === code}
                    onClick={() => setLang(code)}
                    className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-semibold uppercase transition-all ${
                      lang === code
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0F172A] dark:text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>

              {/* Theme segmented switch */}
              <div
                role="group"
                aria-label={theme === 'light' ? t.header.switchToDark : t.header.switchToLight}
                className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
              >
                <button
                  type="button"
                  title={t.header.switchToLight}
                  aria-label={t.header.switchToLight}
                  aria-pressed={theme === 'light'}
                  onClick={() => setTheme('light')}
                  className={`cursor-pointer rounded-md p-1.5 transition-all ${
                    theme === 'light'
                      ? 'bg-white text-amber-500 shadow-xs'
                      : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title={t.header.switchToDark}
                  aria-label={t.header.switchToDark}
                  aria-pressed={theme === 'dark'}
                  onClick={() => setTheme('dark')}
                  className={`cursor-pointer rounded-md p-1.5 transition-all ${
                    theme === 'dark'
                      ? 'bg-[#0F172A] text-indigo-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                aria-label={t.header.addOffer}
                className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#4F46E5] px-2.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 sm:px-3.5"
              >
                <span className="inline-grid place-items-center">
                  <span className="col-start-1 row-start-1 inline-flex items-center gap-1.5 whitespace-nowrap">
                    <Plus className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden sm:inline">{t.header.addOffer}</span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="invisible col-start-1 row-start-1 hidden items-center gap-1.5 whitespace-nowrap sm:inline-flex"
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {lang === 'en'
                        ? translations.pl.header.addOffer
                        : translations.en.header.addOffer}
                    </span>
                  </span>
                </span>
              </button>
            </div>
          </div>
        </header>

        {/* Main content */}
        <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
          {IS_DEMO_MODE && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/80 px-3.5 py-2 text-xs text-indigo-800 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200">
              <div className="flex items-center gap-2">
                <Info className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                <span>{t.demo.banner}</span>
              </div>
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-indigo-200 bg-white px-2.5 py-1 font-medium text-indigo-700 transition-colors hover:bg-indigo-100 dark:border-indigo-500/40 dark:bg-[#0F172A] dark:text-indigo-300 dark:hover:bg-indigo-500/20"
              >
                <RotateCcw className="h-3 w-3" />
                {t.demo.resetBtn}
              </button>
            </div>
          )}
          {activeTab === 'offers' && (
            <div className="space-y-4">
              {/* Filter bar */}
              <section className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-[#1E293B]">
                <form
                  onSubmit={handleSearchSubmit}
                  className="grid grid-cols-1 gap-2.5 md:grid-cols-[1.6fr_1fr_140px_190px_auto]"
                >
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={queryInput}
                      onChange={(e) => setQueryInput(e.target.value)}
                      placeholder={t.filters.searchPlaceholder}
                      className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-800 placeholder-slate-400 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100 dark:focus:border-indigo-400 dark:focus:bg-[#0F172A]"
                    />
                  </div>

                  <div className="relative">
                    <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={locationInput}
                      onChange={(e) => setLocationInput(e.target.value)}
                      placeholder={t.filters.locationPlaceholder}
                      className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-800 placeholder-slate-400 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100 dark:focus:border-indigo-400 dark:focus:bg-[#0F172A]"
                    />
                  </div>

                  <input
                    type="number"
                    min={0}
                    value={minSalaryInput}
                    onChange={(e) => setMinSalaryInput(e.target.value)}
                    placeholder={t.filters.minSalaryPlaceholder}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm tabular-nums text-slate-800 placeholder-slate-400 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100 dark:focus:border-indigo-400 dark:focus:bg-[#0F172A]"
                  />

                  <select
                    value={technology}
                    onChange={(e) => {
                      setTechnology(e.target.value);
                      setOffset(0);
                    }}
                    className="h-9 w-full cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200"
                  >
                    <option value="">{t.filters.technologyAll}</option>
                    {filters.technologies.map((tech) => (
                      <option key={tech} value={tech}>
                        {tech}
                      </option>
                    ))}
                  </select>

                  <button
                    type="submit"
                    className="h-9 cursor-pointer rounded-lg bg-[#4F46E5] px-4 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600"
                  >
                    {t.filters.searchBtn}
                  </button>
                </form>

                {/* Secondary compact chips: sources + experience + clear */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3 dark:border-slate-700/70">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSource('');
                        setOffset(0);
                      }}
                      className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                        source === ''
                          ? 'border-[#4F46E5] bg-[#4F46E5] text-white dark:border-indigo-500 dark:bg-indigo-500'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-300'
                      }`}
                    >
                      {t.filters.all}
                      {overview && (
                        <span className="ml-1 tabular-nums opacity-80">
                          {formatNumber(overview.market.total_offers, lang)}
                        </span>
                      )}
                    </button>

                    {filters.sources.map((src) => {
                      const active = source === src;
                      const count = sourceCounts.get(src.toLowerCase());
                      return (
                        <button
                          key={src}
                          type="button"
                          onClick={() => {
                            setSource(active ? '' : src);
                            setOffset(0);
                          }}
                          className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#4F46E5] bg-[#4F46E5] text-white dark:border-indigo-500 dark:bg-indigo-500'
                              : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-300 dark:hover:border-indigo-400/50'
                          }`}
                        >
                          {formatSourceLabel(src)}
                          {count !== undefined && (
                            <span className="ml-1 tabular-nums opacity-75">
                              {formatNumber(count, lang)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {filters.experience_levels.map((level) => {
                      const active = experienceLevel === level;
                      return (
                        <button
                          key={level}
                          type="button"
                          onClick={() => {
                            setExperienceLevel(active ? '' : level);
                            setOffset(0);
                          }}
                          className={`cursor-pointer rounded-md border px-2 py-1 text-[11px] font-medium capitalize transition-colors ${
                            active
                              ? 'border-violet-500 bg-violet-50 text-violet-700 dark:border-violet-400/50 dark:bg-violet-500/20 dark:text-violet-300'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-300'
                          }`}
                        >
                          {level}
                        </button>
                      );
                    })}

                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={handleClearFilters}
                        className="ml-1 inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                      >
                        <X className="h-3.5 w-3.5" />
                        {t.filters.clearAll}
                      </button>
                    )}
                  </div>
                </div>
              </section>

              {/* Results toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-3">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                      {formatNumber(total, lang)}
                    </span>{' '}
                    {t.offers.found}
                  </p>
                  <span className="hidden text-xs text-slate-400 dark:text-slate-500 sm:inline">
                    {t.offers.hoverHint}
                  </span>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  {t.offers.sortLabel}:
                  <select
                    value={sort}
                    onChange={(e) => {
                      setSort(e.target.value as SortOption);
                      setOffset(0);
                    }}
                    className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-[#1E293B] dark:text-slate-200"
                  >
                    <option value="newest">{t.offers.sortNewest}</option>
                    <option value="salary_desc">{t.offers.sortSalaryDesc}</option>
                    <option value="salary_asc">{t.offers.sortSalaryAsc}</option>
                  </select>
                </label>
              </div>

              {/* Loading / Error / Empty / List */}
              {loading ? (
                <div className="space-y-2">
                  {Array.from({ length: 10 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="h-[58px] animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#1E293B]"
                    />
                  ))}
                </div>
              ) : error ? (
                <div className="rounded-xl border border-rose-200 bg-white p-8 text-center dark:border-rose-500/30 dark:bg-[#1E293B]">
                  <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">
                    {t.offers.errorTitle}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {t.offers.errorDesc} ({error})
                  </p>
                  <button
                    type="button"
                    onClick={() => setReloadTick((prev) => prev + 1)}
                    className="mt-4 cursor-pointer rounded-lg bg-[#4F46E5] px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    {t.offers.retry}
                  </button>
                </div>
              ) : offers.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#1E293B]">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {t.offers.emptyTitle}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {t.offers.emptyDesc}
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {offers.map((offer) => (
                    <OfferRow
                      key={offer.id}
                      offer={offer}
                      lang={lang}
                      isSaved={savedAppByOfferId.has(offer.id)}
                      isSaving={savingId === offer.id}
                      onToggleSave={handleToggleSaveOffer}
                    />
                  ))}
                </div>
              )}

              {/* Pagination */}
              {!loading && !error && total > PAGE_SIZE && (
                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {t.offers.page}{' '}
                    <strong className="tabular-nums text-slate-900 dark:text-white">
                      {currentPage}
                    </strong>{' '}
                    {t.offers.of}{' '}
                    <strong className="tabular-nums text-slate-900 dark:text-white">
                      {totalPages}
                    </strong>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={offset === 0}
                      onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_SIZE))}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-[#1E293B] dark:text-slate-200"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      {t.offers.prev}
                    </button>
                    <button
                      type="button"
                      disabled={offset + PAGE_SIZE >= total}
                      onClick={() => setOffset((prev) => prev + PAGE_SIZE)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-[#1E293B] dark:text-slate-200"
                    >
                      {t.offers.next}
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'applications' && (
            <ApplicationsView
              applications={applications}
              loading={appsLoading}
              error={appsError}
              lang={lang}
              onRetry={() => setAppsReloadTick((prev) => prev + 1)}
              onOpenAddModal={() => setIsAddModalOpen(true)}
              onUpdate={handleUpdateApplication}
              onDelete={handleDeleteApplication}
              onFlushDeferredToast={flushDeferredToast}
            />
          )}

          {activeTab === 'analytics' && (
            <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-xs dark:border-slate-800 dark:bg-[#1E293B]">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                {t.placeholders.analyticsTitle}
              </h2>
              <p className="mt-2 max-w-xl text-sm text-slate-500 dark:text-slate-400">
                {t.placeholders.analyticsDesc}
              </p>
            </div>
          )}
        </main>
      </div>

      {/* Add manual application modal */}
      {isAddModalOpen && (
        <ApplicationModal
          lang={lang}
          onClose={() => setIsAddModalOpen(false)}
          onSubmit={handleCreateApplication}
        />
      )}

      {/* Subtle toast(s) */}
      {toasts.length > 0 && (
        <div className="pointer-events-none fixed bottom-16 right-4 z-50 flex flex-col items-end gap-2 md:bottom-5">
          {toasts.map((msg) => (
            <div
              key={msg}
              className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white shadow-lg dark:bg-[#4F46E5]"
            >
              {msg}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
