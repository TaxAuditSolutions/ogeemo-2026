import React, { useId } from 'react';
import { cn } from '@/lib/utils';

export interface GoogleIconProps {
  className?: string;
}

export function GoogleCalendarIcon({ className }: GoogleIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <path d="M6.5 3h11A2.5 2.5 0 0 1 20 5.5v11l-3.5 4.5H6.5A2.5 2.5 0 0 1 4 18.5v-13A2.5 2.5 0 0 1 6.5 3Z" fill="#FFFFFF" />
      <path d="M6.5 3H17v4.5H4V5.5A2.5 2.5 0 0 1 6.5 3Z" fill="#4285F4" />
      <path d="M17 3h.5A2.5 2.5 0 0 1 20 5.5v2h-3V3Z" fill="#1967D2" />
      <path d="M4 7.5h3.5V17H4V7.5Z" fill="#4285F4" />
      <path d="M4 17h3.5v4h-1A2.5 2.5 0 0 1 4 18.5V17Z" fill="#188038" />
      <path d="M7.5 17H16.5v4H7.5v-4Z" fill="#34A853" />
      <path d="M16.5 7.5H20V16.5h-3.5V7.5Z" fill="#FBBC04" />
      <path d="M16.5 16.5H20l-3.5 4.5v-4.5Z" fill="#EA4335" />
      <rect x="7" y="7" width="10" height="10" rx="1" fill="#FFFFFF" />
      <text
        x="12"
        y="14.6"
        textAnchor="middle"
        fill="#1967D2"
        fontSize="7.4"
        fontWeight="700"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        31
      </text>
    </svg>
  );
}

export function GoogleChatIcon({ className }: GoogleIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <path
        d="M5.5 4h10A2.5 2.5 0 0 1 18 6.5V14a2.5 2.5 0 0 1-2.5 2.5H9.2L5 20.5V16.5h-.5A2.5 2.5 0 0 1 2 14V6.5A2.5 2.5 0 0 1 4.5 4h1Z"
        fill="#00AC47"
      />
      <path
        d="M9.5 7.5h10A2.5 2.5 0 0 1 22 10v6.5a2.5 2.5 0 0 1-2.5 2.5H15l-4 3.5V19H9.5A2.5 2.5 0 0 1 7 16.5V10a2.5 2.5 0 0 1 2.5-2.5Z"
        fill="#5BB974"
      />
      <path d="M7 10a2.5 2.5 0 0 1 2.5-2.5H18V14a2.5 2.5 0 0 1-2.5 2.5H7V10Z" fill="#00832D" />
      <rect x="10.2" y="11" width="7.2" height="1.6" rx="0.8" fill="#FFFFFF" />
      <rect x="10.2" y="13.8" width="5" height="1.6" rx="0.8" fill="#FFFFFF" opacity="0.9" />
    </svg>
  );
}

export function GoogleContactsIcon({ className }: GoogleIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="#1A73E8" />
      <path d="M12 2a10 10 0 0 1 10 10c0 2.8-1.15 5.34-3.01 7.15A9.97 9.97 0 0 1 12 22V2Z" fill="#4285F4" opacity="0.55" />
      <circle cx="12" cy="9.2" r="3.1" fill="#FFFFFF" />
      <path
        d="M6.4 17.6c.95-2.55 3.1-3.9 5.6-3.9s4.65 1.35 5.6 3.9a8.6 8.6 0 0 1-11.2 0Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function GoogleDocsIcon({ className }: GoogleIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <path d="M6 2.5h8.2L19.5 7.8v11.7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2Z" fill="#4285F4" />
      <path d="M14.2 2.5v3.8a1.5 1.5 0 0 0 1.5 1.5h3.8L14.2 2.5Z" fill="#1967D2" />
      <rect x="7.4" y="11" width="9.2" height="1.5" rx="0.75" fill="#FFFFFF" />
      <rect x="7.4" y="14" width="9.2" height="1.5" rx="0.75" fill="#FFFFFF" />
      <rect x="7.4" y="17" width="6.2" height="1.5" rx="0.75" fill="#FFFFFF" />
    </svg>
  );
}

