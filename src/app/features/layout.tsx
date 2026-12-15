import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
    title: 'Features',
    description:
        'Explore the Ogeemo operating system: Co-Pilot, one-click workflow shortcuts, Calendar & Time Tracking, built-in cash-based bookkeeping, Project & Job Tracker, and Google Drive document management — all connected.',
};

export default function FeaturesLayout({ children }: { children: ReactNode }) {
    return <>{children}</>;
}