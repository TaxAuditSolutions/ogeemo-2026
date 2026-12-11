import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
    title: 'About Ogeemo | A Software Product of TAS Agency Inc.',
    description:
        'Ogeemo is a software product operating under TAS Agency Inc., built by operators, accountants, and founders who were tired of fragmented business tools.',
};

export default function AboutLayout({ children }: { children: ReactNode }) {
    return <>{children}</>;
}