export function GoogleDrawingsIcon({ className }: GoogleIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <path d="M6 2.5h8.2L19.5 7.8v11.7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2Z" fill="#EA4335" />
      <path d="M14.2 2.5v3.8a1.5 1.5 0 0 0 1.5 1.5h3.8L14.2 2.5Z" fill="#C5221F" />
      <circle cx="10.4" cy="13.2" r="2.9" fill="#FFFFFF" opacity="0.92" />
      <rect x="11.4" y="13.3" width="5.2" height="5.2" rx="0.7" fill="#FFFFFF" opacity="0.78" />
    </svg>
  );
}

export function GoogleDriveIcon({ className }: GoogleIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <path d="M8.45 3.6h7.1l6.15 10.65-3.55 6.15-6.15-10.65L8.45 3.6Z" fill="#FFBA00" />
      <path d="M8.45 3.6 2.3 14.25l3.55 6.15L12 9.75 8.45 3.6Z" fill="#00AC47" />
      <path d="M5.85 20.4h12.3l3.55-6.15H9.4L5.85 20.4Z" fill="#2684FC" />
      <path d="m8.45 3.6 3.55 6.15 3.55-6.15H8.45Z" fill="#00832D" opacity="0.35" />
      <path d="m18.15 20.4 3.55-6.15h-6.15l2.6 6.15Z" fill="#EA4335" />
      <path d="M5.85 20.4 9.4 14.25H2.3l3.55 6.15Z" fill="#0066DA" />
    </svg>
  );
}

export function GoogleGeminiIcon({ className }: GoogleIconProps) {
  const gradId = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="2.5" y1="2.5" x2="21.5" y2="21.5" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1BA1E3" />
          <stop offset="42%" stopColor="#5489D6" />
          <stop offset="75%" stopColor="#9B72CB" />
          <stop offset="100%" stopColor="#D96570" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.2c.65 4.95 4.85 9.15 9.8 9.8-4.95.65-9.15 4.85-9.8 9.8-.65-4.95-4.85-9.15-9.8-9.8 4.95-.65 9.15-4.85 9.8-9.8Z"
        fill={`url(#${gradId})`}
      />
    </svg>
  );
}

export function GoogleGmailIcon({ className }: GoogleIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <rect x="2.5" y="4.5" width="19" height="15" rx="2.5" fill="#FFFFFF" />
      <path d="M2.5 7.2V17.5a2 2 0 0 0 2 2h2.3v-8.4L2.5 7.2Z" fill="#4285F4" />
      <path d="M21.5 7.2V17.5a2 2 0 0 1-2 2h-2.3v-8.4l4.3-3.9Z" fill="#34A853" />
      <path d="M17.2 11.1 21.5 7.2v-.7a2 2 0 0 0-3.25-1.56L17.2 5.78v5.32Z" fill="#FBBC04" />
      <path d="M6.8 11.1V5.78l5.2 4.1 5.2-4.1v5.32l-5.2 4.08-5.2-4.08Z" fill="#EA4335" />
      <path d="M2.5 6.5v.7l4.3 3.9V5.78l-1.05-.84A2 2 0 0 0 2.5 6.5Z" fill="#C5221F" />
    </svg>
  );
}

export function GoogleGroupsIcon({ className }: GoogleIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <circle cx="17.2" cy="9.2" r="2.3" fill="#669DF6" />
      <path d="M15.2 17.5h6.1c0-2.55-1.65-4.2-4.1-4.2-.85 0-1.55.2-2.15.55.65.95.95 2.15.15 3.65Z" fill="#669DF6" />
      <circle cx="6.8" cy="9.2" r="2.3" fill="#1967D2" />
      <path d="M2.7 17.5h6.1c-.8-1.5-.5-2.7.15-3.65-.6-.35-1.3-.55-2.15-.55-2.45 0-4.1 1.65-4.1 4.2Z" fill="#1967D2" />
      <circle cx="12" cy="8.2" r="2.9" fill="#4285F4" />
      <path d="M6.8 18.6h10.4c0-3.1-2.15-5.15-5.2-5.15s-5.2 2.05-5.2 5.15Z" fill="#4285F4" />
    </svg>
  );
}

