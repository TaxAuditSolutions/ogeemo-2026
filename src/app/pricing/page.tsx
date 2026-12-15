'use client';

import { SiteHeader } from "@/components/landing/header";
import { SiteFooter } from "@/components/landing/footer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import Link from 'next/link';
import { 
    Check,
    Zap,
    Scale,
    ShieldCheck,
    Users,
    Handshake,
    GraduationCap,
    Crown,
    HelpCircle
} from 'lucide-react';
import { ImagePlaceholder } from '@/components/ui/image-placeholder';
import { SUBSCRIPTION_FEE } from '@/lib/constants';
import { Separator } from '@/components/ui/separator';
import { FOUNDING_OFFER, STANDARD_TRIAL_DAYS, foundingClaimLabel, foundingCloseLabel } from '@/lib/launch-offer';

export default function PricingPage() {
  return (
    <div className="flex flex-col min-h-screen bg-background">
      <SiteHeader />
      
      <main className="flex-1 text-foreground">
        {/* Pricing Hero */}
        <section className="py-20 md:py-32 bg-slate-950 text-white border-b border-white/10 relative overflow-hidden">
          <div className="container px-4 mx-auto text-center max-w-4xl space-y-8 relative z-10">
            <Badge className="mb-4 bg-primary text-primary-foreground hover:bg-primary px-4 py-1 rounded-full uppercase tracking-widest text-[10px] font-bold">
              Ogeemo Subscription + Free Community
            </Badge>
            <h1 className="text-4xl md:text-6xl font-bold font-headline tracking-tighter leading-tight text-white">
              One subscription. <br />
              <span className="text-primary">One platform. Total clarity.</span>
            </h1>
            
            <div className="prose prose-invert max-w-2xl mx-auto text-slate-300 text-lg leading-relaxed text-center space-y-6">
                <p>
                    Ogeemo is built for business owners, partners, and mentors who want one operating system without hidden fees, feature traps, or artificial tier walls — and every Ogeemo client account gets free membership in the Ogeemo Community.
                </p>
                <p className="text-white font-bold text-2xl italic font-headline">
                    "Clear pricing. Full software access. Community included free."
                </p>
            </div>

            <div className="pt-8 flex flex-col sm:flex-row justify-center gap-4">
                <Button asChild size="lg" className="h-14 px-10 text-xl font-bold shadow-xl">
                    <Link href="/register">Start Your Free Trial</Link>
                </Button>
                <Button asChild variant="outline" size="lg" className="h-14 px-10 text-xl font-bold bg-transparent border-white text-white hover:bg-white/10">
                    <Link href="/about#ethics">Compare Our Ethics</Link>
                </Button>
            </div>
          </div>
          <div className="absolute top-0 left-0 w-full h-full opacity-10 pointer-events-none">
              <ImagePlaceholder id="pitch-strategy" className="object-cover" />
          </div>
        </section>

        {/* Subscription Pricing Card */}
        <section className="py-24 bg-muted/30 border-y">
          <div className="container px-4 mx-auto space-y-12">
            {/* Founding 100 launch offer (review item #2): the single offer
                story, rendered from src/lib/launch-offer.ts. */}
            <div className="max-w-2xl mx-auto rounded-2xl border-2 border-primary bg-primary/10 p-6 text-center space-y-3">
              <p className="flex items-center justify-center gap-2 text-sm font-bold uppercase tracking-widest text-primary">
                <Crown className="h-4 w-4" /> {FOUNDING_OFFER.headline}
              </p>
              <p className="text-2xl font-bold font-headline">{FOUNDING_OFFER.terms}</p>
              <p className="text-sm text-muted-foreground leading-relaxed">
                The first {FOUNDING_OFFER.totalSpots} clients — the Founders — get 6 months free, then pay {FOUNDING_OFFER.lifetimePrice} (50% off ${SUBSCRIPTION_FEE}).
                After the founding spots close, new subscriptions open with a {STANDARD_TRIAL_DAYS}-day free trial at ${SUBSCRIPTION_FEE}/mo for up to 5 users.
              </p>
              <p className="text-xs font-semibold uppercase tracking-widest text-primary/80">
                {[foundingClaimLabel(), foundingCloseLabel() ? `Closes ${foundingCloseLabel()}` : null].filter(Boolean).join(' • ')}
              </p>
              <Button asChild size="lg" className="w-full sm:w-auto px-10 font-bold">
                <Link href="/register">Claim a Founding Spot</Link>
              </Button>
            </div>
            <Card className="max-w-2xl mx-auto border-2 border-primary shadow-2xl overflow-hidden transform hover:scale-[1.02] transition-transform bg-card text-card-foreground">
                <CardHeader className="bg-primary text-primary-foreground text-center py-12">
                    <h2 className="text-3xl font-headline uppercase tracking-tight">Ogeemo Subscription</h2>
                    <p className="mt-2 text-sm font-medium opacity-90">Full access to the complete Ogeemo Suite for your business.</p>
                    <div className="mt-4 flex flex-col items-center">
                        <div className="flex items-baseline gap-1">
                            <span className="text-6xl font-bold font-mono">${SUBSCRIPTION_FEE}.00</span>
                            <span className="text-primary-foreground/80">/month total</span>
                        </div>
                        <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-white">
                            <Check className="h-4 w-4" /> Includes Free Ogeemo Community Membership for All Users on Your Account
                        </div>
                        <div className="mt-4 space-y-1">
                            <p className="font-bold uppercase tracking-[0.2em] text-sm opacity-90">Your subscription price is locked for life • Full suite access</p>
                            <p className="text-xs font-medium opacity-80 italic">Your subscription is ${SUBSCRIPTION_FEE} per month for up to 5 users. Each additional user is $5 per user per month.</p>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-10 space-y-6">
                    <div className="space-y-4">
                        <h3 className="font-bold text-lg uppercase tracking-widest text-primary flex items-center gap-2">
                            <Zap className="h-5 w-5" /> The Full Ogeemo Suite
                        </h3>
                        <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
                            {[
                                "BKS Ledger & Audit Shield — Built-in cash-based bookkeeping and tax-ready ledgers with every entry linked to its source document",
                                "Neural AI Ingestion Terminal — AI document intake that turns receipts and files into structured, audit-ready entries",
                                "Integrated Payroll & Remittances",
                                "GDrive Dual-Mirror Management",
                                "Project & Job Tracker with Kanban Boards",
                                "Live Time Tracking Hub",
                                "Unified Relationship CRM & Leads",
                                "Inventory Manager & POS",
                                "Capital Asset Management (CCA)",
                                "Advanced AI Search & Dispatch",
                                "Hytexercise Wellness Manager — wellness activity logs for you and your team",
                                "Data Portability & Secure Backups",
                                "Professional Invoicing & Reports"
                            ].map((item) => (
                                <li key={item} className="flex gap-3 text-sm">
                                    <Check className="h-5 w-5 text-primary shrink-0" />
                                    <span className="font-medium">{item}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <Separator />
                    <div className="bg-muted/50 p-4 rounded-xl border border-dashed text-xs text-muted-foreground italic">
                        "Every client gets the full software engine — plus free membership in the Ogeemo Community for their account."
                    </div>
                </CardContent>
                <CardFooter className="bg-muted/30 border-t p-8">
                    <Button asChild className="w-full h-14 text-xl font-bold">
                        <Link href="/register">Start Your 30-Day Free Trial</Link>
                    </Button>
                </CardFooter>
            </Card>

            {/* What you pay for vs. what is included free */}
            <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
                <Card className="border border-primary/20 bg-card shadow-lg">
                    <CardHeader className="pb-3">
                        <Badge variant="outline" className="w-fit text-primary border-primary/40 uppercase tracking-widest text-[10px] font-bold">
                            What You Pay For
                        </Badge>
                        <CardTitle className="text-2xl font-bold font-headline pt-2">
                            Ogeemo Subscription — ${SUBSCRIPTION_FEE}/mo
                        </CardTitle>
                        <CardDescription>
                            Your business software subscription for up to 5 user seats (+$5/mo per extra user).
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2 text-sm text-muted-foreground">
                        <div className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>Every Ogeemo module unlocked — bookkeeping, CRM, payroll, projects, time, AI intake, and invoicing</span></div>
                        <div className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>Price locked for the life of your active subscription</span></div>
                        <div className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>30-day free trial after the Founding 100 spots close</span></div>
                    </CardContent>
                </Card>

                <Card className="border-2 border-primary/30 bg-primary/5 shadow-lg">
                    <CardHeader className="pb-3">
                        <Badge className="w-fit bg-primary text-primary-foreground uppercase tracking-widest text-[10px] font-bold">
                            Included Free for Clients
                        </Badge>
                        <CardTitle className="text-2xl font-bold font-headline pt-2">
                            Ogeemo Community Membership — $0
                        </CardTitle>
                        <CardDescription>
                            Community membership is never sold separately. It is free, and requires being an active Ogeemo client.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2 text-sm text-muted-foreground">
                        <div className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>Full Community Forum access for every user on your active Ogeemo account (Member-to-Member &amp; Member-to-Founders)</span></div>
                        <div className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>Direct access to the Mentor Team, Founders, and partner network</span></div>
                        <div className="flex gap-2.5"><Check className="h-4 w-4 text-primary shrink-0 mt-0.5" /><span>Voting power on the product roadmap and respectful peer collaboration</span></div>
                    </CardContent>
                </Card>
            </div>
          </div>
        </section>

        {/* Members / Partners / Mentors */}
        <section className="py-24">
            <div className="container px-4 mx-auto max-w-6xl space-y-12">
                <div className="text-center max-w-3xl mx-auto space-y-4">
                    <Badge className="bg-primary/10 text-primary hover:bg-primary/10 border-primary/20 px-4 py-1 rounded-full uppercase tracking-widest text-[10px] font-bold">
                        The Ogeemo Community — Free for Every Client Account
                    </Badge>
                    <h3 className="text-3xl md:text-5xl font-bold font-headline uppercase tracking-tight">One community. Three distinct roles.</h3>
                    <p className="text-lg text-muted-foreground leading-relaxed">
                        You don&apos;t pay to join the Ogeemo Community — membership comes free with every active client account. Inside, clients, partners, and mentors create mutual value and shape where the platform goes next.
                    </p>
                </div>

                <Tabs defaultValue="members" className="w-full">
                    <TabsList className="grid w-full max-w-3xl mx-auto grid-cols-3 h-14 bg-card shadow-xl border border-primary/10 rounded-full p-1">
                        <TabsTrigger value="members" className="text-base font-bold rounded-full data-[state=active]:bg-primary data-[state=active]:text-primary-foreground transition-all">Clients (Members)</TabsTrigger>
                        <TabsTrigger value="partners" className="text-base font-bold rounded-full data-[state=active]:bg-primary data-[state=active]:text-primary-foreground transition-all">Partners</TabsTrigger>
                        <TabsTrigger value="mentors" className="text-base font-bold rounded-full data-[state=active]:bg-primary data-[state=active]:text-primary-foreground transition-all">Mentors</TabsTrigger>
                    </TabsList>

                    <TabsContent value="members" className="mt-8">
                        <Card className="border-2 border-primary/10 shadow-xl bg-card">
                            <CardContent className="p-8 md:p-10 grid md:grid-cols-[auto_1fr] gap-6 items-start">
                                <div className="h-14 w-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
                                    <Users className="h-7 w-7" />
                                </div>
                                <div className="space-y-4">
                                    <h4 className="text-2xl font-bold font-headline text-primary">Every client account gets free Community membership.</h4>
                                    <p className="text-muted-foreground leading-relaxed text-lg">
                                        Your subscription pays for the complete Ogeemo software stack — without hidden feature gates, upsells, or artificial limits. As an active Ogeemo client, your account also receives free membership in the Ogeemo Community.
                                    </p>
                                    <ul className="space-y-3 text-sm text-muted-foreground">
                                        <li className="flex gap-3"><Check className="h-4 w-4 text-primary shrink-0 mt-1" /><span>Full-suite software access for your business or organization</span></li>
                                        <li className="flex gap-3"><Check className="h-4 w-4 text-primary shrink-0 mt-1" /><span>Free Community membership for your account — roadmap voting and direct community influence</span></li>
                                        <li className="flex gap-3"><Check className="h-4 w-4 text-primary shrink-0 mt-1" /><span>Transparent subscription pricing and portable data if you ever leave</span></li>
                                    </ul>
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="partners" className="mt-8">
                        <Card className="border-2 border-primary/10 shadow-xl bg-card">
                            <CardContent className="p-8 md:p-10 grid md:grid-cols-[auto_1fr] gap-6 items-start">
                                <div className="h-14 w-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
                                    <Handshake className="h-7 w-7" />
                                </div>
                                <div className="space-y-4">
                                    <h4 className="text-2xl font-bold font-headline text-primary">Partners expand the ecosystem.</h4>
                                    <p className="text-muted-foreground leading-relaxed text-lg">
                                        We build with partners, not at their expense. Strategic alliances, service collaborations, and shared growth opportunities are part of the Ogeemo model, not a separate premium layer hidden behind a sales pitch.
                                    </p>
                                    <ul className="space-y-3 text-sm text-muted-foreground">
                                        <li className="flex gap-3"><Check className="h-4 w-4 text-primary shrink-0 mt-1" /><span>Referral, collaboration, and co-selling opportunities</span></li>
                                        <li className="flex gap-3"><Check className="h-4 w-4 text-primary shrink-0 mt-1" /><span>Shared operational leverage through the common platform</span></li>
                                        <li className="flex gap-3"><Check className="h-4 w-4 text-primary shrink-0 mt-1" /><span>Longer-term alignment instead of transactional upsells</span></li>
                                    </ul>
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="mentors" className="mt-8">
                        <Card className="border-2 border-primary/10 shadow-xl bg-card">
                            <CardContent className="p-8 md:p-10 grid md:grid-cols-[auto_1fr] gap-6 items-start">
                                <div className="h-14 w-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
                                    <GraduationCap className="h-7 w-7" />
                                </div>
                                <div className="space-y-4">
                                    <h4 className="text-2xl font-bold font-headline text-primary">Mentors help members succeed.</h4>
                                    <p className="text-muted-foreground leading-relaxed text-lg">
                                        Our mentors are real professionals committed to your growth. They are here to advise, challenge, and accelerate your plans without the fluff, the nonsense, or the sales pressure.
                                    </p>
                                    <ul className="space-y-3 text-sm text-muted-foreground">
                                        <li className="flex gap-3"><Check className="h-4 w-4 text-primary shrink-0 mt-1" /><span>Direct access to experienced operators and advisers</span></li>
                                        <li className="flex gap-3"><Check className="h-4 w-4 text-primary shrink-0 mt-1" /><span>Real accountability and professional standards</span></li>
                                        <li className="flex gap-3"><Check className="h-4 w-4 text-primary shrink-0 mt-1" /><span>Support that reinforces the collective, not a paid gate</span></li>
                                    </ul>
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>
                </Tabs>
            </div>
        </section>

        {/* Anti-Greed Promises */}
        <section className="py-24">
            <div className="container px-4 mx-auto max-w-5xl space-y-16">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
                    <div className="space-y-4">
                        <div className="h-12 w-12 bg-primary/10 rounded-xl flex items-center justify-center text-primary">
                            <Scale className="h-6 w-6" />
                        </div>
                        <h3 className="text-2xl font-bold font-headline uppercase tracking-tight">The Ethical Exit</h3>
                        <p className="text-muted-foreground leading-relaxed text-lg">
                            Paradoxically, the easier it is to leave, the more likely people are to stay. If you ever decide Ogeemo isn't for you, your data goes with you. No hidden fees to export your own records. Your files mirror into your own Google Drive while you're a member — Ogeemo is a bridge to your records, not a vault.
                        </p>
                    </div>
                    <div className="space-y-4">
                        <div className="h-12 w-12 bg-primary/10 rounded-xl flex items-center justify-center text-primary">
                            <ShieldCheck className="h-6 w-6" />
                        </div>
                        <h3 className="text-2xl font-bold font-headline uppercase tracking-tight">Mentor Accountability</h3>
                        <p className="text-muted-foreground leading-relaxed text-lg">
                            We don&apos;t hide behind bots. Our mentors are real professionals committed to your growth. If you ever feel misled, our mediation protocol ensures the lead team resolves it personally.
                        </p>
                    </div>
                </div>

                {/* Straight-talk FAQ on Subscription vs. Community Membership */}
                <div className="rounded-3xl border border-primary/15 bg-muted/30 p-8 md:p-10 space-y-6">
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 bg-primary/10 rounded-xl flex items-center justify-center text-primary shrink-0">
                            <HelpCircle className="h-5 w-5" />
                        </div>
                        <h3 className="text-2xl font-bold font-headline uppercase tracking-tight">Subscription &amp; Community FAQ</h3>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="space-y-2">
                            <h4 className="font-bold text-base text-foreground">Do I pay for Community membership?</h4>
                            <p className="text-sm text-muted-foreground leading-relaxed">
                                No. Community membership is completely free. Your ${SUBSCRIPTION_FEE}/month payment is for your Ogeemo software subscription (up to 5 users, +$5/month for each additional user).
                            </p>
                        </div>
                        <div className="space-y-2">
                            <h4 className="font-bold text-base text-foreground">Who gets Community membership, and what are the rules?</h4>
                            <p className="text-sm text-muted-foreground leading-relaxed">
                                Every user on an active Ogeemo client account receives full access to all Community membership and forum benefits (both Member-to-Member and Member-to-Founders). All postings must remain respectful — repeated offenses result in losing forum access. If your Ogeemo subscription lapses or is cancelled, Community access ends as well.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </section>

        {/* CTA Section */}
        <section className="py-24 bg-primary text-primary-foreground text-center">
          <div className="container px-4 mx-auto space-y-8">
            <h2 className="text-3xl md:text-6xl font-bold font-headline tracking-tighter">Ready to get started with Ogeemo?</h2>
            <p className="text-xl opacity-90 max-w-2xl mx-auto">Subscribe to the Ogeemo Suite — and get your client account&apos;s Community membership included free.</p>
            <Button asChild size="lg" variant="secondary" className="h-16 px-12 text-xl font-bold">
                <Link href="/register">Start Your Free Trial</Link>
            </Button>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
