import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { refreshSession, verifyMagicLink } from '../api/auth';
import { useAuth } from '../hooks/useAuth';
import AuthLayout from '../layout/AuthLayout';

const AuthCallback = ({ mode = 'oauth' }) => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, login } = useAuth();
  const [error, setError] = useState('');
  const ranRef = useRef(false);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    const complete = async () => {
      try {
        if (mode === 'magic') {
          const token = searchParams.get('token') || '';
          if (!token) {
            setError('This sign-in link is missing or incomplete.');
            return;
          }
          const res = await verifyMagicLink(token);
          await login(res.token, { id: res.id, role: res.role });
          navigate('/', { replace: true });
          return;
        }

        if (isAuthenticated) {
          navigate('/', { replace: true });
          return;
        }
        const res = await refreshSession();
        if (!res?.token) {
          setError("We couldn't complete sign-in. Please try again.");
          return;
        }
        await login(res.token, { id: res.id, role: res.role });
        navigate('/', { replace: true });
      } catch (err) {
        setError(err.response?.data?.message || 'This sign-in link is invalid or has expired.');
      }
    };

    complete();
  }, [mode, searchParams, isAuthenticated, login, navigate]);

  return (
    <AuthLayout backTo={{ label: '← Back to sign in', to: '/login' }}>
      <div className="flex w-full max-w-[420px] flex-col items-start gap-4">
        <span className="eyebrow tracking-[.16em]">Signing in</span>
        {error ? (
          <>
            <h1 className="m-0 text-[42px] leading-none font-normal tracking-[-0.025em] lg:text-[56px]">
              That link didn't <em className="text-accent">work</em>
            </h1>
            <p role="alert" className="m-0 text-[15px] leading-[1.65] text-muted">{error}</p>
            <Link to="/login" className="btn btn-primary">Back to sign in</Link>
          </>
        ) : (
          <>
            <h1 className="m-0 text-[42px] leading-none font-normal tracking-[-0.025em] lg:text-[56px]">
              Opening your <em className="text-accent">shelf…</em>
            </h1>
            <p className="m-0 text-[15px] text-muted">Just a moment while we verify your session.</p>
          </>
        )}
      </div>
    </AuthLayout>
  );
};

export default AuthCallback;
