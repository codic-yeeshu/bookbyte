import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { clsx } from 'clsx';
import toast from 'react-hot-toast';
import { signUp, getGoogleAuthUrl } from '../api/auth';
import { getGenres } from '../api/genres';
import { useAuth } from '../hooks/useAuth';
import AuthLayout from '../layout/AuthLayout';
import Checkbox from '../components/Checkbox';
import PasswordInput from '../components/PasswordInput';

// Mockups 3b (desktop) and 3e (mobile).

const MEMBER_PERKS = [
  { n: 'i.', t: 'Your shelf', d: 'Save books on any device.' },
  { n: 'ii.', t: 'Order tracking', d: 'Follow every parcel to your door.' },
  { n: 'iii.', t: 'First look', d: 'See new arrivals a day early.' },
];

const MIN_PASSWORD = 8;

// Meter from the 3b mockup: 1–4 bars with a short hint.
const strengthOf = (pw) => {
  if (pw.length < MIN_PASSWORD) return { score: 1, label: 'At least 8 characters' };
  let score = 2;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw) || (/[a-z]/.test(pw) && /[A-Z]/.test(pw))) score++;
  const hint = /\d/.test(pw) ? 'add a symbol' : 'add a number';
  return { score, label: ['', 'Weak', `Fair — ${hint}`, 'Good', 'Strong'][score] };
};

const Field = ({ id, label, children }) => (
  <div>
    <label htmlFor={id} className="mb-1.5 block text-xs text-ink/70">{label}</label>
    {children}
  </div>
);

