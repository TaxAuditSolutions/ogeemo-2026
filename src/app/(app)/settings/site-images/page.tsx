'use client';

import { Suspense } from 'react';
import { SiteImagesManager } from '@/components/settings/site-images-manager';
import { SettingsPageHeader } from '@/components/settings/settings-page-header';
import { LoaderCircle } from 'lucide-react';

export default function SiteImagesPage() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      <SettingsPageHeader pageTitle="Site Images" />
      <Suspense fallback={<div className="flex h-64 items-center justify-center"><LoaderCircle className="h-8 w-8 animate-spin text-[#0c6b53] dark:text-emerald-400" /></div>}>
        <SiteImagesManager />
      </Suspense>
    </div>
  );
}
