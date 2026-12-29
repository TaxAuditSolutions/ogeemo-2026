'use client';

import React, { useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useDrag, useDrop } from 'react-dnd';
import { type ActionChipData } from '@/types/calendar';
import { cn } from '@/lib/utils';
import { openModeFor } from '@/lib/action-links';
import { allMenuItems } from '@/lib/menu-items';
import { ChevronDown, ChevronUp, ExternalLink, Pencil, Trash2, Zap } from 'lucide-react';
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
  /** When provided, replaces the default navigate-on-click behavior. */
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
    const isExternal = openModeFor(href).mode === 'external';
    const displayLabel =
      hrefValue === '/action-manager'
        ? 'My Action Chips'
        : hrefValue === '/action-manager/manage'
          ? 'Action Chip Library'
          : hrefValue === '/feedback' && (!label || label === 'Feedback' || label === 'Community & Feedback')
            ? canonicalItem?.label || 'Ogeemo Community'
            : label;

    const hasMenu = Boolean(onDelete || onEdit || onMoveUp || onMoveDown);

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

    const handleClick = () => {
      if (onChipClick) {
        onChipClick();
        return;
      }
      // A link that is not a page here or an http(s) address does nothing.
      const { mode, target } = openModeFor(href);
      if (mode === 'external') {
        window.open(target, '_blank', 'noopener,noreferrer');
      } else if (mode === 'internal') {
        router.push(target);
      }
    };

    return (
      <div
        ref={(node) => {
          localRef.current = node;
          if (typeof ref === 'function') ref(node);
          else if (ref) ref.current = node;
        }}
        className={cn('chip-host select-none', isDragging && 'opacity-50')}
      >
        <div
          className={cn(
            'action-chip',
            !hasMenu && 'no-menu',
            (href || onChipClick) ? 'cursor-pointer' : 'cursor-default'
          )}
          onClick={handleClick}
          role={href || onChipClick ? 'button' : undefined}
          tabIndex={href || onChipClick ? 0 : undefined}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && (href || onChipClick)) {
              e.preventDefault();
              handleClick();
            }
          }}
          title={displayLabel}
        >
          <span className={cn('chip-icon', isExternal && 'custom')}>
            {isExternal ? (
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            ) : ChipIcon ? (
              <ChipIcon className="h-[22px] w-[22px] shrink-0" />
            ) : (
              <Zap className="h-4 w-4 text-[#315d53]" aria-hidden="true" />
            )}
          </span>
          <span className="chip-label text-left">{displayLabel}</span>
          {hasMenu && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="chip-menu"
                  onClick={(e) => e.stopPropagation()}
                  aria-label={`More options for ${displayLabel}`}
                />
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
      </div>
    );
  }
);

ActionChip.displayName = 'ActionChip';
