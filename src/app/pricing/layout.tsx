import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
    title: 'Pricing - One Subscription. One Platform.',
    description:
        'One subscription, one platform: $35/month for up to 5 seats (each additional seat $5/month) with full suite access and no feature gates — plus free Ogeemo Community membership included for every client account.',
};

export default function PricingLayout({ children }: { children: ReactNode }) {
    return <>{children}</>;
}