import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ChevronLeft, RefreshCw } from 'lucide-react';

export function BackButton({ fallback = '/progress', label = 'Progress' }) {
  const navigate = useNavigate();
  const handleBack = () => {
    if (typeof window !== 'undefined' && (window.history.state?.idx ?? 0) > 0) {
      navigate(-1);
      return;
    }
    navigate(fallback);
  };
  return (
    <button
      type="button"
      onClick={handleBack}
      className="cf-press mb-3 inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
    >
      <ChevronLeft size={18} aria-hidden="true" /> {label}
    </button>
  );
}

export function DataErrorBanner({
  error,
  onRetry,
  title = 'Could not load local training data',
  className = '',
}) {
  return (
    <div
      role="alert"
      className={`surface rounded-2xl p-4 ${className}`}
      style={{ borderColor: 'color-mix(in srgb, var(--grade-caution) 45%, hsl(var(--border)))' }}
    >
      <div className="flex items-start gap-3">
        <AlertCircle
          size={17}
          className="mt-0.5 shrink-0"
          style={{ color: 'var(--grade-caution)' }}
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-foreground">{title}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {error?.message || 'Check browser storage permissions and try again.'}
          </p>
          {typeof onRetry === 'function' && (
            <button
              type="button"
              onClick={onRetry}
              className="surface-subtle cf-press mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-foreground"
            >
              <RefreshCw size={13} aria-hidden="true" /> Try again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function DataLoadingCard({ label = 'Loading training data…', className = '' }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`surface rounded-3xl p-5 ${className}`}
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="h-2 w-2 shrink-0 animate-pulse rounded-full"
          style={{ background: 'var(--brand)' }}
        />
        <span className="text-[13.5px] font-medium text-muted-foreground">{label}</span>
      </div>
      <div className="mt-4 space-y-2.5" aria-hidden="true">
        <div className="cf-shimmer-bar h-3.5 w-3/5 rounded-full" />
        <div className="cf-shimmer-bar h-3 w-4/5 rounded-full" />
        <div className="cf-shimmer-bar h-3 w-2/5 rounded-full" />
      </div>
    </div>
  );
}
