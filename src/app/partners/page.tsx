'use client';

import Link from 'next/link';
import React, { useState } from 'react';
import { SiteHeader } from '@/components/landing/header';
import { SiteFooter } from '@/components/landing/footer';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ArrowRight,
  Award,
  BadgeCheck,
  Briefcase,
  Building2,
  Calculator,
  Check,
  CheckCircle2,
  CircleDollarSign,
  Compass,
  GraduationCap,
  Handshake,
  LoaderCircle,
  Mail,
  Megaphone,
  Scale,
  ShieldCheck,
  Sparkles,
  Star,
  ThumbsUp,
  Users,
} from 'lucide-react';
import { submitPartnershipApplication } from './actions';

const MENTOR_SPECIALTIES = [
  {
    icon: Calculator,
    title: 'CPAs, Bookkeepers & Tax Advisors',
    description:
      'Guide small businesses on BKS General Ledger setup, GST/HST/PST remittances, month-end close, and staying CRA audit-ready.',
  },
  {
    icon: Briefcase,
    title: 'Operations & Implementation Consultants',
    description:
      'Help trades, agencies, and service firms migrate off fragmented tools and build clean Lead-to-Ledger workflows in Ogeemo.',
  },
  {
    icon: Compass,
    title: 'Fractional CFOs & Business Coaches',
    description:
      'Advise founders on pricing discipline, job profitability, cash-flow forecasting, hiring decisions, and sustainable growth.',
  },
  {
    icon: Scale,
    title: 'Legal, HR & Fractional Ops Specialists',
    description:
      'Support client agreements, contractor/payroll compliance, and hands-on virtual executive or administrative operations.',
  },
] as const;

const COMMISSION_TIERS = [
  {
    referrals: '7 active accounts',
    monthly: '$70 CAD/mo',
    annual: '$840 CAD/yr',
    note: 'Covers your own $70 CAD/mo Ogeemo subscription',
  },
  {
    referrals: '15 active accounts',
    monthly: '$150 CAD/mo',
    annual: '$1,800 CAD/yr',
    note: 'Recurring income alongside your advisory fees',
  },
  {
    referrals: '30 active accounts',
    monthly: '$300 CAD/mo',
    annual: '$3,600 CAD/yr',
    note: 'Compounding revenue as your client roster grows',
  },
  {
    referrals: '60 active accounts',
    monthly: '$600 CAD/mo',
    annual: '$7,200 CAD/yr',
    note: 'Zero caps, zero renewal drop-offs, paid in CAD',
  },
] as const;

const MARKET_COMPARISON = [
  {
    dimension: 'Cut of Your Consulting / Service Fees',
    typical: '10% – 20% marketplace commission or pay-per-lead charges',
    ogeemo: '$0 — You keep 100% of what you charge clients',
  },
  {
    dimension: 'Directory & Visibility Model',
    typical: 'Pay-to-play boosts or steep enterprise seat quotas',
    ogeemo: 'Merit-based Ogeemo Approved vetting & peer trust',
  },
  {
    dimension: 'Software Referral Payout',
    typical: 'One-time bounty or expiring 12-month split in USD',
    ogeemo: '$10 CAD/month recurring per active client, from client #1',
  },
  {
    dimension: 'Client Relationship & Billing',
    typical: 'Locked inside platform messaging & restricted contracts',
    ogeemo: 'Direct client contract; invoice via Ogeemo + Helcim ($0 fee)',
  },
  {
    dimension: 'Member Reviews & Reputation',
    typical: 'Drive-by unverified ratings or pay-to-hide review disputes',
    ogeemo: 'Verified-engagement 5-star ratings + trait tags, backed by Mediation',
  },
] as const;

