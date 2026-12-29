import { redirect } from 'next/navigation';

/**
 * Legacy route redirect: Your Day / Welcome has been retired in favor of Activity Manager.
 */
export default function WelcomeRedirectPage() {
  redirect('/event-manager');
}
