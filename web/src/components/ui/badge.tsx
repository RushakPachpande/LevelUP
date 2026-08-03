import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import type { HTMLAttributes } from 'react';

const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground',
        secondary: 'border-transparent bg-secondary text-secondary-foreground',
        outline: 'text-foreground',
        success: 'border-transparent bg-brand-100 text-brand-700',
        warn: 'border-transparent bg-amber-100 text-warn',
        danger: 'border-transparent bg-red-100 text-danger',
      },
      tone: {
        default: 'border-transparent bg-muted text-muted-foreground',
        success: 'border-transparent bg-brand-100 text-brand-700',
        warn: 'border-transparent bg-amber-100 text-warn',
        danger: 'border-transparent bg-red-100 text-danger',
      },
    },
    defaultVariants: {
      variant: 'secondary',
    },
  },
);

export function Badge({
  className,
  variant,
  tone,
  ...props
}: HTMLAttributes<HTMLDivElement> & VariantProps<typeof badgeVariants>) {
  return <div className={cn(badgeVariants({ variant: tone ? undefined : variant, tone, className }))} {...props} />;
}