const RATING_RULES = [
  {
    title: '5-Star Score + Quick Feedback Tags',
    description:
      'Just like Facebook Marketplace, members leave a quick 1–5 star rating paired with tap-to-select trait tags (Clear Pricing, Responsive, Knows Ogeemo Well, Practical Guidance) so trust is clear at a glance.',
  },
  {
    title: 'Verified Engagements Only',
    description:
      'No drive-by 1-star reviews from strangers who never hired you. Ratings only unlock after a verified member-to-mentor engagement or completed invoice.',
  },
  {
    title: '3-Review Display Threshold',
    description:
      'New mentors display “Ogeemo Approved · New Mentor” until they reach 3 verified reviews—so great early advisors are never penalized by an empty score.',
  },
  {
    title: 'Mediation-First Fairness Buffer',
    description:
      'Any 1- or 2-star rating prompts Ogeemo’s personal Mediation Protocol first and gives the mentor a fair right of reply—protecting regulated CPAs, lawyers, and bookkeepers while keeping standards high.',
  },
] as const;

const PREVIEW_RATING_TAGS = [
  { label: 'Clear Pricing', count: 14 },
  { label: 'Knows Ogeemo Well', count: 13 },
  { label: 'Responsive', count: 13 },
  { label: 'Practical Guidance', count: 12 },
] as const;

const MENTOR_STEPS = [
  {
    step: '01.',
    title: 'Apply with Your Specialty',
    description:
      'Tell us your professional credentials, the industries you serve, and how you help small business owners operate with clarity.',
  },
  {
    step: '02.',
    title: 'Founder & Peer Vetting',
    description:
      'Our team reviews your background, ethical track record, and practical Ogeemo fluency. The badge is earned—never bought.',
  },
  {
    step: '03.',
    title: 'Receive Your Ogeemo Approved Badge',
    description:
      'Your verified shield goes live across your Ogeemo Community & Mentor profile, plus you get badge assets for your own website and LinkedIn.',
  },
  {
    step: '04.',
    title: 'Market, Mentor & Earn Recurring Commission',
    description:
      'Offer paid advisory or implementation packages directly to Ogeemo members while earning $10 CAD/month for every referred business.',
  },
] as const;

