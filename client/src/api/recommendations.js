import { getAllBooks } from './books';
import { GENRES } from '../mocks/genres';

const genreLabel = (slug) => GENRES.find((g) => g.slug === slug)?.name || slug.replace(/-/g, ' ');

// TODO(#15): replace with api.get(`/book/${book._id}/also-shelved?limit=6`).
export const getAlsoShelved = async (book, limit = 6) => {
  const { data = [] } = await getAllBooks({ limit: 24 });
  const others = data.filter((b) => b._id !== book._id);
  const bookGenres = new Set(book.genres || []);
  const sameGenre = bookGenres.size
    ? others.filter((b) => (b.genres || []).some((g) => bookGenres.has(g)))
    : [];
  const sameIds = new Set(sameGenre.map((b) => b._id));
  const rest = others.filter((b) => !sameIds.has(b._id));
  return { status: 'Success', data: [...sameGenre, ...rest].slice(0, limit) };
};

export const FINDER_LENGTHS = [
  { value: 'weekend', label: 'A weekend', note: 'Under 300 pages', reason: 'a weekend', test: (p) => p < 300 },
  { value: 'weeks', label: 'A few weeks', note: '300–600 pages', reason: 'a few weeks', test: (p) => p >= 300 && p <= 600 },
  { value: 'long', label: 'A long companion', note: '600+ pages', reason: 'a long read', test: (p) => p > 600 },
];

const isEbook = (b) => {
  if (b.format) return b.format.toLowerCase() === 'ebook';
  return (b.editions || []).some((e) => e.format?.toLowerCase() === 'ebook');
};

// TODO(#15): replace with api.post('/recommendations/finder', answers).
export const findBooks = (books, { genres, authors, format, length }) => {
  const span = FINDER_LENGTHS.find((l) => l.value === length);
  return books
    .filter((b) => {
      const bookGenres = b.genres || [];
      const likes =
        (!genres.length && !authors.length) ||
        bookGenres.some((g) => genres.includes(g)) ||
        authors.includes(b.author);
      const fits = format === 'print' ? !isEbook(b) : format === 'ebook' ? isEbook(b) : true;
      return likes && fits && (!span || (b.pages != null && span.test(b.pages)));
    })
    .map((b) => {
      const matchedGenre = (b.genres || []).find((g) => genres.includes(g));
      const reasons = [
        matchedGenre && genreLabel(matchedGenre),
        authors.includes(b.author) && b.author,
        span?.reason,
      ].filter(Boolean);
      return { ...b, reasons, score: reasons.length };
    })
    .sort((a, b) => b.score - a.score);
};
