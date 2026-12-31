import nodemailer from 'nodemailer';
import { Resend } from 'resend';
import path from 'path';
import dotenv from 'dotenv';
dotenv.config();
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../server/.env') });

export interface SendEmailResult {
  success: boolean;
  provider: 'resend' | 'smtp' | 'none';
  messageId?: string;
  error?: string;
  diagnostic?: string;
}

// Helper: Mask email for safe debug logs (e.g. j***n@gmail.com)
// Helper: Mask email for safe debug logs (e.g. j***n@gmail.com)
function maskEmail(email: string): string {
  if (!email || !email.includes('@')) return '***';
  const [local, domain] = email.split('@');
  if (local.length <= 2) return `${local[0]}***@${domain}`;
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

// Helper: Escape HTML to strictly prevent SSTI / HTML Injection in transactional emails
function escapeHtml(text: string): string {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Sends a real transactional OTP email to the user's registered inbox.
 * Supports:
 * 1. Resend HTTP API (via RESEND_API_KEY or EMAIL_SERVICE_API_KEY)
 * 2. Universal SMTP (Gmail App Password, SendGrid, Amazon SES, Outlook)
 */
export async function sendOtpEmail(to: string, otp: string, userName?: string): Promise<SendEmailResult> {
  const maskedTo = maskEmail(to);
  console.log(`\n[OTP DEBUG] Password reset requested for: ${maskedTo}`);

  const subject = 'MediGuide AI - Password Recovery Code';
  const safeName = escapeHtml(userName || 'User');
  const safeOtp = escapeHtml(otp.trim());

  const plainText = `Hello ${userName ? userName : ''},\n\nYour MediGuide AI password recovery code is:\n\n${otp}\n\nThis code expires in 10 minutes.\n\nIf you did not request a password reset, please ignore this email.\n\nNovaCare Hospital\nMediGuide AI`;

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0b132b; color: #e2e8f0; margin: 0; padding: 24px; }
          .container { max-width: 520px; margin: 0 auto; background: #1c2541; border: 1px solid #334155; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.4); }
          .header { background: linear-gradient(135deg, #0ea5e9, #0284c7); padding: 24px; text-align: center; color: #ffffff; }
          .header h1 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.5px; }
          .header p { margin: 4px 0 0 0; font-size: 12px; opacity: 0.9; text-transform: uppercase; letter-spacing: 1px; }
          .content { padding: 32px 28px; }
          .greeting { font-size: 15px; color: #f8fafc; margin-bottom: 16px; }
          .otp-box { background: #0b132b; border: 2px dashed #0ea5e9; border-radius: 14px; padding: 20px; text-align: center; margin: 24px 0; }
          .otp-code { font-family: 'Courier New', Courier, monospace; font-size: 38px; font-weight: 800; letter-spacing: 8px; color: #38bdf8; margin: 0; }
          .otp-label { font-size: 11px; color: #94a3b8; text-transform: uppercase; letter-spacing: 1.5px; margin-top: 6px; }
          .note { font-size: 13px; color: #94a3b8; line-height: 1.6; margin-bottom: 16px; }
          .warning { background: rgba(239, 68, 68, 0.12); border-left: 4px solid #ef4444; padding: 12px 16px; border-radius: 8px; font-size: 12px; color: #fca5a5; margin-top: 20px; }
          .footer { padding: 20px; text-align: center; font-size: 11px; color: #64748b; border-top: 1px solid #334155; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>MediGuide AI</h1>
            <p>NovaCare Hospital • Clinical Security</p>
          </div>
          <div class="content">
            <div class="greeting">Hello ${safeName},</div>
            <p class="note">Your MediGuide AI password recovery code is:</p>
            <div class="otp-box">
              <div class="otp-code">${safeOtp}</div>
              <div class="otp-label">Single-Use Verification Code</div>
            </div>
            <p class="note">This code expires in <strong>10 minutes</strong>.</p>
            <div class="warning">
              If you did not request a password reset, please ignore this email.
            </div>
          </div>
          <div class="footer">
            NovaCare Hospital System • MediGuide AI Security<br>
            Automated security dispatch. Do not reply to this email.
          </div>
        </div>
      </body>
    </html>
  `;

  // ─────────────────────────────────────────────────────────────────────────────
  // OPTION 1: Resend HTTP API (via RESEND_API_KEY or EMAIL_SERVICE_API_KEY)
  // ─────────────────────────────────────────────────────────────────────────────
  const resendApiKey = (process.env.RESEND_API_KEY || process.env.EMAIL_SERVICE_API_KEY || '').trim();
  if (resendApiKey && resendApiKey !== 're_your_api_key_here') {
    const fromEmail = (process.env.EMAIL_FROM || 'MediGuide AI <onboarding@resend.dev>').trim();
    console.log(`\n======================================================`);
    console.log(`EMAIL PROVIDER: Resend`);
    console.log(`API KEY CONFIGURED: YES`);
    console.log(`SENDER CONFIGURED: YES (${fromEmail})`);
    console.log(`EMAIL REQUEST: IN PROGRESS to ${maskedTo}...`);

    try {
      const resend = new Resend(resendApiKey);
      const { data, error } = await resend.emails.send({
        from: fromEmail,
        to: [to],
        subject,
        text: plainText,
        html
      });

      if (error) {
        console.error(`EMAIL REQUEST: FAILED`);
        console.error(`PROVIDER STATUS: 400 Bad Request`);
        console.error(`PROVIDER ERROR: ${error.message}`);
        console.log(`======================================================\n`);
        return {
          success: false,
          provider: 'resend',
          error: error.message
        };
      }

      console.log(`EMAIL REQUEST: SENT`);
      console.log(`PROVIDER STATUS: 200 OK (Delivered to provider)`);
      console.log(`PROVIDER MESSAGE ID: ${data?.id}`);
      console.log(`======================================================\n`);
      return { success: true, provider: 'resend', messageId: data?.id };
    } catch (err: any) {
      console.error(`EMAIL REQUEST: FAILED`);
      console.error(`PROVIDER STATUS: 500 Exception`);
      console.error(`PROVIDER ERROR: ${err.message}`);
      console.log(`======================================================\n`);
      return {
        success: false,
        provider: 'resend',
        error: err.message
      };
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // OPTION 2: Universal SMTP Transport (Gmail App Password, SendGrid, SES)
  // ─────────────────────────────────────────────────────────────────────────────
  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpPort = Number(process.env.SMTP_PORT) || 465;
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim().replace(/\s+/g, '');
  const smtpSecure = process.env.SMTP_SECURE === 'true' || smtpPort === 465;
  const fromEmail = (process.env.EMAIL_FROM || (smtpUser ? `"NovaCare MediGuide AI" <${smtpUser}>` : '"NovaCare MediGuide AI" <security@novacarehospital.com>')).trim();

  if (smtpHost && smtpUser && smtpPass) {
    console.log(`\n======================================================`);
    console.log(`EMAIL PROVIDER: SMTP (${smtpHost}:${smtpPort})`);
    console.log(`API KEY CONFIGURED: YES (User: ${maskEmail(smtpUser)})`);
    console.log(`SENDER CONFIGURED: YES (${fromEmail})`);
    console.log(`EMAIL REQUEST: IN PROGRESS to ${maskedTo}...`);

    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpSecure,
        auth: {
          user: smtpUser,
          pass: smtpPass
        },
        tls: {
          rejectUnauthorized: process.env.SMTP_ALLOW_INVALID_CERTS !== 'true'
        }
      });

      const info = await transporter.sendMail({
        from: fromEmail,
        to,
        subject,
        text: plainText,
        html
      });

      console.log(`EMAIL REQUEST: SENT`);
      console.log(`PROVIDER STATUS: 200 OK (Accepted by mail server)`);
      console.log(`PROVIDER MESSAGE ID: ${info.messageId}`);
      console.log(`======================================================\n`);
      return { success: true, provider: 'smtp', messageId: info.messageId };
    } catch (err: any) {
      console.error(`EMAIL REQUEST: FAILED`);
      console.error(`PROVIDER STATUS: 500 SMTP Error`);
      console.error(`PROVIDER ERROR: ${err.message}`);
      console.log(`======================================================\n`);
      return {
        success: false,
        provider: 'smtp',
        error: err.message
      };
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // OPTION 3: No Live Email Provider Configured
  // ─────────────────────────────────────────────────────────────────────────────
  console.log(`\n======================================================`);
  console.log(`EMAIL PROVIDER: NONE`);
  console.log(`API KEY CONFIGURED: NO`);
  console.log(`SENDER CONFIGURED: NO`);
  console.log(`EMAIL REQUEST: FAILED`);
  console.log(`PROVIDER STATUS: NOT_CONFIGURED`);
  console.log(`PROVIDER ERROR: No RESEND_API_KEY or SMTP credentials set in server/.env`);
  console.log(`======================================================\n`);

  return {
    success: false,
    provider: 'none',
    error: 'NO EMAIL PROVIDER IS CONFIGURED in server/.env'
  };
}