export default function PartnersPage() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [selectedFocus, setSelectedFocus] = useState('');

  const isMentorSelected = selectedFocus === 'Ogeemo Approved Mentor';

  const jumpToMentorApplication = () => {
    setSelectedFocus('Ogeemo Approved Mentor');
    setIsSubmitted(false);
    const el = document.getElementById('apply');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const form = event.currentTarget;
    const formData = new FormData(form);

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const result = await submitPartnershipApplication({
        name: String(formData.get('name') || ''),
        company: String(formData.get('company') || ''),
        email: String(formData.get('email') || ''),
        focus: String(formData.get('focus') || ''),
        website: String(formData.get('website') || ''),
        message: String(formData.get('message') || ''),
      });

      if (result.success) {
        setIsSubmitted(true);
        form.reset();
        setSelectedFocus('');
      } else {
        setSubmitError(result.error || 'Something went wrong. Please try again.');
      }
    } catch (error: any) {
      setSubmitError(error?.message || 'Something went wrong. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <SiteHeader />

      <main className="flex-1">
        {/* 1. Hero */}
        <section className="border-b border-slate-200 dark:border-slate-800 bg-slate-950 text-white py-20 md:py-28">
          <div className="container mx-auto max-w-5xl px-4">
            <div className="mx-auto max-w-3xl text-center space-y-6">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">
                Partners &amp; Ogeemo Approved Mentors
              </p>
              <h1 className="font-orbitron text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-white uppercase text-balance">
                Grow with <span className="text-primary">OGEEMO</span>
              </h1>
              <p className="mx-auto max-w-2xl text-lg text-slate-300 leading-relaxed text-pretty">
                We build with strategic partners, implementation collaborators, and Ogeemo Approved Mentors who want to help Canadian small businesses operate more clearly, profitably, and humanly.
              </p>
              <div className="pt-2 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Button asChild size="lg" className="h-12 px-8 text-base font-bold w-full sm:w-auto">
                  <Link href="#become-a-mentor" className="inline-flex items-center gap-2">
                    <GraduationCap className="h-5 w-5" />
                    Become an Ogeemo Approved Mentor
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="lg"
                  className="h-12 px-8 text-base font-semibold bg-transparent border-white/25 text-white hover:bg-white/10 w-full sm:w-auto"
                >
                  <Link href="#apply">Apply to Partner</Link>
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Partner Pillars */}
        <section className="py-16 md:py-20 border-b border-slate-200 dark:border-slate-800">
          <div className="container mx-auto max-w-6xl px-4">
            <div className="grid gap-6 md:grid-cols-3">
              <Card className="border border-slate-200 dark:border-slate-800 bg-card shadow-sm">
                <CardHeader>
                  <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Handshake className="h-5 w-5" />
                  </div>
                  <CardTitle className="text-xl font-headline">Strategic Collaboration</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    We partner with firms and operators that want to share trust, capability, and outcomes instead of pushing a locked-in sales funnel.
                  </p>
                </CardContent>
              </Card>

              <Card className="border border-slate-200 dark:border-slate-800 bg-card shadow-sm">
                <CardHeader>
                  <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <CircleDollarSign className="h-5 w-5" />
                  </div>
                  <CardTitle className="text-xl font-headline">Shared Growth &amp; $10 Recurring</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Our partnerships reward lasting client success—combining direct advisory revenue with our transparent $10 CAD/month recurring referral commission.
                  </p>
                </CardContent>
              </Card>

              <Card className="border border-slate-200 dark:border-slate-800 bg-card shadow-sm">
                <CardHeader>
                  <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Users className="h-5 w-5" />
                  </div>
                  <CardTitle className="text-xl font-headline">Member-First Ecosystem</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    The program is designed to help members, partners, and mentors work together without hidden tiers, sales traps, or unfair gatekeeping.
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* 3. Become an Ogeemo Approved Mentor (Flagship Section) */}
        <section
          id="become-a-mentor"
          className="py-20 md:py-24 bg-slate-50/70 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800 scroll-mt-16"
        >
          <div className="container mx-auto max-w-6xl px-4 space-y-16">
            {/* Top Split: Pitch + Ogeemo Approved Badge Preview */}
            <div className="grid gap-10 lg:grid-cols-12 items-center">
              <div className="lg:col-span-7 space-y-5">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                  Ogeemo Approved Mentor Program
                </p>
                <h2 className="font-headline text-3xl md:text-5xl font-bold tracking-tight text-foreground leading-[1.1] text-balance">
                  Turn your expertise into a trusted advisory practice inside Ogeemo.
                </h2>
                <p className="text-base md:text-lg text-muted-foreground leading-relaxed">
                  Small business owners don&apos;t just need software—they need experienced bookkeepers, CPAs, operational coaches, and fractional leaders they can trust. As an <strong className="text-foreground font-semibold">Ogeemo Approved Mentor</strong>, you earn a verified credential, market your paid services directly to active Ogeemo members, keep <strong className="text-foreground font-semibold">100% of your service fees</strong>, and qualify for our <strong className="text-foreground font-semibold">$10 CAD/month recurring commission</strong> on every business you bring onto the platform.
                </p>

                <div className="pt-2 flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  <Button
                    type="button"
                    size="lg"
                    onClick={jumpToMentorApplication}
                    className="h-12 px-7 text-base font-bold"
                  >
                    Apply to Become a Mentor
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                  <p className="text-sm text-muted-foreground">
                    $0 marketplace cut · Paid in CAD · Vetted, never pay-to-play
                  </p>
                </div>
              </div>

              {/* Ogeemo Approved Badge Showcase Card */}
              <div className="lg:col-span-5">
                <div className="rounded-2xl border border-slate-800 bg-slate-950 text-white p-7 md:p-8 shadow-xl space-y-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 flex items-center justify-center shadow-md shrink-0">
                        <BadgeCheck className="h-8 w-8" />
                      </div>
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-400">
                          Verified Credential
                        </p>
                        <h3 className="text-xl font-bold font-headline text-white">
                          Ogeemo Approved Mentor
                        </h3>
                      </div>
                    </div>
                  </div>

                  <p className="text-sm text-slate-300 leading-relaxed">
                    Displayed automatically on your Ogeemo Community profile, Mentor Marketplace listing, and forum replies—signaling to every business owner that you have been vetted by Ogeemo for real-world competence and ethical standards.
                  </p>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="rounded-xl border border-white/10 bg-white/5 p-3.5 space-y-1">
                      <p className="text-xs text-slate-400">Your Service Fees</p>
                      <p className="text-2xl font-bold font-mono text-emerald-400 tabular-nums">100%</p>
                      <p className="text-[11px] text-slate-300">Kept by you ($0 cut)</p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/5 p-3.5 space-y-1">
                      <p className="text-xs text-slate-400">Referral Commission</p>
                      <p className="text-2xl font-bold font-mono text-amber-400 tabular-nums">$10 CAD</p>
                      <p className="text-[11px] text-slate-300">Per active client / mo</p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/10 flex items-center gap-2.5 text-xs text-slate-300">
                    <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                    <span>Includes embeddable badge assets for your website, proposals &amp; LinkedIn.</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Three Core Mentor Advantages */}
            <div className="grid gap-6 md:grid-cols-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-card p-6 md:p-7 space-y-3">
                <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Award className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold font-headline text-foreground">
                  1. Verified &ldquo;Ogeemo Approved&rdquo; Badge
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Stand out immediately across the Ogeemo Community and Mentor Marketplace. Your verified shield proves you know the platform, understand Canadian small business realities, and uphold Ogeemo&apos;s ethical standards.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-card p-6 md:p-7 space-y-3">
                <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Megaphone className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold font-headline text-foreground">
                  2. Market &amp; Charge Directly for Your Services
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Offer paid onboarding, bookkeeping cleanups, tax reviews, coaching retainers, or implementation sprints to Ogeemo members. Set your own rates, contract directly, and invoice clients via Ogeemo + Helcim with $0 platform fees.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-card p-6 md:p-7 space-y-3">
                <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <CircleDollarSign className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold font-headline text-foreground">
                  3. Qualify for the $10 CAD/mo Commission Structure
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Earn <strong className="text-foreground font-semibold">$10 CAD/month recurring</strong> for every active paying Ogeemo account you refer—over 14% of the $70 CAD subscription, paid for the life of the account with zero minimum quotas or renewal cliffs.
                </p>
              </div>
            </div>

            {/* Dual Income Model + Commission Math */}
            <div className="grid gap-8 lg:grid-cols-12 items-start">
              {/* Left 6 Cols: Who Should Become a Mentor */}
              <div className="lg:col-span-6 space-y-5">
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                    Who Thrives as a Mentor
                  </p>
                  <h3 className="text-2xl md:text-3xl font-bold font-headline tracking-tight text-foreground">
                    Built for practical advisors who serve real small businesses.
                  </h3>
                </div>

                <div className="space-y-3">
                  {MENTOR_SPECIALTIES.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.title}
                        className="flex gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-card p-4"
                      >
                        <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="space-y-1">
                          <h4 className="text-base font-bold text-foreground">{item.title}</h4>
                          <p className="text-sm text-muted-foreground leading-relaxed">
                            {item.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right 6 Cols: $10 Commission Structure Breakdown */}
              <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-card overflow-hidden shadow-sm">
                <div className="p-6 md:p-7 border-b border-slate-200 dark:border-slate-800 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                    The $10 CAD/Month Commission Structure
                  </p>
                  <h3 className="text-2xl font-bold font-headline text-foreground">
                    Simple, recurring math—on top of your consulting revenue.
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Every business you bring onto Ogeemo ($70 CAD/month) generates $10 CAD/month in recurring partner commission for as long as they stay active. No tiered hurdles, no annual reset.
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        <th className="py-3 px-5">Referred Clients</th>
                        <th className="py-3 px-5 text-right">Monthly</th>
                        <th className="py-3 px-5 text-right">Annual</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                      {COMMISSION_TIERS.map((tier) => (
                        <tr key={tier.referrals}>
                          <td className="py-3.5 px-5">
                            <p className="font-semibold text-foreground">{tier.referrals}</p>
                            <p className="text-xs text-muted-foreground">{tier.note}</p>
                          </td>
                          <td className="py-3.5 px-5 text-right font-bold text-foreground tabular-nums whitespace-nowrap">
                            {tier.monthly}
                          </td>
                          <td className="py-3.5 px-5 text-right font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                            {tier.annual}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="p-5 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 text-xs text-muted-foreground leading-relaxed">
                  <strong className="text-foreground">Why this beats typical software affiliate deals:</strong> Most platforms pay a small one-time bounty or force you to resell licenses at marked-up tiers. With Ogeemo, your clients keep the same transparent $70 CAD/month rate, and you build durable recurring CAD income alongside 100% of your service fees.
                </div>
              </div>
            </div>

            {/* Market Comparison Table: Ogeemo Approved vs Legacy Programs */}
            <div className="space-y-5">
              <div className="max-w-3xl space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                  How Ogeemo Compares to Other Advisor Marketplaces
                </p>
                <h3 className="text-2xl md:text-3xl font-bold font-headline tracking-tight text-foreground">
                  No 20% marketplace skim. No pay-to-play directory ranks.
                </h3>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-card overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[640px]">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        <th className="py-4 px-6">Program Feature</th>
                        <th className="py-4 px-6">Typical Lead Marketplaces &amp; Legacy Partner Tiers</th>
                        <th className="py-4 px-6 bg-slate-950 text-amber-400">Ogeemo Approved Mentor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                      {MARKET_COMPARISON.map((row) => (
                        <tr key={row.dimension}>
                          <td className="py-4 px-6 font-semibold text-foreground">{row.dimension}</td>
                          <td className="py-4 px-6 text-muted-foreground">{row.typical}</td>
                          <td className="py-4 px-6 bg-slate-950 text-white font-medium">
                            <span className="inline-flex items-start gap-2">
                              <Check className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                              <span>{row.ogeemo}</span>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Verified Member-to-Mentor Rating System */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-card p-6 md:p-10 shadow-sm space-y-8">
              <div className="grid gap-8 lg:grid-cols-12 items-start">
                {/* Left 7 Cols: How the Rating System Works */}
                <div className="lg:col-span-7 space-y-6">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                      Verified Member-to-Mentor Ratings
                    </p>
                    <h3 className="text-2xl md:text-3xl font-bold font-headline tracking-tight text-foreground text-balance">
                      Marketplace-simple ratings, built with professional fairness.
                    </h3>
                    <p className="text-sm md:text-base text-muted-foreground leading-relaxed">
                      Business owners want real peer proof before hiring a CPA, bookkeeper, or operations advisor—and great mentors deserve a reputation system that rewards honest work without exposing them to unfair drive-by reviews.
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    {RATING_RULES.map((rule) => (
                      <div
                        key={rule.title}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-1.5"
                      >
                        <h4 className="text-sm font-bold text-foreground flex items-center gap-2">
                          <Check className="h-4 w-4 text-primary shrink-0" />
                          <span>{rule.title}</span>
                        </h4>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {rule.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right 5 Cols: Illustrative Mentor Rating Card Preview */}
                <div className="lg:col-span-5">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-6 space-y-5 shadow-md">
                    <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
                      <div className="flex items-center gap-3">
                        <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 flex items-center justify-center shrink-0">
                          <BadgeCheck className="h-6 w-6" />
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                            Example Mentor Rating View
                          </p>
                          <p className="text-sm font-bold text-white">
                            Bookkeeping &amp; BKS Ledger Mentor
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Star Summary */}
                    <div className="flex items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-3xl font-bold font-mono tabular-nums text-white">
                            4.9
                          </span>
                          <div className="flex items-center gap-0.5 text-amber-400" aria-label="4.9 out of 5 stars">
                            {[0, 1, 2, 3, 4].map((idx) => (
                              <Star key={idx} className="h-4 w-4 fill-amber-400 text-amber-400" />
                            ))}
                          </div>
                        </div>
                        <p className="text-xs text-slate-300">
                          Based on <span className="font-semibold text-white tabular-nums">14</span> verified member engagements
                        </p>
                      </div>
                      <ThumbsUp className="h-5 w-5 text-emerald-400 shrink-0" />
                    </div>

                    {/* Top Feedback Tags (Marketplace-style) */}
                    <div className="space-y-2.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Top Member Feedback Tags
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {PREVIEW_RATING_TAGS.map((tag) => (
                          <div
                            key={tag.label}
                            className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs"
                          >
                            <span className="text-slate-200 font-medium truncate pr-2">
                              {tag.label}
                            </span>
                            <span className="font-mono font-bold text-emerald-400 tabular-nums">
                              {tag.count}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Pre-threshold & Fairness Note */}
                    <div className="rounded-lg border border-white/10 bg-white/5 p-3 text-[11px] text-slate-300 leading-relaxed space-y-1">
                      <p>
                        <strong className="text-white">New mentors (&lt;3 reviews):</strong> Displays{' '}
                        <span className="text-amber-300 font-medium">Ogeemo Approved · New Mentor</span> until 3 verified engagements are completed.
                      </p>
                      <p className="text-slate-400">
                        Verified engagements only · Mediation-first review on low scores · Right of reply enabled.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 4-Step Approval Process + Ethical Guardrails */}
            <div className="space-y-8">
              <div className="max-w-3xl space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                  How Approval Works
                </p>
                <h3 className="text-2xl md:text-3xl font-bold font-headline tracking-tight text-foreground">
                  Four straightforward steps to your Ogeemo Approved shield.
                </h3>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800 bg-card rounded-xl overflow-hidden">
                {MENTOR_STEPS.map((item) => (
                  <div
                    key={item.step}
                    className="grid grid-cols-1 md:grid-cols-[80px_280px_1fr] gap-3 md:gap-6 p-6 items-start"
                  >
                    <span className="text-xl font-bold font-mono text-primary tabular-nums">
                      {item.step}
                    </span>
                    <h4 className="text-lg font-bold font-headline text-foreground">{item.title}</h4>
                    <p className="text-sm text-muted-foreground leading-relaxed">{item.description}</p>
                  </div>
                ))}
              </div>

              {/* Guardrails & Independent Contractor Clarity (matches Terms §7) */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-card p-6 md:p-7 grid gap-6 md:grid-cols-2">
                <div className="space-y-2">
                  <h4 className="text-base font-bold text-foreground flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
                    Independent Practice, Real Accountability
                  </h4>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Ogeemo Approved Mentors are independent professionals—not Ogeemo employees. You own your client relationships and agreements, while upholding Ogeemo&apos;s personal mediation protocol and transparent conduct standards so members can hire with total confidence.
                  </p>
                </div>
                <div className="space-y-2">
                  <h4 className="text-base font-bold text-foreground flex items-center gap-2">
                    <Users className="h-4 w-4 text-primary shrink-0" />
                    Respectful Community Marketing
                  </h4>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Mentors showcase their services via their verified Mentor profile, the <em>Partnerships &amp; Referrals</em> channel, and when members ask for guidance—never through cold spam in unrelated threads. Good advice sells itself.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Broader Partnership Pathways */}
        <section className="py-20 bg-background border-b border-slate-200 dark:border-slate-800">
          <div className="container mx-auto max-w-5xl px-4">
            <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr]">
              <div className="space-y-6">
                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                    Why partner with us
                  </p>
                  <h2 className="font-headline text-3xl font-bold tracking-tight md:text-4xl">
                    Built for long-term operating relationships.
                  </h2>
                </div>

                <div className="space-y-4 text-muted-foreground leading-relaxed">
                  <p>
                    Ogeemo is creating a practical ecosystem for businesses that want a better way to manage operations, relationships, and growth. Partnerships—from referral allies to Ogeemo Approved Mentors—are a core part of that model.
                  </p>
                  <p>
                    We welcome partners in advisory, implementation, referrals, service integration, professional development, and community growth. If you serve founders, operators, or professional services businesses, we want to explore a working relationship.
                  </p>
                  <p>
                    Our focus is simple: help businesses become more operationally clear, financially disciplined, and ethically aligned while building sustainable growth ecosystems.
                  </p>
                </div>

                <div className="space-y-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-card p-6 shadow-sm">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <h3 className="font-headline text-xl font-bold">Partnership &amp; Mentor tracks</h3>
                  </div>
                  <ul className="space-y-3 text-sm text-muted-foreground">
                    <li className="flex gap-3">
                      <ArrowRight className="mt-0.5 h-4 w-4 text-primary shrink-0" />
                      <span><strong className="text-foreground">Ogeemo Approved Mentors</strong> who advise members, charge for their own services, and earn $10 CAD/mo per referred account</span>
                    </li>
                    <li className="flex gap-3">
                      <ArrowRight className="mt-0.5 h-4 w-4 text-primary shrink-0" />
                      <span><strong className="text-foreground">Referral partners</strong> who introduce Ogeemo to businesses they serve under the $10 CAD/mo recurring structure</span>
                    </li>
                    <li className="flex gap-3">
                      <ArrowRight className="mt-0.5 h-4 w-4 text-primary shrink-0" />
                      <span><strong className="text-foreground">Implementation partners</strong> who help clients onboard and operationalize the platform</span>
                    </li>
                    <li className="flex gap-3">
                      <ArrowRight className="mt-0.5 h-4 w-4 text-primary shrink-0" />
                      <span><strong className="text-foreground">Strategic technology &amp; ecosystem collaborators</strong> with aligned customer value</span>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-card p-6 md:p-8 shadow-sm h-fit">
                <div className="mb-5 flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                      Program overview
                    </p>
                    <h3 className="font-headline text-2xl font-bold">Partner &amp; Mentor Criteria</h3>
                  </div>
                </div>

                <ul className="space-y-4 text-sm text-muted-foreground">
                  <li className="flex gap-3">
                    <Sparkles className="mt-0.5 h-4 w-4 text-primary shrink-0" />
                    <span>Clear alignment with Ogeemo values, plain-talk pricing, and ethical operating standards</span>
                  </li>
                  <li className="flex gap-3">
                    <Sparkles className="mt-0.5 h-4 w-4 text-primary shrink-0" />
                    <span>Demonstrated expertise or a credible client base in small business, accounting, operations, legal, or advisory services</span>
                  </li>
                  <li className="flex gap-3">
                    <Sparkles className="mt-0.5 h-4 w-4 text-primary shrink-0" />
                    <span>Ability to help clients implement, support, and get real outcomes from their Ogeemo workspace</span>
                  </li>
                  <li className="flex gap-3">
                    <Sparkles className="mt-0.5 h-4 w-4 text-primary shrink-0" />
                    <span>Commitment to Ogeemo&apos;s mediation standards and long-term business relationships over one-off sales pitches</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Application Form */}
        <section id="apply" className="py-20 scroll-mt-16">
          <div className="container mx-auto max-w-4xl px-4">
            <div className="mb-10 text-center space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                Apply now
              </p>
              <h2 className="font-headline text-3xl font-bold tracking-tight md:text-5xl">
                {isMentorSelected ? 'Ogeemo Approved Mentor Application' : 'Partner & Mentor Application'}
              </h2>
              <p className="text-muted-foreground max-w-2xl mx-auto text-sm md:text-base">
                {isMentorSelected
                  ? 'Share your area of specialty, credentials, and how you serve small business owners. Approved mentors receive the Ogeemo Approved badge, direct member visibility, and $10 CAD/mo recurring referral eligibility.'
                  : 'Apply as an Ogeemo Approved Mentor, referral partner, implementation specialist, or strategic collaborator.'}
              </p>
            </div>

            <Card className="border border-slate-200 dark:border-slate-800 bg-card shadow-lg">
              <CardContent className="p-6 md:p-8">
                <form onSubmit={handleSubmit} className="space-y-6">
                  <div className="grid gap-6 md:grid-cols-2">
                    <div className="space-y-2">
                      <label htmlFor="name" className="text-sm font-semibold">Full name</label>
                      <input
                        id="name"
                        name="name"
                        type="text"
                        required
                        className="h-11 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-background px-3 text-sm outline-none ring-offset-background transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        placeholder="Your name"
                      />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="email" className="text-sm font-semibold">Email</label>
                      <input
                        id="email"
                        name="email"
                        type="email"
                        required
                        className="h-11 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-background px-3 text-sm outline-none ring-offset-background transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        placeholder="you@example.com"
                      />
                    </div>
                  </div>

                  <div className="grid gap-6 md:grid-cols-2">
                    <div className="space-y-2">
                      <label htmlFor="company" className="text-sm font-semibold">Organization / Practice Name</label>
                      <input
                        id="company"
                        name="company"
                        type="text"
                        required
                        className="h-11 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-background px-3 text-sm outline-none ring-offset-background transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        placeholder="Business, firm, or practice name"
                      />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="website" className="text-sm font-semibold">Website or LinkedIn</label>
                      <input
                        id="website"
                        name="website"
                        type="text"
                        inputMode="url"
                        className="h-11 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-background px-3 text-sm outline-none ring-offset-background transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        placeholder="https://example.com"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="focus" className="text-sm font-semibold">Program track</label>
                    <select
                      id="focus"
                      name="focus"
                      required
                      value={selectedFocus}
                      onChange={(e) => setSelectedFocus(e.target.value)}
                      className="h-11 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-background px-3 text-sm outline-none ring-offset-background transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <option value="">Select a partnership or mentor track</option>
                      <option value="Ogeemo Approved Mentor">Ogeemo Approved Mentor (Verified Badge + Services + $10/mo Commission)</option>
                      <option value="Referral partner">Referral partner ($10 CAD/mo recurring commission)</option>
                      <option value="Implementation partner">Implementation partner</option>
                      <option value="Advisory or service partner">Advisory or service partner</option>
                      <option value="Strategic technology partner">Strategic technology partner</option>
                      <option value="Community collaborator">Community collaborator</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="message" className="text-sm font-semibold">
                      {isMentorSelected
                        ? 'Tell us about your expertise, credentials, and the services you want to offer'
                        : 'Tell us about your partnership or mentorship idea'}
                    </label>
                    <textarea
                      id="message"
                      name="message"
                      required
                      rows={6}
                      className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-background px-3 py-3 text-sm outline-none ring-offset-background transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      placeholder={
                        isMentorSelected
                          ? 'Share your background (e.g. CPA, bookkeeper, ops consultant, coach), years of experience, the services you offer small businesses, and why you want to become an Ogeemo Approved Mentor.'
                          : 'Share your business, your audience, what you believe the partnership could deliver, and how you’d like to collaborate.'
                      }
                    />
                  </div>

                  {isSubmitted && (
                    <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-800 p-4 text-sm text-emerald-900 dark:text-emerald-200">
                      <div className="flex items-start gap-3">
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
                        <div>
                          <p className="font-semibold">Application received!</p>
                          <p>
                            Your application has been emailed to the Ogeemo partnerships team and
                            logged in our Inquiries inbox. We review applications on a rolling basis
                            and will follow up with next steps.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {submitError && (
                    <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive" role="alert">
                      {submitError}
                    </div>
                  )}

                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 p-4 text-sm text-muted-foreground">
                    <div className="flex items-start gap-3">
                      <Mail className="mt-0.5 h-5 w-5 text-primary shrink-0" />
                      <p>
                        Submitting this form emails your application directly to{' '}
                        <a href="mailto:dan@ogeemo.com" className="font-semibold text-primary underline">dan@ogeemo.com</a>{' '}
                        and logs it in the Ogeemo Inquiries inbox.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <p className="text-sm text-muted-foreground">We review Partner and Mentor applications on a rolling basis.</p>
                    <Button type="submit" size="lg" className="h-12 px-8 text-base font-bold" disabled={isSubmitting}>
                      {isSubmitting ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : null}
                      {isSubmitting
                        ? 'Sending...'
                        : isMentorSelected
                          ? 'Submit Mentor Application'
                          : 'Send application'}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
