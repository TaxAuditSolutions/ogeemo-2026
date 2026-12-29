import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
    title: 'Pricing - One Subscription. One Platform.',
    description:
        'One subscription, one platform: $70 CAD/month for up to 5 seats (each additional seat $5/month) with full suite access and no feature gates — plus Founding 100 pricing at $35 CAD/month for life and free Ogeemo Community membership.',
};

export default function PricingLayout({ children }: { children: ReactNode }) {
    return <>{children}</>;
}