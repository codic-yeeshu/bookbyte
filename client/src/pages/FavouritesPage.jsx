import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  getFavouriteBooks,
  moveFavouriteToBag,
  removeBookFromFavourite,
  updateFavouriteList,
} from '../api/favourite';
import { addToCart } from '../api/cart';
import { useAuth } from '../hooks/useAuth';
import { useBag } from '../hooks/useBag';
import BookCover from '../components/BookCover';

// Mockups 1e (desktop) and 2d (mobile).

const VIEWS = [
  { label: 'All', value: 'all' },
  { label: 'Want to read', value: 'want-to-read' },
  { label: 'On sale', value: 'on-sale' },
];

const formatSavedAt = (savedAt) => {
  if (!savedAt) return 'recently';
  const date = new Date(savedAt);
  if (Number.isNaN(date.getTime())) return 'recently';
  const days = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 14) return 'last week';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(date);
};

const normalizeFavouriteItem = (entry) => {
  const book = entry?.book && typeof entry.book === 'object' ? entry.book : entry;
  return {
    ...book,
    savedAt: entry?.savedAt || null,
    savedLabel: formatSavedAt(entry?.savedAt),
    list: entry?.list === 'want-to-read' ? 'want-to-read' : 'saved',
    onSale: Boolean(entry?.onSale),
    backInStock: Boolean(entry?.backInStock),
  };
};

const matchesView = (book, view) => {
  if (view === 'want-to-read') return book.list === 'want-to-read';
  if (view === 'on-sale') return book.onSale;
  return true;
};

const Header = ({ subtitle, children }) => (
  <div className="page flex flex-col gap-4 pt-7 pb-4 lg:grid lg:grid-cols-[1fr_auto] lg:items-end lg:gap-8 lg:border-b lg:border-divider lg:pt-16 lg:pb-8">
    <div className="flex flex-col gap-2 lg:gap-2.5">
      <span className="eyebrow tracking-[.16em]">Favourites</span>
      <h1 className="m-0 text-[50px] leading-none font-normal tracking-[-0.025em] lg:text-[76px]">
        Your <em className="text-accent">shelf</em>
      </h1>
      {subtitle && <span className="text-sm text-muted italic lg:text-[15px]">{subtitle}</span>}
    </div>
    {children}
  </div>
);

const FavouriteRow = ({ book, inBag, onRemove, onMove, onToggleList }) => {
  const isWantToRead = book.list === 'want-to-read';
  return (
    <div className="grid grid-cols-[76px_1fr] gap-4 border-b border-divider py-[18px] lg:grid-cols-[110px_1fr_auto] lg:items-center lg:gap-6 lg:py-6">
      <Link to={`/book/${book._id}`} aria-label={book.title}><BookCover book={book} /></Link>
      <div className="flex flex-col gap-[3px] lg:gap-1">
        {(book.genre || book.genres?.[0]) && (
          <span className="text-[10px] tracking-[.12em] text-accent-ink uppercase lg:text-[11px]">
            {book.genre || book.genres[0].replace(/-/g, ' ')}
          </span>
        )}
        <Link to={`/book/${book._id}`} className="font-heading text-[21px] leading-[1.1] font-semibold text-ink no-underline lg:text-[26px]">{book.title}</Link>
        <span className="text-[13px] text-muted italic lg:text-sm">{book.author}</span>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <span className="hidden lg:inline">
            Saved {book.savedLabel}{book.backInStock && <span className="text-success"> · back in stock</span>}
          </span>
          <span className="hidden lg:inline">·</span>
          <button
            type="button"
            onClick={onToggleList}
            aria-pressed={isWantToRead}
            className={`cursor-pointer border-0 bg-transparent p-0 text-xs underline-offset-2 hover:underline ${
              isWantToRead ? 'text-accent-ink font-medium' : 'text-muted'
            }`}
          >
            {isWantToRead ? 'Want to read ✓' : '+ Want to read'}
          </button>
        </div>
        <div className="mt-auto flex items-center justify-between pt-2 lg:hidden">
          <div className="flex items-baseline gap-1.5">
            <span className="font-heading text-[21px] tabular-nums">₹{book.price}</span>
            {book.onSale && book.mrp > book.price && (
              <span className="text-xs text-muted line-through tabular-nums">₹{book.mrp}</span>
            )}
          </div>
          <RowActions inBag={inBag} onRemove={onRemove} onMove={onMove} title={book.title} compact />
        </div>
      </div>
      <div className="hidden flex-col items-end gap-2.5 lg:flex">
        <div className="flex items-baseline gap-2">
          {book.onSale && book.mrp > book.price && (
            <span className="text-sm text-muted line-through tabular-nums">₹{book.mrp}</span>
          )}
          <span className="font-heading text-[26px] tabular-nums">₹{book.price}</span>
        </div>
        <RowActions inBag={inBag} onRemove={onRemove} onMove={onMove} title={book.title} />
      </div>
    </div>
  );
};

