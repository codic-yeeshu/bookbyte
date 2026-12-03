import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import { getJournal } from '../api/journal';

// Mockups 1k (desktop) and 2j (mobile).

const PAGE_LIMIT = 12;

const KINDS = [
  { value: 'all', label: 'All' },
  { value: 'essay', label: 'Essays', single: 'Essay', cta: 'Read the essay →' },
  { value: 'interview', label: 'Interviews', single: 'Interview', cta: 'Read the interview →' },
  { value: 'reading-list', label: 'Reading lists', single: 'Reading list', cta: 'Read the list →' },
  { value: 'shop-notes', label: 'Shop notes', single: 'Shop notes', cta: 'Read the notes →' },
];

const kindMeta = (kind) => KINDS.find((k) => k.value === kind);
const kindLabel = (kind) => kindMeta(kind)?.single ?? kind;
const kindCta = (kind) => kindMeta(kind)?.cta ?? 'Read the piece →';

const formatDate = (d, opts) => {
  if (!d) return '';
  const date = new Date(d);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB', opts);
};
const shortDate = (d) => formatDate(d, { day: '2-digit', month: 'short' });
const longDate = (d) => formatDate(d, { day: 'numeric', month: 'short', year: 'numeric' });

const splitTitle = (title = '') => {
  const parts = title.trim().split(/\s+/);
  if (parts.length <= 1) return { lead: title, emphasis: '' };
  return { lead: parts.slice(0, -1).join(' '), emphasis: parts[parts.length - 1] };
};

// Striped "plate" placeholder from the mockups, used when a post has no heroImageUrl.
const Plate = ({ src, alt, label, className, framed = true }) => {
  const frameClass = framed && 'border-[6px] border-surface outline outline-divider';
  if (src) {
    return (
      <div className={clsx('overflow-hidden bg-surface', frameClass, className)}>
        <img src={src} alt={alt || ''} loading="lazy" className="h-full w-full object-cover" />
      </div>
    );
  }
  return (
    <div
      className={clsx(
        'grid place-items-center bg-[repeating-linear-gradient(135deg,var(--color-surface)_0_14px,var(--bb-raised)_14px_28px)] text-xs text-muted italic',
        frameClass,
        className
      )}
    >
      {label}
    </div>
  );
};

