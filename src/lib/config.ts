// This file holds the Firebase client configuration for Ogeemo.

function normalizeAuthDomain(raw: string | undefined, fallbackProjectId: string): string {
  const value = (raw || '').trim();
  if (!value) return `${fallbackProjectId}.firebaseapp.com`;
  try {
    const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`;
    const parsed = new URL(withProtocol);
    if (parsed.hostname) return parsed.hostname;
  } catch {
    // Fall through to string cleanup.
  }
  return (
    value
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '')
      .trim() || `${fallbackProjectId}.firebaseapp.com`
  );
}

const projectId = (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'ogeemo-2026').trim();

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: normalizeAuthDomain(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, projectId),
  projectId,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

export default firebaseConfig;
