'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { OGEEMO_ICONS, type OgeemoMenuIcon, OgeemoInfoIcon as Info } from '@/components/icons/ogeemo-icons';

interface ProjectManagementHeaderProps {
  projectId?: string;
}

export function ProjectManagementHeader({ projectId }: ProjectManagementHeaderProps) {
    const pathname = usePathname();
    
    const navLinks: Array<{ href: string; label: string; icon: OgeemoMenuIcon }> = [
        { href: "/projects/all", label: "Project List", icon: OGEEMO_ICONS['projects'] },
        { href: "/project-status", label: "Project Board", icon: OGEEMO_ICONS['project-status'] },
        { href: "/idea-board", label: "Idea Board", icon: OGEEMO_ICONS['idea-board'] },
    ];
    
    if (projectId) {
        navLinks.push({ href: `/project-plan?projectId=${projectId}`, label: "Project Planner", icon: OGEEMO_ICONS['workflows'] });
    }
    
    return (
        <div className="flex justify-center items-center gap-2">
            {navLinks.map(link => (
                <Button key={link.href} asChild variant={pathname === link.href ? 'default' : 'outline'}>
                    <Link href={link.href}>
                        <link.icon className="mr-2 h-5 w-5" /> {link.label}
                    </Link>
                </Button>
            ))}
             <Button asChild variant="ghost" size="icon">
                <Link href="/learn/guides/projects">
                    <Info className="h-5 w-5" />
                    <span className="sr-only">Project Management Instructions</span>
                </Link>
            </Button>
        </div>
    );
}
