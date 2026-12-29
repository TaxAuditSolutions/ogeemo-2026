import { redirect } from 'next/navigation';

/**
 * Legacy route redirect: Make It Your Own has been retired; personalization lives in Settings and My Menu.
 */
export default function MakeItYourOwnRedirectPage() {
  redirect('/settings');
}