const RowActions = ({ inBag, onRemove, onMove, title, compact = false }) => (
  <div className="flex gap-1.5">
    <button
      type="button"
      onClick={onRemove}
      aria-label={`Remove ${title} from favourites`}
      className={compact ? 'btn btn-icon btn-secondary size-10 text-accent' : 'btn btn-icon btn-secondary text-accent'}
    >
      <Heart size={16} strokeWidth={1.6} fill="currentColor" />
    </button>
    <button type="button" onClick={onMove} className={compact ? 'btn btn-primary min-h-10 px-3 py-1.5 text-sm' : 'btn btn-primary'}>
      {inBag ? 'In bag' : compact ? 'To bag' : 'Move to bag'}
    </button>
  </div>
);

const FavouritesPage = () => {
  const { isAuthenticated, setUserCart, removeFromUserFavourites } = useAuth();
  const { isInBag } = useBag();
  const [books, setBooks] = useState([]);
  const [status, setStatus] = useState('loading');
  const [view, setView] = useState('all');

  useEffect(() => {
    if (!isAuthenticated) {
      setStatus('signed-out');
      return;
    }
    setStatus('loading');
    getFavouriteBooks()
      .then((res) => {
        setBooks((res.data || []).map(normalizeFavouriteItem));
        setStatus('ready');
      })
      .catch((err) => {
        console.error('Error fetching favourites:', err);
        setStatus('error');
      });
  }, [isAuthenticated]);

  const inBag = (id) => isInBag(id);

  const handleRemove = async (book) => {
    try {
      await removeBookFromFavourite(book._id);
      removeFromUserFavourites(book._id);
      setBooks((list) => list.filter((b) => b._id !== book._id));
      toast.success('Removed from your shelf.');
    } catch (err) {
      console.error(err);
      toast.error("Couldn't update your shelf.");
    }
  };

  const handleToggleList = async (book) => {
    const nextList = book.list === 'want-to-read' ? 'saved' : 'want-to-read';
    try {
      await updateFavouriteList(book._id, nextList);
      setBooks((list) => list.map((b) => (b._id === book._id ? { ...b, list: nextList } : b)));
      toast.success(nextList === 'want-to-read' ? 'Added to Want to read.' : 'Moved back to Saved.');
    } catch (err) {
      console.error(err);
      toast.error("Couldn't update that list.");
    }
  };

  const handleMove = async (book) => {
    try {
      const res = await moveFavouriteToBag(book._id);
      if (Array.isArray(res.data)) setUserCart(res.data);
      removeFromUserFavourites(book._id);
      setBooks((list) => list.filter((b) => b._id !== book._id));
      toast.success(`Moved ${book.title} to your bag.`);
    } catch (err) {
      console.error(err);
      toast.error("Couldn't move that to your bag.");
    }
  };

  const handleAddAll = async () => {
    const toAdd = books.filter((b) => !inBag(b._id));
    if (!toAdd.length) {
      toast('Everything here is already in your bag.');
      return;
    }
    let added = 0;
    let latestCart = null;
    for (const b of toAdd) {
      try {
        const res = await addToCart({ bookId: b._id, qty: 1 });
        if (Array.isArray(res.data)) latestCart = res.data;
        added++;
      } catch (err) {
        console.error(err);
      }
    }
    if (latestCart) setUserCart(latestCart);
    if (added) toast.success(`Added ${added} ${added === 1 ? 'book' : 'books'} to your bag.`);
    if (added < toAdd.length) toast.error(`${toAdd.length - added} couldn't be added.`);
  };

  if (status === 'signed-out') {
    return (
      <div className="pb-16">
        <Header />
        <div className="page flex flex-col items-start gap-4 pt-10">
          <p className="m-0 max-w-[460px] text-muted">Sign in to see the books you've saved.</p>
          <div className="flex gap-3">
            <Link to="/login" className="btn btn-primary">Sign in</Link>
            <Link to="/signup" className="btn btn-ghost">Create a free account</Link>
          </div>
        </div>
      </div>
    );
  }

  const shown = books.filter((b) => matchesView(b, view));
  const backInStock = books.filter((b) => b.backInStock).length;
  const subtitle = status === 'ready'
    ? `${books.length} ${books.length === 1 ? 'book' : 'books'} saved${backInStock ? ` · ${backInStock} back in stock` : ''}`
    : null;

  const viewSwitch = (className) => (
    <div className={`seg ${className}`}>
      {VIEWS.map(({ label, value }) => (
        <label key={value} className="seg-opt min-h-10 flex-1 justify-center whitespace-nowrap lg:min-h-0">
          <input type="radio" name="favourites-view" checked={view === value} onChange={() => setView(value)} />
          {label}
        </label>
      ))}
    </div>
  );

  return (
    <div className="pb-7 lg:pb-20">
      <Header subtitle={subtitle && <>{subtitle}<span className="hidden lg:inline">{backInStock ? ' since your last visit' : ''}</span></>}>
        {books.length > 0 && (
          <div className="flex items-center gap-3">
            {viewSwitch('flex w-full lg:inline-flex lg:w-auto')}
            <button type="button" onClick={handleAddAll} className="btn btn-primary hidden lg:inline-flex">Add all to bag</button>
          </div>
        )}
      </Header>

      <div className="page">
        {status === 'loading' ? (
          <div className="grid gap-x-14 lg:grid-cols-2 lg:pt-10">
            {Array.from({ length: 4 }, (_, i) => <div key={i} className="my-[18px] h-[115px] animate-pulse rounded bg-surface lg:h-[165px]" />)}
          </div>
        ) : status === 'error' ? (
          <p className="m-0 pt-10 text-muted italic">Couldn't load your shelf right now. Please try again in a moment.</p>
        ) : books.length === 0 ? (
          <div className="flex flex-col items-start gap-3 pt-10">
            <p className="m-0 font-heading text-[28px]">Nothing saved yet.</p>
            <p className="m-0 text-muted">Tap the heart on any book to keep it here for later.</p>
            <Link to="/discover" className="btn btn-primary">Browse the shelves</Link>
          </div>
        ) : (
          <>
            {shown.length === 0 && <p className="m-0 pt-10 text-muted italic">Nothing in this list yet.</p>}
            <div className="grid gap-x-14 lg:grid-cols-2 lg:pt-10">
              {shown.map((book) => (
                <FavouriteRow
                  key={book._id}
                  book={book}
                  inBag={inBag(book._id)}
                  onRemove={() => handleRemove(book)}
                  onMove={() => handleMove(book)}
                  onToggleList={() => handleToggleList(book)}
                />
              ))}
            </div>
            <button type="button" onClick={handleAddAll} className="btn btn-secondary btn-block mt-5 min-h-[46px] lg:hidden">
              Add all to bag
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default FavouritesPage;
