import { redirect } from 'next/navigation';

/**
 * Legacy route redirect: role-based Workflows have been retired in favor of personal My Menu shortcuts.
 */
export default function WorkflowsRedirectPage() {
  redirect('/action-manager');
}
