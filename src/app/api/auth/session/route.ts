import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth } from '@/core/firebase-admin';

export async function POST(req: NextRequest) {
    try {
        const bodyText = await req.text();
        if (!bodyText) {
            return NextResponse.json({ error: 'Request body is empty.' }, { status: 400 });
        }
        
        const { idToken } = JSON.parse(bodyText);
        
        if (!idToken) {
            return NextResponse.json({ error: 'ID token is required.' }, { status: 400 });
        }
        
        const expiresIn = 60 * 60 * 24 * 5 * 1000; // 5 days
        const adminAuth = getAdminAuth();
        
        let sessionCookie: string;
        
        if (!adminAuth) {
            console.warn("[Auth API] Admin Auth not initialized. Using developer fallback session.");
            try {
                // Safely extract the user ID from the client's JWT without verifying the signature.
                const base64Url = idToken.split('.')[1];
                const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
                const jsonPayload = Buffer.from(base64, 'base64').toString('utf8');
                const decoded = JSON.parse(jsonPayload);
                sessionCookie = `dev_mock_${decoded.user_id}`;
            } catch (error) {
                console.warn("[Auth API] Failed to parse ID token, using generic dev mock session.");
                sessionCookie = 'dev_mock_developer';
            }
        } else {
            sessionCookie = await adminAuth.createSessionCookie(idToken, { expiresIn });
        }
        
        const isHttps =
            req.nextUrl.protocol === 'https:' ||
            req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() === 'https' ||
            req.headers.get('origin')?.startsWith('https://') === true ||
            req.headers.get('referer')?.startsWith('https://') === true;

        const options = {
            name: 'session',
            value: sessionCookie,
            maxAge: expiresIn / 1000,
            httpOnly: true,
            secure: isHttps,
            path: '/',
            sameSite: (isHttps ? 'none' : 'lax') as 'none' | 'lax',
            ...(isHttps ? { partitioned: true } : {}),
        };

        const response = NextResponse.json({ status: 'success' }, { status: 200 });
        response.cookies.set(options);
        
        return response;

    } catch (error: any) {
        console.error('Error creating session cookie:', error);
        return NextResponse.json({ error: 'Unauthorized', details: error.message }, { status: 401 });
    }
}

export async function DELETE(req: NextRequest) {
    try {
        const isHttps =
            req.nextUrl.protocol === 'https:' ||
            req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() === 'https' ||
            req.headers.get('origin')?.startsWith('https://') === true ||
            req.headers.get('referer')?.startsWith('https://') === true;

        const options = {
            name: 'session',
            value: '',
            maxAge: -1,
            httpOnly: true,
            secure: isHttps,
            path: '/',
            sameSite: (isHttps ? 'none' : 'lax') as 'none' | 'lax',
            ...(isHttps ? { partitioned: true } : {}),
        };
        const response = NextResponse.json({ status: 'success' }, { status: 200 });
        response.cookies.set(options);
        return response;
    } catch (error: any) {
         console.error('Error deleting session cookie:', error);
        return NextResponse.json({ error: 'Internal Server Error', details: error.message }, { status: 500 });
    }
}