const Signup = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [genres, setGenres] = useState([]);
  const [availableGenres, setAvailableGenres] = useState([]);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getGenres().then((res) => setAvailableGenres(res.data || [])).catch(() => {});
  }, []);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const strength = strengthOf(form.password);
  const toggleGenre = (slug) => setGenres((g) => (g.includes(slug) ? g.filter((x) => x !== slug) : [...g, slug]));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password.length < MIN_PASSWORD) {
      setError(`Password must be at least ${MIN_PASSWORD} characters.`);
      return;
    }
    if (!agreed) {
      setError('Please agree to the Terms and Privacy policy to continue.');
      return;
    }
    setLoading(true);
    try {
      const res = await signUp({
        name: form.name,
        email: form.email,
        password: form.password,
        favouriteGenres: genres,
      });
      if (res?.token) {
        await login(res.token, { id: res.id, role: res.role, name: form.name, email: form.email });
        toast.success('Welcome to Bookbyte — your shelf is ready.');
        navigate('/');
      } else {
        toast.success('Account created — sign in to open your shelf.');
        navigate('/login');
      }
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't create your account. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const aside = (
    <>
      <div className="flex flex-col gap-2.5">
        <p className="m-0 mb-3.5 font-heading text-[38px] leading-[1.1] italic">“Your shelf and your next book, in one place.”</p>
        <div className="border-t border-divider">
          {MEMBER_PERKS.map(({ n, t, d }) => (
            <div key={n} className="grid grid-cols-[40px_1fr] border-b border-divider py-4">
              <span className="font-heading text-xl text-accent italic">{n}</span>
              <div className="flex flex-col gap-0.5">
                <span className="font-heading text-[22px] font-medium">{t}</span>
                <span className="text-[13px] text-muted">{d}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <span className="text-[13px] text-muted">Free, forever. We never sell your reading history.</span>
    </>
  );

  const submit = (
    <button type="submit" form="signup-form" disabled={loading} className="btn btn-primary btn-block min-h-[50px] text-base lg:text-[17px]">
      {loading ? 'Creating your account…' : 'Create my account'}
    </button>
  );

  return (
    <AuthLayout
      aside={aside}
      topLink={<span className="text-muted">Already a member? <Link to="/login">Sign in</Link></span>}
      footer={
        <div className="sticky bottom-0 flex flex-col gap-2 border-t border-divider bg-bg px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] lg:hidden">
          {submit}
          <span className="text-center text-[13px] text-muted">Already a member? <Link to="/login">Sign in</Link></span>
        </div>
      }
    >
      <form id="signup-form" onSubmit={handleSubmit} className="flex w-full max-w-[480px] flex-col gap-4 lg:gap-[18px]">
        <div className="flex flex-col gap-2">
          <span className="eyebrow tracking-[.16em]">
            <span className="lg:hidden">Free · 30 seconds</span><span className="hidden lg:inline">Create an account</span>
          </span>
          <h1 className="m-0 text-[46px] leading-none font-normal tracking-[-0.025em] lg:text-[60px]">
            Join <em className="text-accent">Bookbyte</em>
          </h1>
        </div>

        <button
          type="button"
          onClick={() => window.location.assign(getGoogleAuthUrl())}
          className="btn btn-secondary btn-block min-h-12 lg:min-h-[46px]"
        >
          Sign up with Google
        </button>
        <div className="flex items-center gap-3.5 text-[13px] text-muted italic">
          <span className="h-px flex-1 bg-divider" />or with email<span className="h-px flex-1 bg-divider" />
        </div>

        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:gap-3.5">
          <Field id="signup-name" label="Full name">
            <input
              id="signup-name"
              className="input min-h-[46px] lg:min-h-9"
              placeholder="Ananya Rao"
              value={form.name}
              onChange={set('name')}
              autoComplete="name"
              maxLength={80}
              required
            />
          </Field>
          <Field id="signup-email" label="Email">
            <input
              id="signup-email"
              type="email"
              className="input min-h-[46px] lg:min-h-9"
              placeholder="you@example.com"
              value={form.email}
              onChange={set('email')}
              autoComplete="email"
              required
            />
          </Field>
        </div>
        <Field id="signup-password" label="Password">
          <PasswordInput
            id="signup-password"
            value={form.password}
            onChange={set('password')}
            autoComplete="new-password"
            minLength={MIN_PASSWORD}
            className="min-h-[46px] lg:min-h-9"
          />
          {form.password && (
            <div className="mt-1.5 flex items-center gap-2.5">
              <div className="flex flex-1 gap-1" aria-hidden>
                {[1, 2, 3, 4].map((i) => (
                  <span key={i} className={clsx('h-0.5 flex-1', i <= strength.score ? (strength.score >= 3 ? 'bg-success' : 'bg-accent') : 'bg-divider')} />
                ))}
              </div>
              <span className={clsx('text-xs', strength.score >= 3 ? 'text-success' : 'text-muted')}>{strength.label}</span>
            </div>
          )}
        </Field>

        {availableGenres.length > 0 && (
          <div className="flex flex-col gap-2.5">
            <span className="text-sm">
              Favourite genres <span className="text-muted italic">— optional<span className="hidden lg:inline">, tunes your shelf</span></span>
            </span>
            <div className="flex flex-wrap gap-2">
              {availableGenres.map((g) => {
                const on = genres.includes(g.slug);
                return (
                  <button
                    key={g.slug}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleGenre(g.slug)}
                    className={clsx(
                      'rounded-full border px-3.5 py-[9px] text-sm lg:py-1.5 lg:text-[13px]',
                      on ? 'border-accent bg-accent/12 text-accent-ink' : 'border-divider text-ink'
                    )}
                  >
                    {g.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <label className="flex cursor-pointer items-start gap-2.5 text-[13px] leading-[1.5] text-muted">
          <Checkbox checked={agreed} onChange={setAgreed} label="Agree to the Terms and Privacy policy" className="mt-px size-5 lg:size-[18px]" />
          <span>I agree to the Terms and Privacy policy.</span>
        </label>

        {error && <p role="alert" className="m-0 text-sm text-danger">{error}</p>}

        <div className="hidden lg:block">{submit}</div>
      </form>
    </AuthLayout>
  );
};

export default Signup;
