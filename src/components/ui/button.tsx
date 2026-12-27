import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils.ts';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-[5px] font-medium cursor-pointer disabled:pointer-events-none disabled:opacity-50 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-accent-hover',
        primary: 'bg-primary text-primary-foreground hover:bg-accent-hover',
        secondary: 'border border-border bg-card text-foreground hover:bg-surface-low',
        outline: 'border border-border bg-transparent text-foreground hover:bg-surface-low',
        ghost: 'bg-transparent text-muted-foreground hover:text-foreground hover:bg-surface-low',
        destructive: 'bg-destructive text-destructive-foreground hover:opacity-90',
        danger: 'bg-destructive text-destructive-foreground hover:opacity-90',
      },
      size: {
        default: 'h-9 px-3.5 py-1.5 text-xs sm:text-sm',
        md: 'h-9 px-3.5 py-1.5 text-xs sm:text-sm',
        sm: 'h-8 px-3 py-1 text-xs',
        icon: 'h-8 w-8 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        ref={ref}
        data-slot="button"
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
