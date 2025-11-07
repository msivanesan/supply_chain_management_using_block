// src/services/mailer.js
const nodemailer = require('nodemailer');
require('dotenv').config();

const {
  SMTP_HOST,
  SMTP_PORT,
  SMTP_SECURE,
  SMTP_USER,
  SMTP_PASS,
  EMAIL_FROM
} = process.env;

if (!SMTP_HOST || !SMTP_PORT) {
  console.warn('Warning: SMTP not configured (SMTP_HOST/SMTP_PORT missing). Emails will fail if attempted.');
}

const transporter = nodemailer.createTransport({
  host: SMTP_HOST,
  port: Number(SMTP_PORT || 587),
  secure: SMTP_SECURE === 'true' || SMTP_SECURE === '1', // true for 465
  auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
  tls: { rejectUnauthorized: false } // allow self-signed in dev; remove if not needed
});

// verify transporter on startup (non-blocking)
transporter.verify().then(() => {
  console.log('✅ SMTP transporter ready');
}).catch((err) => {
  console.warn('⚠️ SMTP transporter verification failed:', err.message || err);
});

async function sendMail({ to, subject, text, html, from = EMAIL_FROM }) {
  if (!to) throw new Error('Missing "to" address');
  const info = await transporter.sendMail({ from, to, subject, text, html });
  // nodemailer returns messageId/info; you can log it
  return info;
}

module.exports = { sendMail, transporter };
