import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { addToCart } from '../api/cart';
import { useAuth } from './useAuth';

const CART_FORMATS = new Set(['hardcover', 'paperback', 'ebook']);

const cartBookId = (item) => (typeof item === 'string' ? item : item?.book?._id || item?.book);

// Shared "add to bag" behaviour: auth check, API call, cart sync, toasts.
export const useBag = () => {
  const { user, isAuthenticated, setUserCart } = useAuth();
  const navigate = useNavigate();

  const isInBag = (bookId) => (user?.cart || []).some((item) => cartBookId(item) === bookId);

  const addToBag = async (bookId, { format, qty = 1 } = {}) => {
    if (!isAuthenticated) {
      toast.error('Sign in to add books to your bag.');
      return;
    }
    const normalized = typeof format === 'string' ? format.trim().toLowerCase() : undefined;
    const validFormat = normalized && CART_FORMATS.has(normalized) ? normalized : undefined;
    try {
      const res = await addToCart({ bookId, format: validFormat, qty });
      if (Array.isArray(res.data)) setUserCart(res.data);
      toast.success(qty > 1 ? `Added ${qty} copies to your bag.` : 'Added to your bag.');
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || "Couldn't add that to your bag.");
    }
  };

  // Live curated picks carry a real _id; fall back to title lookup for remaining mocks (#21).
  const addCuratedToBag = (curated, shelfBooks = []) => {
    if (curated?._id) {
      addToBag(curated._id);
      return;
    }
    const match = shelfBooks.find((b) => b.title.toLowerCase() === curated.title.toLowerCase());
    if (match) addToBag(match._id);
    else navigate(`/discover?q=${encodeURIComponent(curated.title)}`);
  };

  return { addToBag, addCuratedToBag, isInBag };
};