export function GoogleKeepIcon({ className }: GoogleIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <path d="M5.5 3h13A2.5 2.5 0 0 1 21 5.5v10.2L15.7 21H5.5A2.5 2.5 0 0 1 3 18.5v-13A2.5 2.5 0 0 1 5.5 3Z" fill="#FBBC04" />
      <path d="M15.7 21v-3.8a1.5 1.5 0 0 1 1.5-1.5H21L15.7 21Z" fill="#EA8600" />
      <path
        d="M12 6.8a3.8 3.8 0 0 0-2.15 6.93c.35.25.55.64.55 1.07v.4h3.2v-.4c0-.43.2-.82.55-1.07A3.8 3.8 0 0 0 12 6.8Z"
        fill="#FFFFFF"
      />
      <rect x="10.4" y="16" width="3.2" height="1.35" rx="0.65" fill="#FFFFFF" />
    </svg>
  );
}

export function GoogleMapsIcon({ className }: GoogleIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <path d="M12 2.2A6.9 6.9 0 0 0 5.65 6.4l4.1 3.45L14.2 4.5 12 2.2Z" fill="#EA4335" />
      <path d="M12 2.2c2.55 0 4.8 1.38 6 3.45l-5.3 6.3-2.95-2.1L12 2.2Z" fill="#4285F4" />
      <path d="M5.65 6.4A6.9 6.9 0 0 0 5.1 9.1c0 1.8.65 3.4 1.65 4.8l4.1-4.85-5.2-2.65Z" fill="#FBBC04" />
      <path d="M18 5.65A6.9 6.9 0 0 1 18.9 9.1c0 4.35-5.15 9.1-6.5 12.15a.44.44 0 0 1-.8 0c-.85-1.95-2.95-4.65-4.85-7.35L18 5.65Z" fill="#34A853" />
      <circle cx="12" cy="9.1" r="2.7" fill="#FFFFFF" />
    </svg>
  );
}

export function GoogleMeetIcon({ className }: GoogleIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <path d="M3 8.5 7.5 4H14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8.5Z" fill="#00AC47" />
      <path d="M3 8.5 7.5 4v4.5H3Z" fill="#EA4335" />
      <path d="M3 15.5h4.5V20H5a2 2 0 0 1-2-2v-2.5Z" fill="#0066DA" />
      <path d="M11.5 4H14a2 2 0 0 1 2 2v4.5h-4.5V4Z" fill="#FFBA00" />
      <path d="M16 9.6 20.3 6.2A1 1 0 0 1 22 7v10a1 1 0 0 1-1.7.8L16 14.4V9.6Z" fill="#00832D" />
    </svg>
  );
}

export function GoogleMessagesIcon({ className }: GoogleIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="#1A73E8" />
      <path
        d="M7.8 7.6h8.4A1.8 1.8 0 0 1 18 9.4v5.2a1.8 1.8 0 0 1-1.8 1.8h-5.3L7.5 18.8v-2.4h-.3A1.2 1.2 0 0 1 6 15.2V9.4a1.8 1.8 0 0 1 1.8-1.8Z"
        fill="#FFFFFF"
      />
      <rect x="8.8" y="10.2" width="6.4" height="1.25" rx="0.62" fill="#1A73E8" />
      <rect x="8.8" y="12.5" width="4.4" height="1.25" rx="0.62" fill="#4285F4" />
    </svg>
  );
}

