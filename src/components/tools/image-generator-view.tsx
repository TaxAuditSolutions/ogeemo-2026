'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { LoaderCircle, Sparkles, Download, ChevronLeft, Image as ImageIcon } from 'lucide-react';
import { OgeemoIcon, OgeemoInfoIcon as Info } from '@/components/icons/ogeemo-icons';
import { Label } from '@/components/ui/label';
import Link from 'next/link';
import { generateImage } from '@/ai/flows/image-generation-flow';
import { useAuth } from '@/context/auth-context';

export function ImageGeneratorView() {
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedImageUrl, setGeneratedImageUrl] = useState<string | null>(null);
  const { toast } = useToast();
  const { user } = useAuth();

  const handleGenerate = async () => {
    if (!prompt.trim() || isGenerating || !user) return;

    setIsGenerating(true);
    setGeneratedImageUrl(null);

    try {
      // The server action checks the signed-in session itself.
      const result = await generateImage({
          prompt: prompt.trim(),
      });
      
      if (!result) {
          toast({ variant: 'destructive', title: 'Generation Failed', description: "The AI service failed to return a response. Please check your Gemini API key." });
          setIsGenerating(false);
          return;
      }

      if (result.error) {
          toast({ variant: 'destructive', title: 'Generation Failed', description: result.error });
          setIsGenerating(false);
          return;
      }
      
      setGeneratedImageUrl(result.imageUrl || null);
      toast({ title: 'Image Generated Successfully!' });
    } catch (error: any) {
      console.error("Generation error:", error);
      toast({
        variant: 'destructive',
        title: 'Generation Failed',
        description: error.message || 'An unexpected error occurred.',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownload = () => {
    if (!generatedImageUrl) return;
    const link = document.createElement('a');
    link.href = generatedImageUrl;
    link.download = `ogeemo-ai-image-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      <div>
        <Link
          href="/action-manager"
          className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
        >
          <ChevronLeft className="h-4 w-4" />
          Back to Activity Manager
        </Link>
      </div>

      <header className="flex items-center gap-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <OgeemoIcon name="image-generator" className="h-10 w-10" framed={false} />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
            AI Image Generator
          </h1>
          <p className="mt-1 text-sm sm:text-base text-slate-500 dark:text-slate-400">
            Create custom visuals for presentations, documents, and campaigns from a text description.
          </p>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <CardHeader className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
            <CardTitle className="text-base font-semibold text-[#23433a] dark:text-emerald-200">
              Describe Your Vision
            </CardTitle>
            <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
              Provide a detailed prompt. Specific descriptions yield cleaner results.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 space-y-4 p-6">
            <div className="space-y-2">
              <Label htmlFor="prompt" className="text-slate-700 dark:text-slate-300">Image Prompt</Label>
              <Textarea
                id="prompt"
                placeholder="e.g., A clean, sunlit modern office desk with a laptop, linen notebook, and ceramic coffee mug, editorial photography..."
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={8}
                className="resize-none rounded-xl border-slate-200/90 dark:border-slate-700"
                disabled={isGenerating}
              />
            </div>
          </CardContent>
          <CardFooter className="border-t border-slate-100 dark:border-slate-800/80 px-6 py-4">
            <Button 
              onClick={handleGenerate} 
              disabled={!prompt.trim() || isGenerating} 
              className="h-10 w-full rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white font-medium shadow-xs"
            >
              {isGenerating ? (
                <>
                  <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Sparkles className="mr-2 h-4 w-4" />
                  Generate image
                </>
              )}
            </Button>
          </CardFooter>
        </Card>

        <Card className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <CardHeader className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
            <CardTitle className="text-base font-semibold text-[#23433a] dark:text-emerald-200">
              Generated Result
            </CardTitle>
            <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
              Preview and download your generated artwork.
            </CardDescription>
          </CardHeader>
          <CardContent className="relative flex flex-1 min-h-[300px] items-center justify-center bg-slate-50/70 dark:bg-slate-950/50 p-6">
            {isGenerating ? (
              <div className="flex flex-col items-center gap-3 animate-in fade-in-50">
                <LoaderCircle className="h-10 w-10 animate-spin text-[#0c6b53] dark:text-emerald-400" />
                <p className="text-sm text-slate-500 dark:text-slate-400">Generating your image...</p>
              </div>
            ) : generatedImageUrl ? (
              <img 
                src={generatedImageUrl} 
                alt="Generated result" 
                className="w-full h-auto max-h-[400px] rounded-xl object-contain shadow-xs animate-in zoom-in-95 duration-500"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-slate-400 dark:text-slate-500">
                <ImageIcon className="h-12 w-12 opacity-30" />
                <p className="text-sm">Your image will appear here.</p>
              </div>
            )}
          </CardContent>
          {generatedImageUrl && !isGenerating && (
            <CardFooter className="border-t border-slate-100 dark:border-slate-800/80 px-6 py-4">
              <Button
                variant="outline"
                onClick={handleDownload}
                className="h-10 w-full rounded-xl border-slate-200/90 dark:border-slate-700"
              >
                <Download className="mr-2 h-4 w-4" />
                Download image
              </Button>
            </CardFooter>
          )}
        </Card>
      </div>
      
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Info className="h-4 w-4 text-[#0c6b53] dark:text-emerald-400" /> Be Specific
          </h4>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Describe textures, lighting, and style (e.g., minimalist, bright, studio macro).
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Info className="h-4 w-4 text-[#0c6b53] dark:text-emerald-400" /> Focus on One Subject
          </h4>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            A single clear focal point produces cleaner composition than a crowded scene.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Info className="h-4 w-4 text-[#0c6b53] dark:text-emerald-400" /> Rapid Iteration
          </h4>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Refine details like framing or color palette and regenerate to dial in the look.
          </p>
        </div>
      </div>
    </div>
  );
}
