import React from 'react';
import { cn } from '../lib/utils';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'outline';
  size?: 'sm' | 'md' | 'lg' | 'icon';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', ...props }, ref) => {
    const variants = {
      primary: 'bg-gradient-to-r from-primary-container to-primary text-white shadow-lg shadow-primary/20 hover:shadow-primary/40 active:scale-[0.98]',
      secondary: 'bg-surface-container-highest text-on-surface hover:bg-surface-variant active:scale-[0.98]',
      ghost: 'hover:bg-primary/5 text-on-surface-variant hover:text-primary active:scale-[0.98]',
      outline: 'border border-outline-variant/30 text-on-surface-variant hover:bg-surface-container active:scale-[0.98]',
    };

    const sizes = {
      sm: 'px-4 py-2 text-xs font-bold',
      md: 'px-6 py-3 text-sm font-bold',
      lg: 'px-8 py-4 text-base font-bold',
      icon: 'p-2.5 rounded-full',
    };

    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center rounded-full font-headline transition-all duration-200 disabled:opacity-50 disabled:pointer-events-none',
          variants[variant],
          size !== 'icon' && sizes[size as keyof typeof sizes],
          size === 'icon' && sizes.icon,
          className
        )}
        {...props}
      />
    );
  }
);
