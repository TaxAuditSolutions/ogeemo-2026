
'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Briefcase, ListChecks, Inbox, Route } from "lucide-react";
import Link from "next/link";
import { SectionHeader } from '@/components/layout/section-header';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

export default function ProjectInstructionsPage() {
    return (
        <div className="p-4 sm:p-6 space-y-6">
            <SectionHeader
                parent={{ label: 'Project Manager', href: '/projects/all' }}
                title="How to Use Project Management"
                description="A guide to organizing and tracking your work in Ogeemo."
            />

            <Card className="max-w-4xl mx-auto">
                <CardContent className="p-6">
                    <Accordion type="single" collapsible className="w-full" defaultValue="item-1">
                        <AccordionItem value="item-1">
                            <AccordionTrigger>
                                <div className="flex items-center gap-3">
                                    <Briefcase className="h-5 w-5 text-primary"/>
                                    <span className="font-semibold">Project List (Main View)</span>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent>
                                <div className="prose prose-sm dark:prose-invert max-w-none pl-8">
                                    <p>
                                        This is your high-level dashboard for all projects.
                                    </p>
                                    <ul>
                                        <li><strong>View All Projects:</strong> See a comprehensive list of every project you're working on.</li>
                                        <li><strong>Create New Projects:</strong> Use the "+ New Project" button to start a new initiative.</li>
                                        <li><strong>Quick Edits:</strong> Click on any project in the list to open its details and edit its name, client, or status.</li>
                                    </ul>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                        <AccordionItem value="item-2">
                            <AccordionTrigger>
                                <div className="flex items-center gap-3">
                                    <ListChecks className="h-5 w-5 text-primary"/>
                                    <span className="font-semibold">Project Board</span>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent>
                                <div className="prose prose-sm dark:prose-invert max-w-none pl-8">
                                    <p>
                                        The Project Board gives you a birds-eye view of where every project stands.
                                    </p>
                                    <ul>
                                        <li><strong>Visualize Workflow:</strong> Projects are organized into columns like "In Planning," "Active," "On-Hold," and "Completed."</li>
                                        <li><strong>Drag & Drop:</strong> Easily update a project's status by dragging its card from one column to another.</li>
                                        <li><strong>Assess Workload:</strong> Quickly see how many projects are active versus on-hold to manage your focus.</li>
                                    </ul>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                        <AccordionItem value="item-3">
                            <AccordionTrigger>
                                <div className="flex items-center gap-3">
                                    <Route className="h-5 w-5 text-primary"/>
                                    <span className="font-semibold">Project Planner & Task Board</span>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent>
                                <div className="prose prose-sm dark:prose-invert max-w-none pl-8">
                                    <p>
                                        Each project has its own dedicated workspace. This view combines a reusable <strong>Project Template</strong> on the left with a <strong>Task Board</strong> on the right.
                                    </p>
                                     <ul>
                                        <li><strong>Build Templates:</strong> Use the "Project Template" panel to list out the common, repeatable steps for this type of project. You can save this list as a template to reuse on future projects.</li>
                                        <li><strong>Create Tasks:</strong> Drag steps from your template to the "To Do" column to instantly create actionable tasks for the current project.</li>
                                        <li><strong>Manage Workflow:</strong> Move tasks from "To Do" to "In Progress" and finally to "Done" as you complete your work.</li>
                                    </ul>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                        <AccordionItem value="item-4" className="border-b-0">
                            <AccordionTrigger>
                                <div className="flex items-center gap-3">
                                    <Inbox className="h-5 w-5 text-primary"/>
                                    <span className="font-semibold">Tasks (Inbox)</span>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent>
                               <div className="prose prose-sm dark:prose-invert max-w-none pl-8">
                                   <p>
                                      The <Link href="/to-do">Tasks</Link> screen serves as your universal hub for all tasks—including any unassigned items not linked to a specific project yet. It's the perfect place to quickly capture a single to-do item without breaking your flow, and you can later assign these tasks to the appropriate project when you're ready to organize them.
                                   </p>
                                   <p>
                                      To remove a task, drag its card onto the <strong>Trash</strong> bin above the columns, or choose <strong>Move to Trash</strong> from the card's menu. A message offers <strong>Undo</strong> right away. Click the bin to open the trash, where you can <strong>Restore</strong> an item, delete one for good, or <strong>Empty trash</strong>. A task that is on an invoice or quote, or has recorded time, cannot be trashed; archive it instead.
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
