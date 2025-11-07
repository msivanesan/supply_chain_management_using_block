// scripts/testEmail.js
require('dotenv').config();
const nodemailer = require('nodemailer');

async function main() {
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 465),
    secure: process.env.SMTP_SECURE === 'true', // true for 465
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });

  console.log('🔄 Verifying transporter...');
  await transporter.verify();
  console.log('✅ SMTP transporter connected successfully.');

  const info = await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to: process.env.SMTP_USER, // send to yourself
    subject: '✅ Test Email from SCM App',
    text: 'Hello! This is a test email sent from your SCM backend using Gmail SMTP.',
    html: `<p>Hello 👋</p><p>This is a <b>test email</b> sent from your SCM backend using Gmail SMTP.</p>`
  });

  console.log('📤 Email sent!');
  console.log('Message ID:', info.messageId);
}

main()
  .then(() => {
    console.log('✅ Test complete');
    process.exit(0);
  })
  .catch((err) => {
    console.error('❌ Error sending mail:', err);
    process.exit(1);
  });
