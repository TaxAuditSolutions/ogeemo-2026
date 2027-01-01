'use server';

import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/core/firebase-admin';
import { sendFormNotification } from '@/core/email-service';

const MAX_FIELD_LENGTH = 5000;

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, MAX_FIELD_LENGTH) : '';
}

/**
 * Saves a partnership or Approved Mentor application from the public Partners page
 * into the `inquiries` collection using the Admin SDK (so public submissions can
 * reliably record notification delivery status without client-side permission errors)
 * and emails the team mailboxes (notifications@ogeemo.com + dan@ogeemo.com).
 */
export async function submitPartnershipApplication(data: {
  name: string;
  company: string;
  email: string;
  focus: string;
  website?: string;
  message: string;
}): Promise<{ success: boolean; notified?: boolean; error?: string }> {
  try {
    const name = clean(data.name);
    const company = clean(data.company);
    const email = clean(data.email);
    const focus = clean(data.focus);
    const website = clean(data.website);
    const message = clean(data.message);

    if (!name || !company || !email || !focus || !message) {
      return { success: false, error: 'Please fill in all required fields.' };
    }

    const db = getAdminDb();
    if (!db) {
      throw new Error('Database is not available. Please try again later.');
    }

    const isMentorApplication = focus.toLowerCase().includes('mentor');

    const inquiryRef = await db.collection('inquiries').add({
      type: 'partnership',
      name,
      company,
      email,
      focus,
      website,
      message,
      targetEmail: 'dan@ogeemo.com',
      status: 'new',
      notified: false,
      createdAt: FieldValue.serverTimestamp(),
    });

    const result = await sendFormNotification({
      formName: isMentorApplication ? 'Ogeemo Approved Mentor Application' : 'Partnership Application',
      heading: isMentorApplication
        ? `New Ogeemo Approved Mentor Application — ${name} (${company})`
        : `New Partnership Application — ${name} (${company})`,
      fields: [
        { label: 'Name', value: name },
        { label: 'Organization', value: company },
        { label: 'Email', value: email },
        { label: 'Program Track', value: focus },
        { label: 'Website', value: website || 'Not provided' },
        { label: 'Message', value: message },
      ],
      replyTo: email,
    });

    await inquiryRef.update({
      notified: result.sent,
      notifiedAt: FieldValue.serverTimestamp(),
      notifyError: result.error || null,
    });

    return { success: true, notified: result.sent };
  } catch (error: any) {
    console.error('Failed to save partnership application:', error);
    return { success: false, error: error.message };
  }
}