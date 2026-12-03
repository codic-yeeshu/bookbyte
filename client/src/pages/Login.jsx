import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { signIn, requestMagicLink, getGoogleAuthUrl } from '../api/auth';
import { useAuth } from '../hooks/useAuth';
import AuthLayout from '../layout/AuthLayout';
import BookCover from '../components/BookCover';
import Checkbox from '../components/Checkbox';
import PasswordInput from '../components/PasswordInput';

// Mockups 3a (desktop) and 3d (mobile).

const STACK_ROTATIONS = ['-rotate-9', '-rotate-3', 'rotate-3', 'rotate-9'];
const ASIDE_COVERS = [
  { title: 'Dracula', author: 'Bram Stoker', tone: 5 },
  { title: 'Jane Eyre', author: 'Charlotte Brontë', tone: 2 },
  { title: 'Dorian Gray', author: 'Oscar Wilde', tone: 4 },
  { title: 'Frankenstein', author: 'Mary Shelley', tone: 6 },
];

const OAUTH_ERRORS = {
  google_not_configured: 'Google sign-in is not configured yet. Please use email and password.',
  google_email_unverified: 'Your Google email address must be verified to sign in.',
  google_auth_failed: "Google sign-in didn't complete. Please try again.",
};

const Divider = ({ children }) => (
  <div className="flex items-center gap-3.5 text-[13px] text-muted italic">
    <span className="h-px flex-1 bg-divider" />{children}<span className="h-px flex-1 bg-divider" />
  </div>
);

const Login = () => {
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [mode, setMode] = useState('password'); // 'password' | 'magic' | 'magic-sent'
  const [error, setError] = useState(() => OAUTH_ERRORS[searchParams.get('error')] || '');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { id, role, token } = await signIn({ email, password, remember });
      await login(token, { id, role, email });
      navigate(location.state?.from ?? '/');
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't sign you in. Please check your details.");
    } finally {
      setLoading(false);
    }
  };

  const handleMagicSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await requestMagicLink(email);
      setMode('magic-sent');
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't send a sign-in link right now.");
    } finally {
      setLoading(false);
    }
  };

  const aside = (
    <>
      <div className="flex justify-center pl-11">
        {ASIDE_COVERS.map((cover, i) => (
          <div key={cover.title} className={`-ml-11 w-[140px] ${STACK_ROTATIONS[i]}`}>
            <BookCover book={cover} tone={cover.tone} shadow="lg" />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-3">
        <p className="m-0 font-heading text-[34px] leading-[1.12] italic">“Your shelf kept your place.”</p>
        <span className="text-[13px] text-muted">Free shipping over ₹499 · 14-day returns</span>
      </div>
    </>
  );

  return (
    <AuthLayout
      aside={aside}
      topLink={<span className="text-muted">New here? <Link to="/signup">Create an account</Link></span>}
      footer={
        <div className="border-t border-divider px-5 py-4 text-center text-sm text-muted lg:hidden">
          New to Bookbyte? <Link to="/signup">Create an account</Link>
        </div>
      }
    >
      {mode === 'magic-sent' ? (
        <div className="flex w-full max-w-[420px] flex-col items-start gap-5">
          <span className="grid size-16 place-items-center rounded-full border border-accent text-accent">
            <Mail size={24} strokeWidth={1.6} />
          </span>
          <h1 className="m-0 text-[46px] leading-none font-normal tracking-[-0.025em] lg:text-[60px]">
            Check your <em className="text-accent">inbox</em>
          </h1>
          <p className="m-0 text-[15px] leading-[1.65] text-muted">
            If an account exists for <span className="text-ink">{email}</span>, we've emailed a one-time sign-in link. It expires in 15 minutes.
          </p>
          <div className="flex gap-3">
            <button type="button" onClick={() => setMode('password')} className="btn btn-primary">
              Sign in with password
            </button>
            <button type="button" onClick={() => setMode('magic')} className="btn btn-ghost">
              Use a different email
            </button>
          </div>
        </div>
      ) : mode === 'magic' ? (
        <form onSubmit={handleMagicSubmit} className="flex w-full max-w-[420px] flex-col gap-5">
          <div className="flex flex-col gap-2">
            <span className="eyebrow tracking-[.16em]">Passwordless sign-in</span>
            <h1 className="m-0 text-[46px] leading-none font-normal tracking-[-0.025em] lg:text-[60px]">
              Email me a <em className="text-accent">link</em>
            </h1>
          </div>
          <p className="m-0 text-[15px] leading-[1.65] text-muted">
            Enter the email on your account and we'll send a one-click sign-in link.
          </p>
          <div>
            <label htmlFor="magic-email" className="mb-1.5 block text-xs text-ink/70">Email</label>
            <input
              id="magic-email"
              type="email"
              className="input min-h-[46px] lg:min-h-9"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>
          {error && <p role="alert" className="m-0 text-sm text-danger">{error}</p>}
          <button type="submit" disabled={loading} className="btn btn-primary btn-block min-h-[50px] text-base lg:text-[17px]">
            {loading ? 'Sending link…' : 'Send sign-in link'}
          </button>
          <button
            type="button"
            onClick={() => { setError(''); setMode('password'); }}
            className="self-start text-sm text-muted hover:text-accent"
          >
            ← Back to password sign-in
          </button>
        </form>
      ) : (
        <form onSubmit={handlePasswordSubmit} className="flex w-full max-w-[420px] flex-col gap-4 lg:gap-5">
          <div className="flex flex-col gap-2">
            <span className="eyebrow tracking-[.16em]">Welcome back</span>
            <h1 className="m-0 text-[46px] leading-none font-normal tracking-[-0.025em] lg:text-[60px]">
              Sign in to your <em className="text-accent">shelf</em>
            </h1>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => window.location.assign(getGoogleAuthUrl())}
              className="btn btn-secondary btn-block min-h-12 lg:min-h-[46px]"
            >
              Continue with Google
            </button>
            <button
              type="button"
              onClick={() => { setError(''); setMode('magic'); }}
              className="btn btn-ghost btn-block min-h-[46px] border border-divider"
            >
              <Mail size={16} strokeWidth={1.6} />Email me a sign-in link
            </button>
          </div>
          <Divider><span className="lg:hidden">or</span><span className="hidden lg:inline">or with a password</span></Divider>

          <div>
            <label htmlFor="login-email" className="mb-1.5 block text-xs text-ink/70">Email</label>
            <input
              id="login-email"
              type="email"
              className="input min-h-[46px] lg:min-h-9"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>
          <div>
            <div className="mb-1.5 flex items-baseline justify-between">
              <label htmlFor="login-password" className="text-xs text-ink/70">Password</label>
              <Link to="/forgot-password" className="text-[13px]">Forgot it?</Link>
            </div>
            <PasswordInput
              id="login-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="min-h-[46px] lg:min-h-9"
            />
          </div>
          <label className="flex min-h-8 cursor-pointer items-center gap-2.5 text-sm">
            <Checkbox checked={remember} onChange={setRemember} label="Keep me signed in" className="size-5 lg:size-[18px]" />
            <span>Keep me signed in<span className="hidden lg:inline"> on this device</span></span>
          </label>

          {error && <p role="alert" className="m-0 text-sm text-danger">{error}</p>}

          <button type="submit" disabled={loading} className="btn btn-primary btn-block min-h-[50px] text-base lg:text-[17px]">
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      )}
    </AuthLayout>
  );
};

export default Login;
