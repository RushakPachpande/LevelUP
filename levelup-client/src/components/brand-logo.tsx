import { cn } from '@/lib/utils';

const sizeClass = {
  hero: 'h-12 sm:h-14',
  chrome: 'h-9',
} as const;

type BrandLogoProps = {
  size?: keyof typeof sizeClass;
  className?: string;
};

export function BrandLogo({ size = 'chrome', className }: BrandLogoProps) {
  return (
    <img
      src="/brand/zapienz-levelup.png"
      alt="Zapienz LevelUP"
      className={cn('w-auto object-contain object-left', sizeClass[size], className)}
    />
  );
}
