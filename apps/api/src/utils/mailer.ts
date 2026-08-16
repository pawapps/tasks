import nodemailer from 'nodemailer';
import dotenv from 'dotenv';

dotenv.config();

// If no SMTP host is configured, use a safe JSON transport that doesn't attempt network delivery (dev-friendly).
let transport: nodemailer.Transporter;
if (!process.env.SMTP_HOST || process.env.SMTP_HOST === 'smtp.example.com') {
  transport = nodemailer.createTransport({ jsonTransport: true } as any);
} else {
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 465),
    secure: true,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
}

export async function sendMail(to: string, subject: string, text: string, html?: string) {
  const from = process.env.SMTP_FROM || 'no-reply@tasktracker.local';
  try {
    const info = await transport.sendMail({ from, to, subject, text, html });
    // For jsonTransport, info.message contains email content; we still return success
    return { ok: true, info };
  } catch (err: any) {
    console.error('mail send failed', err);
    throw err;
  }
}
