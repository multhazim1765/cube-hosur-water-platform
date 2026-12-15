import nodemailer, { type Transporter } from "nodemailer";

/**
 * Outgoing email for invitations and password resets.
 * Configure SMTP_URL, or SMTP_HOST (+ SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD), and MAIL_FROM.
 */
let transport: Transporter | undefined;

export function mailConfigured() {
  return Boolean((process.env.SMTP_URL || process.env.SMTP_HOST) && process.env.MAIL_FROM);
}

function transporter() {
  if (transport) return transport;
  if (process.env.SMTP_URL) {
    transport = nodemailer.createTransport(process.env.SMTP_URL);
  } else {
    const port = Number(process.env.SMTP_PORT || 587);
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "1" : port === 465,
      requireTLS: port === 587,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD || "" } : undefined,
    });
  }
  return transport;
}

export async function sendMail(to: string, subject: string, text: string) {
  if (!mailConfigured()) throw new Error("Email is not configured.");
  await transporter().sendMail({ from: process.env.MAIL_FROM, to, subject, text });
}

/** Checks the SMTP connection and credentials without sending any email. */
export async function verifyMail() {
  if (!mailConfigured()) throw new Error("Email is not configured.");
  await transporter().verify();
}
