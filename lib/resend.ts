import { Resend } from 'resend';

const resendApiKey = process.env.RESEND_API_KEY;

if (!resendApiKey || resendApiKey === 'your-resend-key-here') {
    console.warn('Resend API key is missing or set to placeholder.');
}

export const resend = new Resend(resendApiKey || 'temp');
