import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { CalendarIcon, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

type Props = {
  value?: Date | null;
  onChange: (value: Date | undefined) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
};

function pad(n: number) {
  return String(n).padStart(2, '0');
}

export function DateTimePicker({
  value,
  onChange,
  placeholder = 'Pick date and time',
  className,
  disabled,
}: Props) {
  const [open, setOpen] = useState(false);
  const hours = value ? value.getHours() : 9;
  const minutes = value ? value.getMinutes() : 0;

  const hourOptions = useMemo(() => Array.from({ length: 24 }, (_, i) => i), []);
  const minuteOptions = useMemo(() => [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55], []);

  function setDatePart(day?: Date) {
    if (!day) {
      onChange(undefined);
      return;
    }
    const next = new Date(day);
    next.setHours(hours, minutes, 0, 0);
    onChange(next);
  }

  function setTimePart(nextHours: number, nextMinutes: number) {
    const base = value ? new Date(value) : new Date();
    if (!value) {
      base.setSeconds(0, 0);
    }
    base.setHours(nextHours, nextMinutes, 0, 0);
    onChange(base);
  }

  return (
    <div className={cn('flex gap-2', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            className={cn('w-full justify-start text-left font-normal', !value && 'text-muted-foreground')}
          >
            <CalendarIcon className="h-4 w-4" />
            {value ? format(value, 'PPP p') : <span>{placeholder}</span>}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar mode="single" selected={value ?? undefined} onSelect={setDatePart} />
          <div className="flex items-end gap-3 border-t border-border p-3">
            <div className="flex flex-col gap-1">
              <Label className="text-xs">Hour</Label>
              <Select value={String(hours)} onValueChange={(v) => setTimePart(Number(v), minutes)}>
                <SelectTrigger size="sm" className="w-[4.5rem]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {hourOptions.map((h) => (
                      <SelectItem key={h} value={String(h)}>
                        {pad(h)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <Label className="text-xs">Minute</Label>
              <Select
                value={String(minutes - (minutes % 5))}
                onValueChange={(v) => setTimePart(hours, Number(v))}
              >
                <SelectTrigger size="sm" className="w-[4.5rem]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {minuteOptions.map((m) => (
                      <SelectItem key={m} value={String(m)}>
                        {pad(m)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <Button type="button" size="sm" onClick={() => setOpen(false)}>
              Done
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      {value ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled}
          title="Clear"
          onClick={() => onChange(undefined)}
        >
          <X className="h-4 w-4" />
        </Button>
      ) : null}
    </div>
  );
}
