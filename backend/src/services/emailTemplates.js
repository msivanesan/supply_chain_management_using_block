// src/services/emailTemplates.js
const APP_URL = process.env.APP_URL || 'http://localhost:3000';

function verificationEmail({ username, token }) {
  const url = `${APP_URL}/verify-email?token=${encodeURIComponent(token)}`;
  const subject = 'Verify your SCM account';
  const html = `
    <p>Hi ${escapeHtml(username)},</p>
    <p>Thanks for registering. Please verify your email by clicking the link below:</p>
    <p><a href="${url}">Verify email</a></p>
    <p>If the link doesn't work, copy-paste: ${url}</p>
  `;
  const text = `Hi ${username},\nVerify your email: ${url}`;
  return { subject, html, text };
}

function passwordResetEmail({ username, token }) {
  const url = `${APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
  const subject = 'Reset your SCM password';
  const html = `
    <p>Hi ${escapeHtml(username)},</p>
    <p>Use the link below to reset your password (expires in 1 hour):</p>
    <p><a href="${url}">Reset password</a></p>
  `;
  const text = `Hi ${username}, reset your password: ${url}`;
  return { subject, html, text };
}

function assignmentNotification({ username, product }) {
  const subject = `Product #${product.productId} assigned to you`;
  const html = `
    <p>Hi ${escapeHtml(username)},</p>
    <p>Product <strong>#${product.productId}</strong> has been assigned to you by ${escapeHtml(product.from || 'a user')}.</p>
    <p>Product name: ${escapeHtml(product.metadataSnapshot?.name || '(no name)')}</p>
  `;
  const text = `Product #${product.productId} assigned to you. Name: ${product.metadataSnapshot?.name || '(no name)'}`;
  return { subject, html, text };
}

function confirmNotification({ username, product }) {
  const subject = `Product #${product.productId} transfer confirmed`;
  const html = `
    <p>Hi ${escapeHtml(username)},</p>
    <p>The transfer of product <strong>#${product.productId}</strong> was confirmed.</p>
  `;
  const text = `Transfer of product #${product.productId} was confirmed.`;
  return { subject, html, text };
}

// very small escape helper
function escapeHtml(s = '') {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

module.exports = {
  verificationEmail,
  passwordResetEmail,
  assignmentNotification,
  confirmNotification
};
