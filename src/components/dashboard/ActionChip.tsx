
'use client';

import React, { useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useDrag, useDrop } from 'react-dnd';
import { Button } from '@/components/ui/button';
import { type ActionChipData } from '@/types/calendar';
import { cn } from '@/lib/utils';
import { openModeFor } from '@/lib/action-links';
import { allMenuItems } from '@/lib/menu-items';
import { ChevronDown, ChevronUp, MoreVertical, Pencil, Trash2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export const DraggableItemTypes = {
  ACTION_CHIP: 'actionChip',
};

interface ActionChipProps {
  chip: ActionChipData;
  index: number;
  onDelete?: () => void;
  onEdit?: () => void;
  onMove?: (dragIndex: number, hoverIndex: number) => void;
  /** Step-editor menu actions: click-based reordering (also the
      keyboard/touch alternative to drag-and-drop). */
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  /** When provided, replaces the default navigate-on-click behavior
      (e.g. Workflows builder palette: click adds instead of navigating). */
  onChipClick?: () => void;
}

export const ActionChip = React.forwardRef<HTMLDivElement, ActionChipProps>(
  ({ chip, index, onDelete, onEdit, onMove, onMoveUp, onMoveDown, onChipClick }, ref) => {
    const router = useRouter();
    const localRef = useRef<HTMLDivElement>(null);
    const { href, label } = chip;
    const hrefValue = typeof href === 'string' ? href : href?.pathname || '';
    const canonicalItem = allMenuItems.find((item) => item.href === hrefValue);
    const ChipIcon = canonicalItem?.icon || chip.icon;
    const displayLabel =
      hrefValue === '/action-manager'
        ? 'Action Manager'
        : hrefValue === '/feedback' && (!label || label === 'Feedback' || label === 'Community & Feedback')
          ? canonicalItem?.label || 'Ogeemo Community'
          : label;

    const [{ isDragging }, drag] = useDrag({
      type: DraggableItemTypes.ACTION_CHIP,
      item: { ...chip, index },
      collect: (monitor) => ({
        isDragging: !!monitor.isDragging(),
      }),
    });

    const [, drop] = useDrop({
      accept: DraggableItemTypes.ACTION_CHIP,
      hover(item: ActionChipData & { index: number }, monitor) {
        if (!localRef.current || !onMove) {
          return;
        }
        const dragIndex = item.index;
        const hoverIndex = index;

        if (dragIndex === hoverIndex) {
          return;
        }

        const hoverBoundingRect = localRef.current.getBoundingClientRect();
        const clientOffset = monitor.getClientOffset();
        if (!clientOffset) return;

        const hoverClientY = clientOffset.y - hoverBoundingRect.top;
        if (dragIndex < hoverIndex && hoverClientY < hoverBoundingRect.height / 2) {
          return;
        }
        if (dragIndex > hoverIndex && hoverClientY > hoverBoundingRect.height / 2) {
          return;
        }
        
        onMove(dragIndex, hoverIndex);
        item.index = hoverIndex;
      },
    });
    
    drag(drop(localRef));
    
    const handleClick = (e: React.MouseEvent) => {
      if (onChipClick) {
        onChipClick();
        return;
      }
      // A link that is not a page here or an http(s) address (a stored "//other-site", "javascript:") does nothing.
      const { mode, target } = openModeFor(href);
      if (mode === 'external') {
        window.open(target, '_blank', 'noopener,noreferrer');
      } else if (mode === 'internal') {
        router.push(target);
      }
    };
    
    return (
      <div
        ref={localRef}
        className={cn(
          'relative group w-full min-w-36 max-w-40',
          isDragging && 'opacity-50'
        )}
      >
        <Button
          onClick={handleClick}
          className={cn(
            "w-full h-8 px-2.5 gap-2 text-xs justify-start border-b-4 border-black/30 shadow-lg text-black",
            "bg-gradient-to-r from-glass-start to-glass-end",
            "hover:from-glass-start/90 hover:to-glass-end/90",
            "active:mt-1 active:border-b-2",
            !href && "cursor-default active:mt-0 active:border-b-4",
            (onDelete || onEdit || onMoveUp || onMoveDown) && "pr-8" // Add padding if menu is present
          )}
        >
          {ChipIcon && <ChipIcon className="h-4 w-4 shrink-0" />}
          <span className="truncate">{displayLabel}</span>
        </Button>
        {(onDelete || onEdit || onMoveUp || onMoveDown) && (
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="absolute top-1/2 right-1 -translate-y-1/2 h-5 w-5 transition-opacity"
                    >
                        <MoreVertical className="h-4 w-4" />
                        <span className="sr-only">More options for {label}</span>
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                    {onEdit && (
                        <DropdownMenuItem onSelect={onEdit}>
                            <Pencil className="mr-2 h-4 w-4" /> Edit
                        </DropdownMenuItem>
                    )}
                    {onMoveUp && (
                        <DropdownMenuItem onSelect={onMoveUp}>
                            <ChevronUp className="mr-2 h-4 w-4" /> Move up
                        </DropdownMenuItem>
                    )}
                    {onMoveDown && (
                        <DropdownMenuItem onSelect={onMoveDown}>
                            <ChevronDown className="mr-2 h-4 w-4" /> Move down
                        </DropdownMenuItem>
                    )}
                    {onDelete && (
                         <DropdownMenuItem onSelect={onDelete} className="text-destructive">
                            <Trash2 className="mr-2 h-4 w-4" /> Delete
                        </DropdownMenuItem>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>
        )}
      </div>
    );
  }
);

ActionChip.displayName = 'ActionChip';
