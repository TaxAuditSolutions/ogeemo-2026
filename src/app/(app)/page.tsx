import { redirect } from 'next/navigation';

/**
 * @fileOverview Redirects the authenticated root to the Activity Manager.
 * This handles cases where a logged-in user hits the application root.
 */
export default function AppPageRoot() {
  redirect('/event-manager');
}
