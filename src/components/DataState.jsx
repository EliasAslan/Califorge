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
      className="apex-press mb-3 inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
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
              className="surface-subtle apex-press mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-foreground"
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
      className={`surface flex items-center gap-3 rounded-2xl p-5 text-sm text-muted-foreground ${className}`}
    >
      <span
        aria-hidden="true"
        className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-border border-t-foreground"
      />
      <span>{label}</span>
    </div>
  );
}
