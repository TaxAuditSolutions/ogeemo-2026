import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { cn } from '@/lib/utils';

export function CoPilotMark({ className }: { className?: string }) {
  return (
    <OgeemoIcon
      name="co-pilot"
      framed={false}
      className={cn('h-5 w-5', className)}
    />
  );
}