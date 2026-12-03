import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import toast from 'react-hot-toast';
import { getAllBooks, getBestsellers } from '../api/books';
import { getNewAndNotable } from '../api/curation';
import { useBag } from '../hooks/useBag';
import BookCover from '../components/BookCover';

// Mockups 1i (desktop) and 2h (mobile).

const VIEWS = [
  { value: 'week', label: 'This week', short: 'This week' },
  { value: 'month', label: 'This month', short: 'Month' },
  { value: 'coming', label: 'Coming soon', short: 'Coming' },
];

const ARRIVALS = { week: 6, month: 12 };
const FORMAT_LABELS = { hardcover: 'Hardcover', paperback: 'Paperback', ebook: 'eBook', audiobook: 'Audiobook' };

const weekOf = () => {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // Monday
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
};

const formatDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

const movement = ({ rank, previousRank }) => {
  if (previousRank === null || previousRank === undefined) return 'New';
  if (previousRank === rank) return '—';
  return previousRank > rank ? `▲ ${previousRank - rank}` : `▼ ${rank - previousRank}`;
};

const Featured = ({ featured, onAdd }) => (
  <div className="flex gap-5 rounded-md border border-accent p-5 lg:grid lg:grid-cols-[280px_1fr] lg:items-center lg:gap-12 lg:border-0 lg:p-0">
    <Link to={`/book/${featured.book._id}`} aria-label={featured.book.title}>
      <BookCover book={featured.book} tone={1} titleSize={15} shadow="lg" className="w-[110px] shrink-0 lg:w-auto" />
    </Link>
    <div className="flex flex-col gap-2 lg:gap-[18px]">
      <span className="tag tag-accent self-start">{featured.label}</span>
      <Link to={`/book/${featured.book._id}`} className="text-ink no-underline hover:text-accent">
        <h2 className="m-0 text-[26px] leading-none font-normal lg:text-[56px]">{featured.book.title}</h2>
      </Link>
      <span className="font-heading text-sm text-muted italic lg:text-[22px]">
        {featured.book.author}{featured.subtitle && <> · {featured.subtitle}</>}
      </span>
      {featured.blurb && <p className="m-0 hidden line-clamp-3 text-[15px] leading-[1.65] text-muted lg:block">{featured.blurb}</p>}
      <div className="mt-1 flex items-center gap-3">
        <button type="button" onClick={onAdd} className="btn btn-primary btn-block lg:w-auto">
          <span className="lg:hidden">Add</span><span className="hidden lg:inline">Add to bag</span> · ₹{featured.book.price}
        </button>
        {/* TODO(#12): extracts. */}
        <button type="button" onClick={() => toast('Extracts are coming soon.')} className="btn btn-ghost hidden lg:inline-flex">Read an extract</button>
      </div>
    </div>
  </div>
);

const Bestsellers = ({ list }) => (
  <div className="flex flex-col">
    <span className="border-b border-ink pb-2.5 font-heading text-[30px] font-normal lg:text-[26px] lg:font-medium">The bestseller list</span>
    {list.length === 0 ? (
      <p className="m-0 py-6 text-sm text-muted italic">No bestsellers ranked yet.</p>
    ) : (
      list.map((entry) => {
        const book = entry.book || entry;
        return (
          <Link
            key={book._id || entry.rank}
            to={book._id ? `/book/${book._id}` : `/discover?q=${encodeURIComponent(book.title)}`}
            className="grid grid-cols-[46px_1fr_auto] items-baseline gap-3 border-b border-divider py-3 text-ink no-underline hover:text-accent lg:grid-cols-[40px_1fr_auto]"
          >
            <span className="font-heading text-[28px] leading-none text-accent tabular-nums">{entry.rank}</span>
            <span className="flex flex-col">
              <span className="font-heading text-[19px] leading-[1.15] font-semibold">{book.title}</span>
              <span className="text-xs text-muted italic">{book.author}</span>
            </span>
            <span className="text-xs text-muted">{movement(entry)}</span>
          </Link>
        );
      })
    )}
  </div>
);

