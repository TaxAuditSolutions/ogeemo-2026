import { redirect } from 'next/navigation';

/**
 * My Action Chips now opens the Action Chip Library directly, where
 * My Action Chips is displayed on the left alongside Available Action Chips.
 */
export default function ActionManagerRedirectPage() {
  redirect('/action-manager/manage');
}
