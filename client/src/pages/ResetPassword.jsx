import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { resetPassword } from '../api/auth';
import { MIN_PASSWORD } from '../constants/auth';
import AuthLayout from '../layout/AuthLayout';
import PasswordInput from '../components/PasswordInput';

const ResetPassword = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < MIN_PASSWORD) {
      setError(`Password must be at least ${MIN_PASSWORD} characters.`);
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await resetPassword({ token, password });
      toast.success('Password updated — please sign in.');
      navigate('/login');
    } catch (err) {
      setError(err.response?.data?.message || 'This reset link is invalid or has expired.');
    } finally {
      setLoading(false);
    }
  };

  const aside = (
    <>
      <span aria-hidden className="font-heading text-[240px] leading-[.8] text-transparent [-webkit-text-stroke:1px_var(--color-accent)]">§</span>
      <p className="m-0 font-heading text-[34px] leading-[1.12] italic">“A fresh page, and right back to your shelf.”</p>
    </>
  );

  return (
    <AuthLayout aside={aside} backTo={{ label: '← Back to sign in', to: '/login' }}>
      {!token ? (
        <div className="flex w-full max-w-[420px] flex-col items-start gap-4">
          <span className="eyebrow tracking-[.16em]">Reset password</span>
          <h1 className="m-0 text-[42px] leading-none font-normal tracking-[-0.025em] lg:text-[56px]">
            This link is <em className="text-accent">incomplete</em>
          </h1>
          <p className="m-0 text-[15px] leading-[1.65] text-muted">
            Request a fresh password reset link and open it directly from your email.
          </p>
          <Link to="/forgot-password" className="btn btn-primary">Request a new link</Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex w-full max-w-[420px] flex-col gap-5">
          <span className="eyebrow tracking-[.16em]">Reset password</span>
          <h1 className="m-0 text-[46px] leading-none font-normal tracking-[-0.025em] lg:text-[60px]">
            Choose a new <em className="text-accent">password</em>
          </h1>
          <div>
            <label htmlFor="new-password" className="mb-1.5 block text-xs text-ink/70">New password</label>
            <PasswordInput
              id="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              minLength={MIN_PASSWORD}
              className="min-h-[46px] lg:min-h-9"
            />
          </div>
          <div>
            <label htmlFor="confirm-password" className="mb-1.5 block text-xs text-ink/70">Confirm password</label>
            <PasswordInput
              id="confirm-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              minLength={MIN_PASSWORD}
              className="min-h-[46px] lg:min-h-9"
            />
          </div>
          {error && <p role="alert" className="m-0 text-sm text-danger">{error}</p>}
          <button type="submit" disabled={loading} className="btn btn-primary btn-block min-h-[50px] text-base lg:text-[17px]">
            {loading ? 'Updating…' : 'Update password'}
          </button>
        </form>
      )}
    </AuthLayout>
  );
};

export default ResetPassword;
