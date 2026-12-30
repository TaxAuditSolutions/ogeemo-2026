'use client';

import { Suspense } from 'react';
import { LoaderCircle } from 'lucide-react';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { PrecisionIconLibrary } from '@/components/settings/precision-icon-library';
import { SettingsPageHeader } from '@/components/settings/settings-page-header';
import { SiteImagesManager } from '@/components/settings/site-images-manager';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function ImageManagerPage() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      <SettingsPageHeader pageTitle="Image Manager" />
      <header className="flex items-center gap-4 print:hidden">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <OgeemoIcon name="image-manager" className="h-10 w-10" framed={false} />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
            Image Manager
          </h1>
          <p className="mt-1 text-sm sm:text-base text-slate-500 dark:text-slate-400">
            Browse the OGEEMO Precision Icon Library (V5) and manage site-wide images for heroes, logos, and pages.
          </p>
        </div>
      </header>

      <Tabs defaultValue="icons" className="space-y-6">
        <TabsList className="h-11 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 p-1">
          <TabsTrigger value="icons" className="rounded-lg px-4 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:text-[#0c6b53] dark:data-[state=active]:text-emerald-400 data-[state=active]:shadow-xs">
            Precision Icon Library (V5)
          </TabsTrigger>
          <TabsTrigger value="site-images" className="rounded-lg px-4 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:text-[#0c6b53] dark:data-[state=active]:text-emerald-400 data-[state=active]:shadow-xs">
            Site Images
          </TabsTrigger>
        </TabsList>

        <TabsContent value="icons">
          <PrecisionIconLibrary />
        </TabsContent>

        <TabsContent value="site-images">
          <Suspense
            fallback={
              <div className="flex h-64 items-center justify-center">
                <LoaderCircle className="h-8 w-8 animate-spin text-[#0c6b53] dark:text-emerald-400" />
              </div>
            }
          >
            <SiteImagesManager />
          </Suspense>
        </TabsContent>
      </Tabs>
    </div>
  );
}
