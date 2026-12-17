"use client";

import React from 'react';
import Link from 'next/link';
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { type ActionChipData } from '@/types/calendar';
import { cn } from '@/lib/utils';
import { LoaderCircle, Wand2 } from 'lucide-react';
import { allMenuItems } from '@/lib/menu-items';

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
                <p className="group-data-[collapsible=icon]:hidden">No shortcuts yet.</p>
                <Button variant="link" asChild className="p-1 h-auto group-data-[collapsible=icon]:hidden">
                    <Link href="/action-manager/manage">
                        Add shortcuts
                    </Link>
                </Button>
            </div>
        )
    }

    return (
        <div className="space-y-1">
            {chips.map(chip => {
                const hrefValue = typeof chip.href === 'string' ? chip.href : chip.href?.pathname || '#';
                const canonicalItem = allMenuItems.find(item => item.href === hrefValue);
                const Icon = canonicalItem?.icon || chip.icon || Wand2; // Fallback to canonical, then stored, then default
                const label =
                    hrefValue === '/action-manager'
                        ? 'Action Manager'
                        : canonicalItem?.label || chip.label;
                const isActive = pathname === hrefValue;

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
                        <Link href={chip.href} aria-label={label}>
                            <Icon className="h-4 w-4 shrink-0" />
                            <span className="group-data-[collapsible=icon]:hidden">{label}</span>
                        </Link>
                    </Button>
                );
            })}
        </div>
    );
}
