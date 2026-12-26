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
    <div className="p-4 sm:p-6 space-y-6 max-w-6xl mx-auto">
      <SettingsPageHeader pageTitle="Image Manager" />
      <header className="flex items-center gap-3.5 print:hidden">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white p-1.5 shadow-xs">
          <OgeemoIcon name="image-manager" className="h-9 w-9" framed={false} />
        </div>
        <div>
          <h1 className="text-3xl font-bold font-headline text-primary">Image Manager</h1>
          <p className="text-muted-foreground">
            Browse the OGEEMO Precision Icon Library (V5) and manage site-wide images for heroes, logos, and pages.
          </p>
        </div>
      </header>

      <Tabs defaultValue="icons" className="space-y-6">
        <TabsList>
          <TabsTrigger value="icons">Precision Icon Library (V5)</TabsTrigger>
          <TabsTrigger value="site-images">Site Images</TabsTrigger>
        </TabsList>

        <TabsContent value="icons">
          <PrecisionIconLibrary />
        </TabsContent>

        <TabsContent value="site-images">
          <Suspense
            fallback={
              <div className="flex h-64 items-center justify-center">
                <LoaderCircle className="h-8 w-8 animate-spin" />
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
