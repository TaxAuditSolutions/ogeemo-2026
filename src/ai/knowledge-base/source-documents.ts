import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { KNOWLEDGE_AUDIENCES, type KnowledgeChunk, type KnowledgeDocument } from './types';
import accountingAndBilling from './sources/accounting-and-billing.json';
import contactsAndCalendar from './sources/contacts-and-calendar.json';
import platformAndNavigation from './sources/platform-and-navigation.json';
import projectsAndWorkflows from './sources/projects-and-workflows.json';
import timeAndPayroll from './sources/time-and-payroll.json';

const documentSchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9.-]+$/),
  module: z.string().min(1),
  title: z.string().min(1),
  routes: z.array(z.string().startsWith('/')),
  intents: z.array(z.string().min(1)).min(1),
  keywords: z.array(z.string().min(1)).min(1),
  audiences: z.array(z.enum(KNOWLEDGE_AUDIENCES)).min(1),
  content: z.string().min(40).max(6000),
  sourceFiles: z.array(z.string().min(1)).min(1),
});

const fileSchema = z.object({ documents: z.array(documentSchema).min(1) });

const BUNDLED_SOURCE_FILES: readonly unknown[] = [
  accountingAndBilling,
  contactsAndCalendar,
  platformAndNavigation,
  projectsAndWorkflows,
  timeAndPayroll,
];

export const KNOWLEDGE_SOURCE_DIRECTORY = path.join(process.cwd(), 'src', 'ai', 'knowledge-base', 'sources');

/** Load and validate the repository-authored source of truth. */
export function loadKnowledgeDocuments(directory?: string): KnowledgeDocument[] {
  const rawFiles: unknown[] =
    !directory || directory === KNOWLEDGE_SOURCE_DIRECTORY
      ? [...BUNDLED_SOURCE_FILES]
      : fs
          .readdirSync(/*turbopackIgnore: true*/ directory)
          .filter((file) => file.endsWith('.json'))
          .sort()
          .map((file) =>
            JSON.parse(
              fs.readFileSync(
                /*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ directory, file),
                'utf8',
              ),
            ),
          );

  const documents = rawFiles.flatMap((raw) => fileSchema.parse(raw).documents);
  const ids = documents.map((document) => document.id);
  if (new Set(ids).size !== ids.length) throw new Error('Duplicate Knowledge Base document id.');
  return documents;
}

export function asPublishedChunks(documents: KnowledgeDocument[]): KnowledgeChunk[] {
  return documents.map((document) => ({ ...document, published: true }));
}
