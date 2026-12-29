import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
    title: 'Partners & Mentors',
    description:
        'Partner with Ogeemo or become an Ogeemo Approved Mentor — market your services to Canadian small business owners, keep 100% of your fees, and earn $10 CAD/month recurring referral commissions.',
};

export default function PartnersLayout({ children }: { children: ReactNode }) {
    return <>{children}</>;
}