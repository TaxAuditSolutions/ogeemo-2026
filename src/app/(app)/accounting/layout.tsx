'use client';

import React from 'react';
import { AccountingWorkspaceShell } from '@/components/accounting/accounting-workspace-shell';

export default function AccountingLayout({ children }: { children: React.ReactNode }) {
  return <AccountingWorkspaceShell>{children}</AccountingWorkspaceShell>;
}
