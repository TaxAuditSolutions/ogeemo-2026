'use client';

import { Card, CardContent } from "@/components/ui/card";
import { Plus, Move, Trash2, Save, WandSparkles } from "lucide-react";
import { SectionHeader } from '@/components/layout/section-header';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

export default function ManageDashboardInstructionsPage() {
    return (
        <div className="p-4 sm:p-6 space-y-6">
            <SectionHeader
                parent={{ label: 'Action Chip Library', href: '/action-manager/manage' }}
                title="How to Use the Action Chip Library"
                description="Choose, create, and arrange the Action Chips in your left navigation and My Action Chips board."
            />

            <Card className="max-w-4xl mx-auto">
                <CardContent className="p-6">
                    <Accordion type="single" collapsible className="w-full" defaultValue="item-1">
                        <AccordionItem value="item-1">
                            <AccordionTrigger>
                                <div className="flex items-center gap-3">
                                    <Plus className="h-5 w-5 text-primary"/>
                                    <span className="font-semibold">Adding Action Chips</span>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent>
                                <div className="prose prose-sm dark:prose-invert max-w-none pl-8">
                                    <p>
                                        Browse or search <strong>Available Action Chips</strong> on the right using the category filters or search bar. Drag any chip into <strong>My Action Chips</strong> on the left, click it, or choose <strong>Add to My Action Chips</strong> from its three-dot menu. Chips already in your list display a green checkmark.
                                    </p>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                        <AccordionItem value="item-2">
                            <AccordionTrigger>
                                <div className="flex items-center gap-3">
                                    <Move className="h-5 w-5 text-primary"/>
                                    <span className="font-semibold">Reordering Action Chips</span>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent>
                                <div className="prose prose-sm dark:prose-invert max-w-none pl-8">
                                    <p>
                                        Drag any row up or down in <strong>My Action Chips</strong> on the left. The top-to-bottom order directly matches the order shown in your left navigation&apos;s <strong>Chips</strong> tab.
                                    </p>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                        <AccordionItem value="item-3">
                            <AccordionTrigger>
                                <div className="flex items-center gap-3">
                                    <Trash2 className="h-5 w-5 text-primary"/>
                                    <span className="font-semibold">Removing &amp; Trashing</span>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent>
                                <div className="prose prose-sm dark:prose-invert max-w-none pl-8">
                                    <p>
                                        <strong>To remove a chip from your navigation:</strong> Click the <strong>×</strong> button on that row in <strong>My Action Chips</strong> (or use its three-dot menu). The chip stays available in the library if you want it back later.
                                        <br/><br/>
                                        <strong>To delete a custom chip:</strong> Switch to the <strong>Custom Chips</strong> tab, open the chip&apos;s three-dot menu, and select <strong>Move to Trash</strong>. You can restore trashed chips from Trash anytime.
                                    </p>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                        <AccordionItem value="item-4">
                            <AccordionTrigger>
                                <div className="flex items-center gap-3">
                                    <Save className="h-5 w-5 text-primary"/>
                                    <span className="font-semibold">Saving or Resetting Your Changes</span>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent>
                                <div className="prose prose-sm dark:prose-invert max-w-none pl-8">
                                    <p>
                                        Edits remain in draft while you arrange your chips. Click <strong>Save changes</strong> in the bottom bar to update your left navigation, or click <strong>Cancel</strong> to discard unsaved edits. You can also click <strong>Reset to default</strong> at the bottom of My Action Chips to restore the starter set.
                                    </p>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                         <AccordionItem value="item-5" className="border-b-0">
                            <AccordionTrigger>
                                <div className="flex items-center gap-3">
                                    <WandSparkles className="h-5 w-5 text-primary"/>
                                    <span className="font-semibold">Creating Custom Chips</span>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent>
                                <div className="prose prose-sm dark:prose-invert max-w-none pl-8">
                                    <p>
                                        Click <strong>+ Create chip</strong> in the top-right corner of Available Action Chips to create a custom Action Chip for any Ogeemo page or external website URL (such as a bank login or filing portal). Custom chips live under the <strong>Custom Chips</strong> tab and can be edited or trashed anytime.
                                    </p>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                    </Accordion>
                </CardContent>
            </Card>
        </div>
    );
}
