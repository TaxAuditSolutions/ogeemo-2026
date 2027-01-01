/**
 * Lightweight topic guard for the Ogeemo Co-Pilot.
 *
 * Determines whether a user message is about Ogeemo (the platform, its features,
 * records, screens, or business operations) before the message is sent to the
 * Gemini model. Non-Ogeemo questions are rejected at the API layer so no tokens
 * are consumed and no cost is incurred.
 *
 * This is a keyword/heuristic classifier: it errs on the side of letting
 * ambiguous messages through to the model (where the system prompt provides a
 * secondary restriction), rather than wrongly refusing a legitimate Ogeemo
 * question that happens not to contain an obvious keyword.
 */

const OGEEMO_KEYWORDS = [
  // Platform / identity
  'ogeemo',
  'bks',
  // Contacts
  'contact', 'contacts', 'contact hub', 'contact folder', 'contact form',
  'new contact', 'create contact', 'edit contact', 'update contact',
  // Calendar / appointments / tasks
  'calendar', 'appointment', 'appointments', 'meeting', 'meetings',
  'event', 'events', 'schedule', 'scheduling', 'booking',
  'task', 'tasks', 'to-do', 'todo', 'to do', 'action manager', 'activity manager',
  'activity', 'activities', 'reminder', 'reminders',
  // Projects
  'project', 'projects', 'project list', 'project planner', 'project board',
  // Invoices / quotes / billing
  'invoice', 'invoices', 'quote', 'quotes', 'accounts receivable',
  'accounts payable', 'billing', 'bill', 'bills', 'overdue', 'payment',
  // Time tracking
  'time', 'time log', 'time tracking', 'hours', 'unbilled', 'billable',
  'worked', 'work hours', 'timesheet',
  // Receipts / documents
  'receipt', 'receipts', 'sync receipts', 'pdf', 'invoice pdf',
  // Knowledge base / help
  'knowledge base', 'guide', 'documentation', 'help', 'how do i', 'how do you',
  'what is bks', 'what is ogeemo', 'where is', 'how to',
  // Navigation / screens / modules
  'screen', 'screens', 'module', 'modules', 'route', 'routes', 'page', 'pages',
  'navigation', 'sidebar', 'dashboard', 'menu',
  // Tenant / org / workspace / users
  'tenant', 'tenants', 'org', 'organization', 'workspace', 'user', 'users',
  'role', 'roles', 'admin', 'administrator', 'editor', 'viewer', 'super_admin',
  'org_admin', 'master tenant', 'mastertenant',
  // Accounting & BKS
  'accounting', 'bookkeeping', 'ledger', 'ledgers', 'reconcile', 'reconciliation',
  'bank statement', 'bank statements', 'petty cash', 'loan', 'loans', 'asset', 'assets',
  'income statement', 'financial snapshot', 'sales tax', 'tax', 'taxes', 'tax category',
  'service item', 'service items', 'work order', 'work orders', 'inventory',
  // Payroll & team
  'payroll', 'pay run', 'employee', 'employees', 'contractor', 'contractors', 'worker', 'workers',
  // Field operations & Field App
  'field app', 'field operations', 'dispatch', 'clock in', 'clock out', 'job visit', 'shift', 'shifts',
  // Co-Pilot & Document Manager
  'co-pilot', 'copilot', 'document manager', 'folder', 'folders', 'google drive', 'drive folder',
  // Features / Action Chips / Settings
  'action chip', 'action chips', 'chip library', 'shortcut', 'shortcuts',
  'feature', 'features', 'function', 'functions', 'settings', 'password', 'invite', 'invitation',
  'next free slot', 'save & new', 'amber', 'idea board', 'report', 'reports', 'inquiry', 'inquiries',
  // Records / data
  'record', 'records', 'data', 'client', 'clients', 'customer', 'customers',
  'vendor', 'vendors', 'supplier', 'suppliers',
];

const NON_OGEEMO_INDICATORS = [
  // General knowledge / everyday queries
  'sky', 'blue', 'grass', 'green', 'rain', 'cloud', 'weather',
  'math', 'calculate', 'solve', 'equation', 'algebra', 'calculus',
  'physics', 'chemistry', 'biology', 'history', 'geography',
  'recipe', 'cook', 'cooking', 'food', 'restaurant',
  'movie', 'film', 'song', 'music', 'book', 'novel',
  'celebrity', 'politics', 'president', 'election', 'war',
  'sports', 'football', 'basketball', 'soccer', 'baseball',
  'travel', 'vacation', 'hotel', 'flight', 'airline',
  'health', 'medicine', 'doctor', 'disease', 'symptom',
  'law', 'legal', 'lawyer', 'court',
  'religion', 'god', 'bible', 'prayer',
  'joke', 'funny', 'meme',
  'love', 'relationship', 'dating', 'marriage',
  'car', 'cars', 'auto', 'vehicle', 'drive', 'driving',
  'house', 'home', 'real estate', 'mortgage', 'rent',
  'phone', 'iphone', 'android', 'app', 'website', 'internet',
  'stock', 'crypto', 'bitcoin', 'investment', 'investing',
];

function containsAny(text: string, keywords: string[]): boolean {
  const lower = text.toLowerCase();
  return keywords.some((keyword) => lower.includes(keyword));
}

/**
 * Returns true when the message is about Ogeemo (or plausibly so), false when it
 * is clearly about something else.
 *
 * Ambiguous messages (no Ogeemo keywords, no non-Ogeemo indicators) return true
 * so they reach the model, where the system prompt provides a secondary
 * Ogeemo-only restriction.
 */
export function isOgeemoRelated(message: string): boolean {
  const lower = message.toLowerCase().trim();

  if (!lower) return false;

  // Explicit Ogeemo keywords -> definitely Ogeemo-related
  if (containsAny(lower, OGEEMO_KEYWORDS)) return true;

  // Explicit non-Ogeem indicators -> definitely not Ogeemo-related
  if (containsAny(lower, NON_OGEEMO_INDICATORS)) return false;

  // Ambiguous: no clear signals either way -> let the model decide
  // (system prompt restricts it to Ogeemo-only answers)
  return true;
}

export function ogeemoOnlyRefusal(): string {
  return 'I can only answer questions about Ogeemo.';
}