import React from 'react';
import { cn } from '../lib/utils';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  glass?: boolean;
}

export const Card: React.FC<CardProps> = ({ className, glass = true, children, ...props }) => {
  return (
    <div
      className={cn(
        'rounded-2xl overflow-hidden',
        glass ? 'glass-card' : 'bg-surface-container-lowest shadow-sm',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};
