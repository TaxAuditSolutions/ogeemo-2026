// @/lib/google-apps.ts
import type { ComponentType } from 'react';
import {
  GoogleCalendarIcon,
  GoogleChatIcon,
  GoogleContactsIcon,
  GoogleDocsIcon,
  GoogleDrawingsIcon,
  GoogleDriveIcon,
  GoogleGeminiIcon,
  GoogleGmailIcon,
  GoogleGroupsIcon,
  GoogleKeepIcon,
  GoogleMapsIcon,
  GoogleMeetIcon,
  GoogleMessagesIcon,
  GoogleNotebookLMIcon,
  GooglePhotosIcon,
  GoogleSearchIcon,
  GoogleSheetsIcon,
  GoogleSitesIcon,
  GoogleSlidesIcon,
} from '@/components/google/google-app-icons';

export interface GoogleApp {
  name: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
}

// Enhanced full-color vector Google Workspace icons shared by /google and the sidebar
export const allApps: GoogleApp[] = [
  { name: 'Calendar', href: 'https://calendar.google.com/', icon: GoogleCalendarIcon },
  { name: 'Chat', href: 'https://chat.google.com/', icon: GoogleChatIcon },
  { name: 'Contacts', href: 'https://contacts.google.com/', icon: GoogleContactsIcon },
  { name: 'Docs', href: 'https://docs.google.com/', icon: GoogleDocsIcon },
  { name: 'Drawings', href: 'https://docs.google.com/drawings/', icon: GoogleDrawingsIcon },
  { name: 'Drive', href: 'https://drive.google.com/', icon: GoogleDriveIcon },
  { name: 'Gemini', href: 'https://gemini.google.com/app', icon: GoogleGeminiIcon },
  { name: 'Gmail', href: 'https://mail.google.com/', icon: GoogleGmailIcon },
  { name: 'Google Groups', href: 'https://groups.google.com/', icon: GoogleGroupsIcon },
  { name: 'Keep', href: 'https://keep.google.com/', icon: GoogleKeepIcon },
  { name: 'Maps', href: 'https://maps.google.com/', icon: GoogleMapsIcon },
  { name: 'Meet', href: 'https://meet.google.com/', icon: GoogleMeetIcon },
  { name: 'Text Messages', href: 'https://messages.google.com/web/', icon: GoogleMessagesIcon },
  { name: 'Notebook LM', href: 'https://notebooklm.google.com/', icon: GoogleNotebookLMIcon },
  { name: 'Photos', href: 'https://photos.google.com/', icon: GooglePhotosIcon },
  { name: 'Sheets', href: 'https://sheets.google.com/', icon: GoogleSheetsIcon },
  { name: 'Sites', href: 'https://sites.google.com/', icon: GoogleSitesIcon },
  { name: 'Slides', href: 'https://slides.google.com/', icon: GoogleSlidesIcon },
  { name: 'Google Search', href: 'https://drive.google.com/drive/search?q=', icon: GoogleSearchIcon },
];
