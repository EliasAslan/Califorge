import React from 'react';
import { Link } from 'react-router-dom';
import { Settings } from 'lucide-react';
import { triggerFeedback } from '@/lib/workoutFeedback';

export default function SettingsButton({ className = '' }) {
  return (
    <Link
      to="/profile"
      onClick={() => triggerFeedback('selection')}
      aria-label="Settings"
      title="Settings"
      className={`cf-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-transparent text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground ${className}`}
    >
      <Settings size={20} strokeWidth={1.85} aria-hidden="true" />
    </Link>
  );
}