const JournalPage = () => {
  const [kind, setKind] = useState('all');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let active = true;
    setStatus('loading');
    getJournal({ kind, page, limit: PAGE_LIMIT })
      .then((res) => {
        if (!active) return;
        setData(res);
        setStatus('ready');
      })
      .catch(() => {
        if (!active) return;
        setStatus('error');
      });
    return () => { active = false; };
  }, [kind, page]);

  const selectKind = (next) => {
    setKind(next);
    setPage(1);
  };

  const goToPage = (next) => {
    setPage(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const featured = page === 1 ? data?.featured : null;
  const posts = data?.data || [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));
  const featuredTitle = featured ? splitTitle(featured.title) : null;

  return (
    <div className="pb-7 lg:pb-20">
      <header className="flex flex-col items-center gap-1.5 pt-7 text-center lg:gap-3 lg:border-b lg:border-divider lg:pt-16 lg:pb-7">
        <span className="eyebrow tracking-[.16em]">
          Essays · Interviews · <span className="lg:hidden">Lists</span><span className="hidden lg:inline">Reading lists</span>
        </span>
        <h1 className="m-0 text-[60px] leading-[.95] font-normal tracking-[-0.03em] lg:text-[96px]">
          The <em className="text-accent">Journal</em>
        </h1>
        <nav
          aria-label="Journal sections"
          className="mt-4 flex w-full gap-[22px] overflow-x-auto border-b border-divider px-5 text-sm [scrollbar-width:none] lg:mt-3.5 lg:w-auto lg:justify-center lg:gap-7 lg:border-0 lg:px-0"
        >
          {KINDS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={kind === value}
              onClick={() => selectKind(value)}
              className={clsx(
                '-mb-px flex-none border-b pb-2.5 lg:mb-0 lg:pb-[3px]',
                kind === value ? 'border-accent text-accent' : 'border-transparent text-ink hover:text-accent'
              )}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      {status === 'loading' ? (
        <div className="page pt-6"><div className="h-72 animate-pulse rounded bg-surface" /></div>
      ) : status === 'error' ? (
        <div className="page py-10">
          <p className="m-0 text-muted italic">Couldn't load the Journal right now. Please try again shortly.</p>
        </div>
      ) : (
        <>
          {featured && (
            <section className="page flex flex-col gap-3 pt-6 lg:grid lg:grid-cols-[1.3fr_1fr] lg:items-center lg:gap-14 lg:py-14">
              <Link to={`/journal/${featured.slug}`} aria-label={featured.title} className="block">
                <Plate
                  src={featured.heroImageUrl}
                  alt={featured.title}
                  label="Feature photograph"
                  className="aspect-[4/3]"
                />
              </Link>
              <div className="flex flex-col gap-3 lg:gap-[18px]">
                <span className="text-[11px] tracking-[.14em] text-accent-ink uppercase lg:tracking-[.16em]">
                  {kindLabel(featured.kind)} · {featured.readMinutes} min read
                </span>
                <h2 className="m-0 text-[32px] leading-[1.04] font-normal text-balance lg:text-[52px] lg:leading-[1.02] lg:tracking-[-0.015em]">
                  <Link to={`/journal/${featured.slug}`} className="text-left text-ink no-underline hover:text-accent">
                    {featuredTitle.lead}
                    {featuredTitle.emphasis && <> <em>{featuredTitle.emphasis}</em></>}
                  </Link>
                </h2>
                {featured.dek && (
                  <p className="m-0 hidden text-[15px] leading-[1.65] text-muted lg:block">{featured.dek}</p>
                )}
                <div className="flex items-center justify-between lg:border-t lg:border-divider lg:pt-3.5">
                  <span className="text-xs text-muted italic lg:text-[13px]">
                    By {featured.author}
                    {longDate(featured.publishedAt) && <> · {longDate(featured.publishedAt)}</>}
                  </span>
                  <Link
                    to={`/journal/${featured.slug}`}
                    className="hidden text-sm text-accent underline underline-offset-4 lg:inline"
                  >
                    {kindCta(featured.kind)}
                  </Link>
                </div>
              </div>
            </section>
          )}

          <section className={clsx('page pt-5 lg:pt-12', featured && 'lg:border-t lg:border-divider')}>
            {posts.length === 0 && !featured && (
              <p className="m-0 py-6 text-muted italic">Nothing in this section yet.</p>
            )}
            {posts.length > 0 && (
              <div className="flex flex-col lg:grid lg:grid-cols-3 lg:gap-x-8 lg:gap-y-10">
                {posts.map((p) => (
                  <Link
                    key={p.slug}
                    to={`/journal/${p.slug}`}
                    className="group grid grid-cols-[1fr_92px] gap-3.5 border-t border-divider py-4 text-left text-ink no-underline lg:flex lg:flex-col lg:gap-3 lg:border-t-0 lg:py-0"
                  >
                    <Plate
                      src={p.heroImageUrl}
                      alt={p.title}
                      label={<span className="hidden lg:inline">Image</span>}
                      className="order-2 aspect-square rounded-[2px] border border-divider outline-0 lg:order-none lg:aspect-[3/2] lg:rounded-none lg:border-[6px] lg:border-surface lg:outline-1"
                    />
                    <span className="flex flex-col gap-1 lg:contents">
                      <span className="text-[10px] tracking-[.14em] text-accent-ink uppercase lg:text-[11px]">
                        {kindLabel(p.kind)} · {p.readMinutes} min
                      </span>
                      <span className="font-heading text-xl leading-[1.1] font-medium text-balance group-hover:text-accent lg:text-[27px] lg:leading-[1.08]">
                        {p.title}
                      </span>
                      {p.dek && (
                        <span className="hidden text-sm leading-[1.55] text-muted lg:block">{p.dek}</span>
                      )}
                      <span className="text-xs text-muted italic">
                        {p.author}
                        {shortDate(p.publishedAt) && <span className="hidden lg:inline"> · {shortDate(p.publishedAt)}</span>}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            )}

            {totalPages > 1 && (
              <div className="mt-10 flex items-center justify-between border-t border-divider pt-6 text-sm">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => goToPage(page - 1)}
                  className="btn btn-secondary"
                >
                  ← Previous
                </button>
                <span className="text-muted tabular-nums">Page {page} of {totalPages}</span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => goToPage(page + 1)}
                  className="btn btn-secondary"
                >
                  Next →
                </button>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};

export default JournalPage;
