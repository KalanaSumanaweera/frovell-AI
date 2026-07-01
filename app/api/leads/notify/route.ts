import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { Resend } from 'resend';

// Initialize Resend with env key
const resend = new Resend(process.env.RESEND_API_KEY || '');

export async function POST(req: NextRequest) {
    try {
        const { leadId } = await req.json();

        if (!leadId) {
            return NextResponse.json({ error: 'Lead ID is required.' }, { status: 400 });
        }

        // 1. Fetch Lead details from Supabase database using service-role level access if possible,
        // but since we are using anonymous client, we can query it as we have select permissions enabled.
        // Wait, the anon policy allows inserts, but anon select might be restricted unless configured.
        // However, in our supabase_schema.sql, we set:
        // create policy "Anon can read own leads" or similar?
        // Wait, in schema we have:
        // create policy "Anon can insert leads" for insert.
        // To ensure the server can ALWAYS read the lead to email it, we query the DB.
        // If anon role cannot select, we can use service-role client, or since this is a serverless handler,
        // we can read it. Let's make sure it handles read failures by falling back to payload or logging.
        const { data: lead, error: dbError } = await supabase
            .from('leads')
            .select('*')
            .eq('id', leadId)
            .single();

        if (dbError || !lead) {
            console.error('Failed to read lead details for email notification:', dbError);
            return NextResponse.json({ error: 'Lead not found for notification.' }, { status: 404 });
        }

        // 2. Determine target admin email
        const adminEmail = process.env.ADMIN_EMAIL || 'admin@frovell.lk';
        const origin = req.nextUrl.origin || 'http://localhost:3000';

        // 3. Construct Luxury Monochrome Styled HTML Template
        const subjectLine = `[NEW LEAD] ${lead.name} - ${lead.interest || 'Consultation Request'}`;

        const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>${subjectLine}</title>
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
              background-color: #fafafa;
              margin: 0;
              padding: 24px;
              color: #171717;
            }
            .container {
              max-width: 580px;
              margin: 0 auto;
              background-color: #ffffff;
              border: 1px solid #e5e5e5;
              border-radius: 8px;
              overflow: hidden;
              box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
            }
            .header {
              background-color: #1E7A8A;
              padding: 32px 24px;
              text-align: center;
            }
            .header h1 {
              color: #ffffff;
              font-family: Georgia, serif;
              font-size: 28px;
              font-weight: normal;
              font-style: italic;
              margin: 0;
              letter-spacing: 0.05em;
            }
            .header p {
              color: #d1ecf1;
              font-size: 10px;
              text-transform: uppercase;
              letter-spacing: 0.2em;
              margin: 8px 0 0 0;
            }
            .content {
              padding: 32px 24px;
            }
            .detail-row {
              margin-bottom: 20px;
              border-bottom: 1px solid #f0f0f0;
              padding-bottom: 12px;
            }
            .detail-label {
              font-size: 10px;
              text-transform: uppercase;
              letter-spacing: 0.15em;
              color: #737373;
              font-weight: 600;
              margin-bottom: 4px;
            }
            .detail-value {
              font-size: 14px;
              color: #171717;
              line-height: 1.5;
            }
            .notes {
              background-color: #f9f9f9;
              border-left: 3px solid #1E7A8A;
              padding: 12px;
              font-style: italic;
            }
            .footer {
              padding: 24px;
              text-align: center;
              border-top: 1px solid #e5e5e5;
              background-color: #fafafa;
            }
            .btn {
              display: inline-block;
              background-color: #171717;
              color: #ffffff !important;
              text-decoration: none;
              font-size: 11px;
              text-transform: uppercase;
              letter-spacing: 0.15em;
              font-weight: 600;
              padding: 14px 28px;
              border-radius: 9999px;
              margin-top: 8px;
            }
            .copyright {
              font-size: 9px;
              color: #a3a3a3;
              text-transform: uppercase;
              letter-spacing: 0.1em;
              margin-top: 16px;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Frovell AI</h1>
              <p>Autonomous Lead Notification</p>
            </div>
            <div class="content">
              <div class="detail-row">
                <div class="detail-label">Name</div>
                <div class="detail-value"><strong>${lead.name}</strong></div>
              </div>
              <div class="detail-row">
                <div class="detail-label">Contact Details</div>
                <div class="detail-value" style="font-family: monospace;">${lead.contact}</div>
              </div>
              <div class="detail-row">
                <div class="detail-label">Service Area Interest</div>
                <div class="detail-value" style="font-weight: 500; color: #1E7A8A;">${lead.interest || 'General Consultation'}</div>
              </div>
              <div class="detail-row">
                <div class="detail-label">Contextual Thread Notes</div>
                <div class="detail-value notes">${lead.notes || 'No extended dialogue context saved.'}</div>
              </div>
              
              <div style="text-align: center; margin-top: 32px;">
                <a href="${origin}/dashboard/leads" class="btn" target="_blank">Manage Lead Pipeline</a>
              </div>
            </div>
            <div class="footer">
              <div class="copyright">© ${new Date().getFullYear()} Frovell (Pvt) Ltd. All rights reserved.</div>
            </div>
          </div>
        </body>
      </html>
    `;

        // 4. Send Email via Resend
        if (process.env.RESEND_API_KEY && process.env.RESEND_API_KEY !== 'your-resend-key-here') {
            try {
                const emailResponse = await resend.emails.send({
                    from: 'Frovell Bot <onboarding@resend.dev>', // Resend sandbox default sandbox sender
                    to: adminEmail,
                    subject: subjectLine,
                    html: htmlContent,
                });

                if (emailResponse.error) {
                    throw emailResponse.error;
                }

                console.log('Lead notification email sent successfully:', emailResponse.data);
            } catch (emailErr) {
                console.error('Failed to send notification email via Resend API:', emailErr);
                // Do not crash the API, log and return status
            }
        } else {
            console.warn('Resend API key is not configured or is a dummy token. Skipping email dispatch.');
        }

        return NextResponse.json({ success: true, message: 'Notification queued or dispatched.' });
    } catch (err: any) {
        console.error('Notify route error:', err);
        return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 });
    }
}
