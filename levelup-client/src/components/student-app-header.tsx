import { LogOut } from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { BrandLogo } from '@/components/brand-logo';
import { NotificationBell } from '@/components/notification-bell';
import { ThemeToggle } from '@/components/theme-toggle';

type StudentAppHeaderProps = {
  name: string;
  onLogoutClick: () => void;
};

export function StudentAppHeader({ name, onLogoutClick }: StudentAppHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-card/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
        <BrandLogo size="chrome" className="shrink-0" />
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <ThemeToggle />
          <NotificationBell />
          <Avatar name={name} size="sm" />
          <Button variant="outline" size="sm" onClick={onLogoutClick}>
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Log out</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
