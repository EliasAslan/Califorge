import React from 'react';
import { RotateCcw, Home } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    if (typeof console !== 'undefined' && console.error) {
      console.error('Califorge unexpected error:', error, info?.componentStack);
    }
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    this.setState({ hasError: false });
    window.location.assign('/');
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-6 py-12 text-foreground">
        <div className="surface w-full max-w-[380px] rounded-3xl p-6 text-center">
          <p className="cf-label">Califorge</p>
          <h1 className="mt-2 text-xl font-extrabold tracking-tight">Something went wrong</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            An unexpected error interrupted this screen. Your saved workouts and settings are still safe on this device.
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={this.handleReload}
              className="cf-press inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-foreground text-sm font-bold text-background"
            >
              <RotateCcw size={15} /> Reload app
            </button>
            <button
              type="button"
              onClick={this.handleGoHome}
              className="cf-press inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border text-sm font-semibold text-muted-foreground hover:text-foreground"
            >
              <Home size={15} /> Return to Today
            </button>
          </div>
        </div>
      </div>
    );
  }
}
