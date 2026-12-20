// Sends one real email with the settings in .env, to confirm that they work.
// Run with: npm run email:ping                    (to the sender's own address)
//       or: npm run email:ping -- you@example.com
import env from '../src/config/env.js';
import { getEmailProvider, sendEmail } from '../src/services/emailService.js';
import { codeEmail } from '../src/utils/emailTemplates.js';

const provider = getEmailProvider();
if (!provider) {
  console.log('Email is not set up. Fill in SMTP_USER and SMTP_PASS in server/.env, see server/.env.example.');
  process.exit(1);
}

const to = process.argv[2] || env.emailFrom;
console.log(`Sending a test email with ${provider} to ${to}...`);
try {
  await sendEmail({ to, ...codeEmail({ name: 'Test', code: '123456', minutes: 10, purpose: 'forgot' }), subject: 'Test email - DocuMind' });
  console.log('Sent. Check the inbox, and the spam folder if it is not there. The code in it is only an example.');
} catch (err) {
  if (err.cause?.code === 'EAUTH') {
    console.log('The email account refused the login. For Gmail, SMTP_PASS must be an app password, not your normal one:');
    console.log('https://myaccount.google.com/apppasswords (needs 2-Step Verification)');
  }
  process.exit(1);
}