export function GoogleNotebookLMIcon({ className }: GoogleIconProps) {
  const bgId = useId();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <defs>
        <linearGradient id={bgId} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
      </defs>
      <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill={`url(#${bgId})`} />
      <path d="M5.5 16.5a6.5 6.5 0 0 1 13 0" stroke="#60A5FA" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M8.1 16.5a3.9 3.9 0 0 1 7.8 0" stroke="#34D399" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M10.7 16.5a1.3 1.3 0 0 1 2.6 0" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

export function GooglePhotosIcon({ className }: GoogleIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <path d="M12 12H2.8a4.6 4.6 0 0 1 9.2 0Z" fill="#FBBC04" />
      <path d="M12 12V2.8a4.6 4.6 0 0 1 0 9.2Z" fill="#EA4335" />
      <path d="M12 12h9.2a4.6 4.6 0 0 1-9.2 0Z" fill="#4285F4" />
      <path d="M12 12v9.2a4.6 4.6 0 0 1 0-9.2Z" fill="#34A853" />
    </svg>
  );
}

export function GoogleSheetsIcon({ className }: GoogleIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <path d="M6 2.5h8.2L19.5 7.8v11.7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2Z" fill="#34A853" />
      <path d="M14.2 2.5v3.8a1.5 1.5 0 0 0 1.5 1.5h3.8L14.2 2.5Z" fill="#188038" />
      <rect x="7.3" y="10.8" width="9.4" height="7.4" rx="0.9" stroke="#FFFFFF" strokeWidth="1.4" />
      <path d="M7.3 14.5h9.4M11.6 10.8v7.4" stroke="#FFFFFF" strokeWidth="1.3" />
    </svg>
  );
}

export function GoogleSitesIcon({ className }: GoogleIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <path d="M6 2.5h8.2L19.5 7.8v11.7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2Z" fill="#4758B8" />
      <path d="M14.2 2.5v3.8a1.5 1.5 0 0 0 1.5 1.5h3.8L14.2 2.5Z" fill="#303F9F" />
      <rect x="7.4" y="10.8" width="9.2" height="1.8" rx="0.5" fill="#FFFFFF" />
      <rect x="7.4" y="13.8" width="5.4" height="4.4" rx="0.5" fill="#FFFFFF" />
      <rect x="14" y="13.8" width="2.6" height="4.4" rx="0.5" fill="#FFFFFF" opacity="0.88" />
    </svg>
  );
}

export function GoogleSlidesIcon({ className }: GoogleIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <path d="M6 2.5h8.2L19.5 7.8v11.7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2Z" fill="#FBBC04" />
      <path d="M14.2 2.5v3.8a1.5 1.5 0 0 0 1.5 1.5h3.8L14.2 2.5Z" fill="#EA8600" />
      <rect x="7.4" y="11" width="9.2" height="6.8" rx="0.9" stroke="#FFFFFF" strokeWidth="1.5" />
      <rect x="9.3" y="13.1" width="5.4" height="2.6" rx="0.4" fill="#FFFFFF" />
    </svg>
  );
}

export function GoogleSearchIcon({ className }: GoogleIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <path
        d="M21.35 12.23c0-.72-.06-1.42-.18-2.09H12v3.96h5.25a4.49 4.49 0 0 1-1.95 2.95v2.45h3.15c1.85-1.7 2.9-4.2 2.9-7.27Z"
        fill="#4285F4"
      />
      <path
        d="M12 21.75c2.63 0 4.84-.87 6.45-2.36l-3.15-2.45c-.87.58-1.99.93-3.3.93-2.54 0-4.69-1.71-5.46-4.02H3.28v2.53A9.75 9.75 0 0 0 12 21.75Z"
        fill="#34A853"
      />
      <path
        d="M6.54 13.85A5.86 5.86 0 0 1 6.23 12c0-.64.11-1.26.31-1.85V7.62H3.28A9.75 9.75 0 0 0 2.25 12c0 1.57.38 3.06 1.03 4.38l3.26-2.53Z"
        fill="#FBBC04"
      />
      <path
        d="M12 6.13c1.43 0 2.71.49 3.72 1.46l2.79-2.79C16.83 3.24 14.63 2.25 12 2.25a9.75 9.75 0 0 0-8.72 5.37l3.26 2.53c.77-2.31 2.92-4.02 5.46-4.02Z"
        fill="#EA4335"
      />
    </svg>
  );
}
