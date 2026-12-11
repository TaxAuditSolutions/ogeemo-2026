
import type { ReactNode } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4 gap-6">
       <Card className="w-full max-w-sm">
         {children}
       </Card>
       <footer className="text-center text-xs text-muted-foreground">
         <div className="flex flex-wrap items-center justify-center gap-3">
           <Link href="/privacy" className="font-semibold text-primary hover:underline">
             Privacy Policy
           </Link>
           <span className="opacity-40">•</span>
           <Link href="/terms" className="font-semibold text-primary hover:underline">
             Terms of Service
           </Link>
         </div>
       </footer>
    </div>
  );
}
