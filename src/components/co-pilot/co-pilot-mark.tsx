import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { cn } from '@/lib/utils';

export function CoPilotMark({ className }: { className?: string }) {
  return (
    <OgeemoIcon
      name="co-pilot"
      framed={false}
      className={cn('h-6 w-6 rounded-full', className)}
    />
  );
}