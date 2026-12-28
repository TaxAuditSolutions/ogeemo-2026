import { redirect } from 'next/navigation';

export default function LegacyAllProjectsPage() {
  redirect('/projects/list');
}
