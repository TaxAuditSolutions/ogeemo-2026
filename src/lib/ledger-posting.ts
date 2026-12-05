import { isLedgerDateInRange } from './ledger-date';

export function getLedgerPostingNotice(
  entry: { type: 'income' | 'expense'; date: string },
  view: { activeTab: string; startDate?: Date; endDate?: Date; showDuplicatesOnly: boolean },
): string | undefined {
  const hiddenByTab = (view.activeTab === 'income' && entry.type === 'expense')
    || (view.activeTab === 'expenses' && entry.type === 'income');
  if (hiddenByTab || !isLedgerDateInRange(entry.date, view.startDate, view.endDate) || view.showDuplicatesOnly) {
    return 'Your entry may be hidden by the current view. Open the General Ledger and clear the date and Duplicate Audit filters to find it.';
  }
}
