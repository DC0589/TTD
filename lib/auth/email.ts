import "server-only";

import nodemailer from "nodemailer";

type MailConfig = {
  host: string;
  port: number;
  user: string;
  password: string;
  from: string;
};

function getMailConfig(): MailConfig | null {
  const port = Number(process.env.SMTP_PORT);
  const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASSWORD: password, SMTP_FROM: from } = process.env;
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !user || !password || !from) {
    return null;
  }

  return { host, port, user, password, from };
}

export function isEmailDeliveryConfigured() {
  return getMailConfig() !== null;
}

function getApplicationUrl(path: string, token: string) {
  const baseUrl = process.env.APP_BASE_URL;
  if (!baseUrl) throw new Error("APP_BASE_URL is not configured.");

  const url = new URL(path, baseUrl);
  url.searchParams.set("token", token);
  return url.toString();
}

async function sendEmail(to: string, subject: string, text: string) {
  const config = getMailConfig();
  if (!config) throw new Error("SMTP settings are incomplete.");

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    requireTLS: config.port !== 465,
    auth: { user: config.user, pass: config.password },
  });

  try {
    await transporter.sendMail({
      from: config.from,
      to,
      subject,
      text,
    });
  } finally {
    transporter.close();
  }
}

export async function sendVerificationEmail(email: string, token: string) {
  const link = getApplicationUrl("/auth/verify", token);
  await sendEmail(
    email,
    "Verify your Darshan Desk email",
    `Open this link to verify your email address. The link expires in 24 hours:\n\n${link}\n\nIf you did not create this account, you can ignore this email.`,
  );
}

export async function sendPasswordResetEmail(email: string, token: string) {
  const link = getApplicationUrl("/auth/reset-password", token);
  await sendEmail(
    email,
    "Reset your Darshan Desk password",
    `Open this link to choose a new password. The link expires in 1 hour:\n\n${link}\n\nIf you did not request a password reset, you can ignore this email.`,
  );
}
