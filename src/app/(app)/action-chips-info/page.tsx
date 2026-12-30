'use client';

import React from 'react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    ArrowRight,
    Trash2,
    Plus,
    Save,
    X,
    GripVertical
} from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { ImagePlaceholder } from '@/components/ui/image-placeholder';

export default function ActionChipsInfoPage() {
  return (
    <div className="p-4 sm:p-6 space-y-8 flex flex-col items-center bg-muted/10 min-h-full">
      <header className="text-center space-y-4 max-w-3xl relative w-full">
        <div className="mx-auto rounded-2xl border bg-white p-2.5 shadow-sm w-fit">
            <OgeemoIcon name="my-menu" className="h-12 w-12" framed={false} />
        </div>
        <h1 className="text-4xl md:text-5xl font-bold font-headline text-primary tracking-tight">Action Chip Guide</h1>
        <p className="text-xl text-muted-foreground leading-relaxed">
            An Ogeemo Action Chip is more than a button—it is the control node for your <strong>Spider Web</strong> of operations.
        </p>
        <div className="absolute top-0 right-0">
            <Button asChild variant="ghost" size="icon">
                <Link href="/action-manager/manage">
                    <X className="h-5 w-5" />
                    <span className="sr-only">Close</span>
                </Link>
            </Button>
        </div>
      </header>

      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Why they matter */}
        <div className="lg:col-span-2 space-y-6">
            <Card className="border-2 border-primary/10">
                <CardHeader className="bg-primary/5 border-b">
                    <CardTitle className="text-2xl">Why Action Chips Matter</CardTitle>
                    <CardDescription>Moving from &ldquo;App-Juggling&rdquo; to one place for everything.</CardDescription>
                </CardHeader>
                <CardContent className="pt-6 space-y-6">
                    <div className="prose prose-sm dark:prose-invert max-w-none">
                        <p className="text-lg leading-relaxed">
                            Traditional software treats features as isolated silos. In Ogeemo, every tool is a node on your digital nervous system. Action Chips allow you to <strong>sculpt</strong> this system to match your exact business mind.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                        <div className="space-y-3 p-4 bg-muted/30 rounded-lg border">
                            <div className="flex items-center gap-2 text-primary font-bold">
                                <OgeemoIcon name="manage-my-menu" className="h-5 w-5" />
                                Eliminate Digital Noise
                            </div>
                            <p className="text-sm text-muted-foreground">Most businesses use only 20% of their software&apos;s features. Action Chips let you focus on the tools you rely on every day, creating a zero-clutter workspace built for execution.</p>
                        </div>
                        <div className="space-y-3 p-4 bg-muted/30 rounded-lg border">
                            <div className="flex items-center gap-2 text-primary font-bold">
                                <OgeemoIcon name="my-menu" className="h-5 w-5" />
                                Reduce Cognitive Load
                            </div>
                            <p className="text-sm text-muted-foreground">Stop hunting through deep menus. Your curated Action Chips follow you in the sidebar <strong>Chips</strong> view, allowing for instant context pivots.</p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>How to Use the Action Chip Library</CardTitle>
                    <CardDescription>A simple side-by-side workspace to choose, create, and arrange your Action Chips.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Accordion type="single" collapsible className="w-full" defaultValue="item-1">
                        <AccordionItem value="item-1">
                            <AccordionTrigger>
                                <div className="flex items-center gap-3">
                                    <Plus className="h-5 w-5 text-primary"/>
                                    <span className="font-semibold">Step 1: Adding Action Chips</span>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent>
                                <div className="prose prose-sm dark:prose-invert max-w-none pl-8">
                                    <p>Open the <strong>Action Chip Library</strong>. You will see two side-by-side panels:</p>
                                    <ul>
                                        <li><strong>My Action Chips (Left):</strong> Your active list, ordered top to bottom to match your left navigation.</li>
                                        <li><strong>Available Action Chips (Right):</strong> Searchable, categorized Ogeemo Chips and your Custom Chips. Chips already in your list display a green checkmark.</li>
                                    </ul>
                                    <p>Drag any chip from <strong>Available Action Chips</strong> into <strong>My Action Chips</strong>, click the chip, or use its three-dot menu to add it.</p>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                        <AccordionItem value="item-2">
                            <AccordionTrigger>
                                <div className="flex items-center gap-3">
                                    <GripVertical className="h-5 w-5 text-primary"/>
                                    <span className="font-semibold">Step 2: Reordering for Flow</span>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent>
                                <div className="prose prose-sm dark:prose-invert max-w-none pl-8">
                                    <p>The order in <strong>My Action Chips</strong> matches your left navigation from top to bottom and your <strong>My Action Chips</strong> board.</p>
                                    <p>Drag rows up or down using their handle to keep your most important tools at the top.</p>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                        <AccordionItem value="item-3">
                            <AccordionTrigger>
                                <div className="flex items-center gap-3">
                                    <Trash2 className="h-5 w-5 text-primary"/>
                                    <span className="font-semibold">Step 3: Removing &amp; Trashing</span>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent>
                                <div className="prose prose-sm dark:prose-invert max-w-none pl-8">
                                    <p>Click the <strong>×</strong> button on any row in <strong>My Action Chips</strong> to remove it from your navigation without deleting it from the library.</p>
                                    <p>To move a custom chip you created to Trash, open the <strong>Custom Chips</strong> tab, click the chip&apos;s three-dot menu, and choose <strong>Move to Trash</strong>. You can restore it anytime from Trash.</p>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                        <AccordionItem value="item-4" className="border-b-0">
                            <AccordionTrigger>
                                <div className="flex items-center gap-3">
                                    <Save className="h-5 w-5 text-primary"/>
                                    <span className="font-semibold">Step 4: Save Changes</span>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent>
                                <div className="prose prose-sm dark:prose-invert max-w-none pl-8">
                                    <p>Changes stay in draft until you click <strong>Save changes</strong> in the bottom bar. Once saved, your updated Action Chips appear immediately in your left navigation and on the <strong>My Action Chips</strong> board.</p>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                    </Accordion>
                </CardContent>
            </Card>
        </div>

        {/* Sidebar Graphics/CTA */}
        <div className="space-y-6">
            <Card className="bg-primary text-primary-foreground shadow-xl overflow-hidden border-none">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        Take Control
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                    <p className="text-sm opacity-90">Ready to organize your Ogeemo workspace? Open the Action Chip Library and arrange your personal chips.</p>
                    <div className="relative aspect-[4/3] rounded-lg overflow-hidden border-2 border-white/20 shadow-inner">
                        <ImagePlaceholder id="action-chips-spider-web" className="object-cover" />
                    </div>
                </CardContent>
                <CardFooter>
                    <Button asChild variant="secondary" className="w-full font-bold">
                        <Link href="/action-manager/manage">
                            Open Action Chip Library <ArrowRight className="ml-2 h-4 w-4" />
                        </Link>
                    </Button>
                </CardFooter>
            </Card>

            <Card className="bg-muted/50">
                <CardHeader className="text-center">
                    <CardTitle className="text-sm font-bold">
                        Master Tip
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                        Use the <strong>All</strong> or <strong>Groups</strong> view in the sidebar whenever you want to explore everything Ogeemo offers, and switch to <strong>Chips</strong> for your high-speed daily list.
                    </p>
                </CardContent>
            </Card>

            <Card className="bg-background border-primary/20 border-2 shadow-sm">
                <CardHeader className="text-center">
                    <CardTitle className="text-sm font-bold">
                        How to Create a Custom Chip
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="text-xs text-muted-foreground space-y-2">
                        <p>1. Open the <strong>Action Chip Library</strong>.</p>
                        <p>2. Click the <strong>+ Create chip</strong> button.</p>
                        <p>3. Select <strong>Internal Page</strong> for an Ogeemo tool, or <strong>Custom URL</strong> for an external site.</p>
                        <p>4. Name your chip, click <strong>Create chip</strong>, arrange it in <strong>My Action Chips</strong>, and click <strong>Save changes</strong>.</p>
                    </div>
                </CardContent>
            </Card>

            <Card className="bg-primary/5 border-dashed border-primary/30">
                <CardHeader className="text-center">
                    <CardTitle className="text-sm font-bold">
                        External Web Chips
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                        Your spider web doesn&apos;t have to stop at Ogeemo&apos;s borders. Use <strong>+ Create chip</strong> and choose <strong>Custom URL</strong>.
                        <br/><br/>
                        By entering a full web address (such as your banking portal, court filing portal, or CRA login), you can open external sites in one click right from your sidebar.
                    </p>
                </CardContent>
            </Card>
        </div>
      </div>
    </div>
  );
}
