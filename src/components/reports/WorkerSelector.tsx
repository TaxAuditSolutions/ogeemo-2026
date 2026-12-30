'use client';

import React, { useState } from 'react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { ChevronsUpDown, Check, User, LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Worker } from '@/services/payroll-service';

interface WorkerSelectorProps {
  workers: Worker[];
  selectedWorkerId: string | null;
  onSelect: (workerId: string | null) => void;
  isLoading: boolean;
  className?: string;
}

export function WorkerSelector({
  workers,
  selectedWorkerId,
  onSelect,
  isLoading,
  className,
}: WorkerSelectorProps) {
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);

  const selectedWorker = workers.find(w => w.id === selectedWorkerId);

  return (
    <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          className={cn(
            'h-10 w-64 justify-between rounded-xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 font-normal text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800',
            !selectedWorker && 'text-slate-500 dark:text-slate-400',
            className
          )}
        >
          <span className="flex items-center min-w-0">
            <User className="mr-2 h-4 w-4 shrink-0 text-slate-400" />
            <span className="truncate">
              {selectedWorker
                ? `${selectedWorker.name}${selectedWorker.employeeNumber ? ` (ID: ${selectedWorker.employeeNumber})` : ''}`
                : 'All employees'}
            </span>
          </span>
          {isLoading ? (
            <LoaderCircle className="ml-2 h-4 w-4 shrink-0 animate-spin text-slate-400" />
          ) : (
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0 rounded-xl border-slate-200/90 dark:border-slate-800" align="start">
        <Command>
          <CommandInput placeholder="Search employees..." />
          <CommandList>
            <CommandEmpty>No employee found.</CommandEmpty>
            <CommandGroup>
              {/* Clear option: without it, selecting a worker (or clicking
                  one in the report rows) would be a one-way filter. */}
              <CommandItem
                value="All Employees"
                onSelect={() => {
                  onSelect(null);
                  setIsPopoverOpen(false);
                }}
              >
                <Check
                  className={cn(
                    'mr-2 h-4 w-4 text-[#0c6b53] dark:text-emerald-400',
                    selectedWorkerId === null ? 'opacity-100' : 'opacity-0'
                  )}
                />
                <span>All employees</span>
              </CommandItem>
              {workers.map((worker) => (
                <CommandItem
                  key={worker.id}
                  value={worker.name}
                  onSelect={() => {
                    onSelect(worker.id);
                    setIsPopoverOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      'mr-2 h-4 w-4 text-[#0c6b53] dark:text-emerald-400',
                      selectedWorkerId === worker.id ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  <div className="flex flex-col">
                    <span>{worker.name}</span>
                    {worker.employeeNumber && (
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        ID: {worker.employeeNumber}
                      </span>
                    )}
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
