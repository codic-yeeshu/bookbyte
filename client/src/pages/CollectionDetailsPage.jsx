import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getCollectionBySlug } from '../api/collections';
import BookCard from '../components/BookCard';

const PAGE_LIMIT = 24;

const splitTitle = (title = '') => {
  const parts = title.trim().split(/\s+/);
  if (parts.length <= 1) return { lead: title, emphasis: '' };
  return { lead: parts.slice(0, -1).join(' '), emphasis: parts[parts.length - 1] };
};

const CollectionDetailsPage = () => {
  const { slug } = useParams();
  const [collection, setCollection] = useState(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    setPage(1);
  }, [slug]);

  useEffect(() => {
    let active = true;
    setStatus('loading');
    getCollectionBySlug(slug, { page, limit: PAGE_LIMIT })
      .then((res) => {
        if (!active) return;
        setCollection(res.data);
        setTotal(res.total ?? res.data?.count ?? 0);
        setStatus('ready');
      })
      .catch((err) => {
        if (!active) return;
        setStatus(err.response?.status === 404 ? 'not-found' : 'error');
      });
    return () => { active = false; };
  }, [slug, page]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));

  const goToPage = (next) => {
    setPage(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (status === 'not-found' || status === 'error') {
    return (
      <div className="page flex flex-col items-start gap-4 pt-12 pb-16 lg:pt-16">
        <span className="eyebrow tracking-[.16em]">Curated shelf</span>
        <h1 className="m-0 text-[42px] leading-none font-normal tracking-[-0.025em] lg:text-[64px]">
          {status === 'not-found' ? "We couldn't find that shelf." : "Couldn't load this shelf right now."}
        </h1>
        <p className="m-0 max-w-[460px] text-muted">
          {status === 'not-found'
            ? 'It may have been retired or renamed.'
            : 'Please try again in a moment.'}
        </p>
        <Link to="/collections" className="btn btn-secondary">← All collections</Link>
      </div>
    );
  }

  const heading = collection ? splitTitle(collection.title) : null;
  const books = collection?.books || [];

  return (
    <div className="page pb-12 lg:pb-20">
      <div className="flex flex-col gap-4 border-b border-divider pt-7 pb-6 lg:grid lg:grid-cols-[1fr_minmax(260px,420px)] lg:items-end lg:gap-14 lg:pt-14 lg:pb-10">
        <div className="flex flex-col gap-2.5">
          <Link to="/collections" className="self-start text-sm text-muted no-underline hover:text-accent">
            ← All collections
          </Link>
          <span className="eyebrow tracking-[.16em]">Curated shelf</span>
          {status === 'loading' && !collection ? (
            <div className="h-14 w-72 animate-pulse rounded bg-surface lg:h-20 lg:w-96" />
          ) : (
            <h1 className="m-0 text-[44px] leading-none font-normal tracking-[-0.025em] lg:text-[72px]">
              {heading.lead}
              {heading.emphasis && <> <em className="text-accent">{heading.emphasis}</em></>}
            </h1>
          )}
        </div>

        {collection && (
          <div className="flex flex-col gap-2.5">
            {(collection.blurb || collection.description) && (
              <p className="m-0 text-sm leading-[1.6] text-muted lg:text-[15px] lg:leading-[1.65]">
                {collection.blurb || collection.description}
              </p>
            )}
            <span className="text-[13px] text-muted italic">
              {total} {total === 1 ? 'book' : 'books'} · curated by {collection.curator}
            </span>
          </div>
        )}
      </div>

      <div className="pt-7 lg:pt-12">
        {status === 'loading' ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4 lg:gap-x-7 lg:gap-y-12">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="flex flex-col gap-3">
                <div className="aspect-[2/3] animate-pulse rounded bg-surface" />
                <div className="h-4 w-3/4 animate-pulse rounded bg-surface" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-surface" />
              </div>
            ))}
          </div>
        ) : books.length === 0 ? (
          <div className="flex flex-col items-start gap-3 py-8">
            <p className="m-0 font-heading text-2xl">This shelf is still being arranged.</p>
            <p className="m-0 text-muted">No books have been shelved here yet.</p>
            <Link to="/discover" className="btn btn-primary">Browse all books</Link>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4 lg:gap-x-7 lg:gap-y-12">
              {books.map((book) => (
                <BookCard key={book._id} book={book} />
              ))}
            </div>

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
          </>
        )}
      </div>
    </div>
  );
};

export default CollectionDetailsPage;