const ComingSoon = ({ list, onPreorder }) => (
  <section className="flex flex-col gap-4">
    <h2 className="m-0 text-[32px] font-normal lg:text-[44px]">Coming <em>soon</em></h2>
    {list.length === 0 ? (
      <p className="m-0 border-y border-divider py-6 text-muted italic">No upcoming releases announced yet — check back soon.</p>
    ) : (
      <>
        <table className="hidden w-full border-collapse text-sm lg:table">
          <thead>
            <tr className="border-b border-divider text-left text-[11px] tracking-[.08em] text-ink/60 uppercase">
              {['Release', 'Title', 'Author', 'Format', ''].map((h) => <th key={h} className="p-2.5 font-normal">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {list.map((c) => (
              <tr key={c._id || c.title} className="border-b border-divider hover:bg-ink/[.04]">
                <td className="w-[140px] p-2.5 tabular-nums">{formatDate(c.releaseDate)}</td>
                <td className="p-2.5 font-heading text-[19px] font-semibold">
                  <Link to={`/book/${c._id}`} className="text-ink no-underline hover:text-accent">{c.title}</Link>
                </td>
                <td className="p-2.5 text-muted italic">{c.author}</td>
                <td className="p-2.5">{FORMAT_LABELS[c.format] || c.format || 'Paperback'}</td>
                <td className="p-2.5 text-right">
                  <button type="button" onClick={() => onPreorder(c)} className="btn btn-secondary px-3 py-[5px] text-[13px]">Pre-order · ₹{c.price}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex flex-col lg:hidden">
          {list.map((c) => (
            <div key={c._id || c.title} className="flex items-center justify-between gap-3 border-b border-divider py-3.5">
              <div className="flex flex-col">
                <span className="text-xs text-accent-ink tabular-nums">{formatDate(c.releaseDate)}</span>
                <Link to={`/book/${c._id}`} className="font-heading text-xl font-semibold text-ink no-underline">{c.title}</Link>
                <span className="text-xs text-muted italic">{c.author}</span>
              </div>
              <button type="button" onClick={() => onPreorder(c)} className="btn btn-secondary min-h-10 text-[13px]">Pre-order</button>
            </div>
          ))}
        </div>
      </>
    )}
  </section>
);

const NewNotablePage = () => {
  const { addToBag, addCuratedToBag } = useBag();
  const [view, setView] = useState('week');
  const [data, setData] = useState(null);
  const [bestsellers, setBestsellers] = useState([]);
  const [books, setBooks] = useState([]);
  const [booksStatus, setBooksStatus] = useState('loading');
  const isFirstView = useRef(true);

  useEffect(() => {
    getNewAndNotable({ period: 'week' })
      .then((res) => {
        setData(res.data);
        setBestsellers(res.data?.bestsellers || []);
      })
      .catch(() => {});
    getAllBooks({ sort: 'new', limit: ARRIVALS.month })
      .then((res) => {
        const now = Date.now();
        const released = (res.data || []).filter((b) => !b.releaseDate || new Date(b.releaseDate).getTime() <= now);
        setBooks(released);
        setBooksStatus('ready');
      })
      .catch((err) => { console.error(err); setBooksStatus('error'); });
  }, []);

  useEffect(() => {
    if (isFirstView.current) {
      isFirstView.current = false;
      return;
    }
    if (view !== 'week' && view !== 'month') return;
    getBestsellers({ period: view, limit: 6 })
      .then((res) => setBestsellers(res.data || []))
      .catch(() => {});
  }, [view]);

  const handlePreorder = (book) => {
    if (!book?._id) {
      toast(`Pre-orders for ${book?.title || 'this book'} open soon.`);
      return;
    }
    addToBag(book._id);
  };

  const arrivals = books.slice(0, ARRIVALS[view] ?? 0);

  return (
    <div className="pb-11 lg:pb-0">
      <div className="page flex flex-col gap-4 pt-7 lg:flex-row lg:items-end lg:justify-between lg:border-b lg:border-divider lg:pt-16 lg:pb-8">
        <div className="flex flex-col gap-2.5">
          <span className="eyebrow tracking-[.16em]">Week of {weekOf()}</span>
          <h1 className="m-0 text-[50px] leading-none font-normal tracking-[-0.025em] lg:text-[76px]">
            New &amp; <em className="text-accent">Notable</em>
          </h1>
        </div>
        <div className="seg flex lg:inline-flex">
          {VIEWS.map(({ value, label, short }) => (
            <label key={value} className="seg-opt min-h-10 flex-1 justify-center whitespace-nowrap lg:min-h-0">
              <input type="radio" name="new-notable-view" checked={view === value} onChange={() => setView(value)} />
              <span className="lg:hidden">{short}</span><span className="hidden lg:inline">{label}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="page flex flex-col gap-11 pt-5 lg:gap-16 lg:pt-14 lg:pb-20">
        {data && view !== 'coming' && (
          <div className="flex flex-col gap-11 lg:grid lg:grid-cols-[1fr_1px_380px] lg:gap-14">
            {data.featured && (
              <Featured featured={data.featured} onAdd={() => addCuratedToBag(data.featured.book, books)} />
            )}
            <div className="hidden bg-divider lg:block" />
            <Bestsellers list={bestsellers} />
          </div>
        )}

        {view !== 'coming' && (
          <section className="flex flex-col gap-4 lg:gap-7">
            <h2 className="m-0 text-[32px] font-normal lg:text-[44px]">Just <em>arrived</em></h2>
            {booksStatus === 'error' ? (
              <p className="m-0 text-muted italic">Couldn't load the newest books right now.</p>
            ) : (
              <div className={clsx(
                '-mx-5 flex gap-3.5 overflow-x-auto px-5 pb-2 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-6 lg:gap-7 lg:overflow-visible lg:px-0',
                view === 'month' && 'lg:gap-y-10'
              )}>
                {booksStatus === 'loading'
                  ? Array.from({ length: 6 }, (_, i) => <div key={i} className="aspect-[2/3] w-28 flex-none animate-pulse rounded bg-surface lg:w-auto" />)
                  : arrivals.map((b) => (
                      <Link key={b._id} to={`/book/${b._id}`} className="flex w-28 flex-none flex-col gap-2.5 text-ink no-underline lg:w-auto">
                        <BookCover book={b} />
                        <span className="line-clamp-2 font-heading text-base leading-[1.15] font-semibold lg:text-lg">{b.title}</span>
                        <span className="font-heading text-base text-muted tabular-nums lg:text-lg">₹{b.price}</span>
                      </Link>
                    ))}
              </div>
            )}
          </section>
        )}

        {data && view !== 'month' && <ComingSoon list={data.comingSoon} onPreorder={handlePreorder} />}
      </div>
    </div>
  );
};

export default NewNotablePage;
