import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import { SlidersHorizontal } from 'lucide-react';
import {
  getForYou,
  saveForYouPreferences,
} from '../api/recommendations';
import { FINDER_FORMATS, FINDER_LENGTHS } from '../constants/recommendations';
import BookCover from './BookCover';

const Chip = ({ on, onClick, italic, children }) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className={clsx(
      'rounded-full border px-3.5 py-1.5 text-[13px] transition-colors',
      on ? 'border-accent bg-accent/12 text-accent-ink' : 'border-divider text-ink hover:border-ink/45',
      italic && 'italic'
    )}
  >
    {children}
  </button>
);

const SuggestedForYou = ({ genres = [], limit = 6 }) => {
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState({ genres: [], authors: [], format: '', length: '' });

  useEffect(() => {
    let active = true;
    setLoading(true);
    getForYou({ limit })
      .then((res) => {
        if (!active) return;
        setState(res);
        setDraft({
          genres: res.preferences?.genres || [],
          authors: res.preferences?.authors || [],
          format: res.preferences?.format || '',
          length: res.preferences?.length || '',
        });
        setEditing(Boolean(res.needsPreferences) || (res.data || []).length === 0);
      })
      .catch((err) => {
        if (!active) return;
        console.error(err);
        setError("Couldn't load your suggestions right now.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [limit]);

  const toggleIn = (key, value) =>
    setDraft((prev) => ({
      ...prev,
      [key]: prev[key].includes(value) ? prev[key].filter((x) => x !== value) : [...prev[key], value],
    }));

  const pickOne = (key, value) =>
    setDraft((prev) => ({ ...prev, [key]: prev[key] === value ? '' : value }));

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    if (!draft.genres.length && !draft.authors.length && !draft.format && !draft.length) {
      setError('Pick at least one genre, author, format, or length.');
      return;
    }
    setSaving(true);
    try {
      const res = await saveForYouPreferences(draft, limit);
      setState((prev) => ({
        ...res,
        availableGenres: res.availableGenres || prev?.availableGenres,
        availableAuthors: res.availableAuthors || prev?.availableAuthors,
      }));
      setEditing((res.data || []).length === 0);
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't save your tastes right now.");
    } finally {
      setSaving(false);
    }
  };

  const genreOptions = genres.length ? genres : state?.availableGenres || [];
  const authorOptions = state?.availableAuthors || [];
  const items = state?.data || [];
  const showPicker = !loading && Boolean(state) && (editing || state.needsPreferences || items.length === 0);

  return (
    <section className="flex flex-col gap-[18px] pt-8 pb-4 lg:page lg:gap-8 lg:pt-0 lg:pb-[72px]">
      <div className="flex items-end justify-between px-5 lg:px-0">
        <div>
          <span className="eyebrow hidden tracking-[.16em] lg:inline">
            {state?.source === 'activity' ? 'From your shelf & orders' : 'Tuned to your taste'}
          </span>
          <h2 className="m-0 text-[34px] leading-none font-normal lg:mt-1.5 lg:text-[52px]">
            Suggested <em className="text-accent">for you</em>
          </h2>
        </div>

        {!loading && items.length > 0 && (
          <button
            type="button"
            onClick={() => { setError(''); setEditing((v) => !v); }}
            className="inline-flex items-center gap-1.5 border-b border-current pb-0.5 text-[13px] text-ink hover:text-accent lg:text-sm"
          >
            <SlidersHorizontal size={14} strokeWidth={1.6} />
            {editing ? 'Back to picks' : 'Tune your tastes'}
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex gap-4 overflow-x-auto px-5 pb-2 [scrollbar-width:none] lg:grid lg:grid-cols-6 lg:gap-7 lg:overflow-visible lg:px-0 lg:pb-0">
          {Array.from({ length: limit }, (_, i) => (
            <div key={i} className="aspect-[2/3] w-[132px] flex-none animate-pulse rounded-[2px_4px_4px_2px] bg-surface lg:w-auto" />
          ))}
        </div>
      ) : showPicker ? (
        <form
          onSubmit={handleSave}
          className="mx-5 flex flex-col gap-5 rounded-md border border-divider bg-raised p-5 lg:mx-0 lg:gap-6 lg:p-8"
        >
          <div className="flex flex-col gap-1.5">
            <h3 className="m-0 font-heading text-2xl font-normal lg:text-[30px]">
              {state?.needsPreferences
                ? 'Your shelf is still empty — tell us what you love'
                : items.length === 0
                  ? 'No exact matches for those filters yet — widen a pick'
                  : 'Update your reading tastes'}
            </h3>
            <p className="m-0 text-sm text-muted">
              Select as many genres, authors, and reading preferences as you like. We'll match books to your taste and remember them for next time.
            </p>
          </div>

          {genreOptions.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-xs tracking-[.12em] text-muted uppercase">Favourite genres</span>
              <div className="flex flex-wrap gap-2">
                {genreOptions.map((g) => (
                  <Chip
                    key={g.slug}
                    on={draft.genres.includes(g.slug)}
                    onClick={() => toggleIn('genres', g.slug)}
                  >
                    {g.name}
                  </Chip>
                ))}
              </div>
            </div>
          )}

          {authorOptions.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-xs tracking-[.12em] text-muted uppercase">Authors you enjoy</span>
              <div className="flex flex-wrap gap-2">
                {authorOptions.map((author) => (
                  <Chip
                    key={author}
                    italic
                    on={draft.authors.includes(author)}
                    onClick={() => toggleIn('authors', author)}
                  >
                    {author}
                  </Chip>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:gap-8">
            <div className="flex flex-col gap-2">
              <span className="text-xs tracking-[.12em] text-muted uppercase">Preferred format</span>
              <div className="flex flex-wrap gap-2">
                {FINDER_FORMATS.map((f) => (
                  <Chip
                    key={f.value}
                    on={draft.format === f.value}
                    onClick={() => pickOne('format', f.value)}
                  >
                    {f.label}
                  </Chip>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs tracking-[.12em] text-muted uppercase">Reading length</span>
              <div className="flex flex-wrap gap-2">
                {FINDER_LENGTHS.map((l) => (
                  <Chip
                    key={l.value}
                    on={draft.length === l.value}
                    onClick={() => pickOne('length', l.value)}
                  >
                    {l.label}
                  </Chip>
                ))}
              </div>
            </div>
          </div>

          {error && <p role="alert" className="m-0 text-sm text-danger">{error}</p>}

          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={saving} className="btn btn-primary px-6 py-3 text-sm lg:text-base">
              {saving ? 'Finding books…' : 'Show my recommendations'}
            </button>
            {items.length > 0 && (
              <button type="button" onClick={() => setEditing(false)} className="btn btn-ghost text-sm">
                Cancel
              </button>
            )}
          </div>
        </form>
      ) : error ? (
        <p className="m-0 px-5 text-muted italic lg:px-0">{error}</p>
      ) : (
        <div className="flex gap-4 overflow-x-auto px-5 pb-2 [scrollbar-width:none] lg:grid lg:grid-cols-6 lg:gap-7 lg:overflow-visible lg:px-0 lg:pb-0">
          {items.map(({ book, reasons = [] }) => (
            <Link
              key={book._id}
              to={`/book/${book._id}`}
              className="flex w-[132px] flex-none flex-col gap-2 text-ink no-underline lg:w-auto lg:gap-3"
            >
              <BookCover book={book} />
              <div className="flex flex-col gap-0.5">
                {reasons.length > 0 && (
                  <span className="truncate text-[11px] text-accent-ink">
                    {reasons.slice(0, 2).join(' · ')}
                  </span>
                )}
                <span className="line-clamp-2 font-heading text-[17px] leading-[1.15] font-semibold lg:text-[19px]">
                  {book.title}
                </span>
                <span className="text-xs text-muted italic lg:text-[13px]">{book.author}</span>
                <div className="mt-1 flex items-baseline justify-between lg:mt-1.5">
                  <span className="font-heading text-lg tabular-nums lg:text-xl">₹{book.price}</span>
                  {book.ratingAverage > 0 && (
                    <span className="hidden text-xs text-accent lg:inline">★ {book.ratingAverage.toFixed(1)}</span>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
};

export default SuggestedForYou;
