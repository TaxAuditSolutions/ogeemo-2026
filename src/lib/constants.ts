
import { Users, Briefcase, Newspaper, MessageSquare, FileText, ShieldCheck } from "lucide-react";
import { OgeemoInfoIcon as Info } from '@/components/icons/ogeemo-icons';

/**
 * @fileOverview Global constants for the Ogeemo ecosystem.
 * Hard-coded to prevent feature creep and maintain the KISS philosophy.
 */

export const SUBSCRIPTION_FEE = 35.00;
/** @deprecated Use SUBSCRIPTION_FEE — kept as an alias for backwards compatibility. */
export const MEMBERSHIP_FEE = SUBSCRIPTION_FEE;

export const navLinks = [
    { href: "/for-small-businesses", label: "For Small Businesses", icon: Users },
    { href: "/for-consultants", label: "For Consultants", icon: Briefcase },
    { href: "/about", label: "About Us", icon: Info },
    { href: "/contact", label: "Contact", icon: MessageSquare },
    { href: "/privacy", label: "Privacy Policy", icon: FileText },
    { href: "/terms", label: "Terms of Service", icon: ShieldCheck },
];
