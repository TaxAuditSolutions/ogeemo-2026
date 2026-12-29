"use client";

import React from 'react';
import Link from 'next/link';
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { type ActionChipData } from '@/types/calendar';
import { cn } from '@/lib/utils';
import { ExternalLink, LoaderCircle, SlidersHorizontal, Wand2 } from 'lucide-react';
import { allMenuItems } from '@/lib/menu-items';
import { openModeFor } from '@/lib/action-links';

interface ActionChipMenuProps {
    chips: ActionChipData[];
    isLoading: boolean;
}

export function ActionChipMenu({ chips, isLoading }: ActionChipMenuProps) {
    const pathname = usePathname();

    if (isLoading) {
        return (
            <div className="flex justify-center items-center h-full">
                <LoaderCircle className="h-6 w-6 animate-spin" />
            </div>
        );
    }

    if (chips.length === 0) {
        return (
            <div className="text-center text-sm text-muted-foreground p-4 group-data-[collapsible=icon]:p-2">
                <Wand2 className="mx-auto hidden h-4 w-4 group-data-[collapsible=icon]:block" aria-hidden="true" />
                <p className="group-data-[collapsible=icon]:hidden">No Action Chips yet.</p>
                <Button variant="link" asChild className="p-1 h-auto group-data-[collapsible=icon]:hidden">
                    <Link href="/action-manager/manage">
                        Open Action Chip Library
                    </Link>
                </Button>
            </div>
        );
    }

    return (
        <div className="space-y-1">
            {chips.map(chip => {
                const hrefValue = typeof chip.href === 'string' ? chip.href : chip.href?.pathname || '#';
                const { mode, target } = openModeFor(chip.href);
                const canonicalItem = allMenuItems.find(item => item.href === hrefValue);
                const Icon = canonicalItem?.icon || chip.icon || Wand2;
                const label = canonicalItem?.label || chip.label;
                const isActive = mode === 'internal' && pathname === target;

                return (
                    <Button
                        key={chip.id}
                        asChild
                        variant={isActive ? "secondary" : "ghost"}
                        className={cn(
                            "w-full justify-start gap-3",
                            "h-9 text-sm py-1 border-b-4 border-transparent",
                            "group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:px-2",
                            isActive ? "border-sidebar-primary" : "border-black",
                            "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                        )}
                    >
                        {mode === 'external' ? (
                            <a href={target} target="_blank" rel="noopener noreferrer" aria-label={label}>
                                <ExternalLink className="h-4 w-4 shrink-0" />
                                <span className="min-w-0 flex-1 truncate group-data-[collapsible=icon]:hidden">{label}</span>
                            </a>
                        ) : (
                            <Link href={chip.href} aria-label={label}>
                                <Icon className="h-5 w-5 shrink-0" />
                                <span className="min-w-0 flex-1 truncate group-data-[collapsible=icon]:hidden">{label}</span>
                            </Link>
                        )}
                    </Button>
                );
            })}

            <div className="pt-2 mt-2 border-t border-sidebar-border/40 group-data-[collapsible=icon]:hidden">
                <Button
                    asChild
                    variant="ghost"
                    className="w-full justify-start gap-2.5 h-8 text-xs font-medium text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                >
                    <Link href="/action-manager/manage">
                        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                        <span>Action Chip Library</span>
                    </Link>
                </Button>
            </div>
        </div>
    );
}
