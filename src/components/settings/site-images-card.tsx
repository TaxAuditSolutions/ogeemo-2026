'use client';

import React from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';

export function SiteImagesSettingsCard() {
  return (
    <Card>
      <CardHeader className="bg-primary/5 border-b">
        <div className="flex items-center gap-3">
          <div className="rounded-lg border bg-white p-1 shadow-xs">
            <OgeemoIcon name="image-manager" className="h-6 w-6" framed={false} />
          </div>
          <CardTitle className="text-base">Image Manager</CardTitle>
        </div>
        <CardDescription>
          Upload, manage, and replace the images used across your marketing
          website.
        </CardDescription>
      </CardHeader>
      <CardFooter>
        <Button asChild>
          <Link href="/settings/site-images">
            <OgeemoIcon name="image-manager" className="mr-2 h-4 w-4" /> Open Image Manager
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
