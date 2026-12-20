// The emails the app sends. Tables and inline styles, because many email
// programs ignore everything else. No images or links, so nothing is blocked
// and users do not learn to click links in password emails.

const APP_NAME = 'DocuMind';

const escapeHtml = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const paragraph = (text) => `<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:#4d5470;">${escapeHtml(text)}</p>`;

// preview: the grey text that inboxes show next to the subject.
function layout({ title, preview, body }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#f7f8fa;">
<div style="display:none;max-height:0;overflow:hidden;">${preview}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f8fa;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<tr><td style="padding:0 4px 20px;font-size:20px;font-weight:700;color:#5543e6;">${APP_NAME}</td></tr>
<tr><td style="padding:32px;background:#ffffff;border:1px solid #e2e5ec;border-radius:16px;">
<h1 style="margin:0 0 16px;font-size:22px;line-height:28px;color:#151827;">${title}</h1>
${body}
</td></tr>
<tr><td style="padding:20px 4px 0;font-size:12px;line-height:18px;color:#69718a;">This is an automatic message about the security of your ${APP_NAME} account.</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

// purpose: 'forgot' or 'change', see services/passwordService.js
export function codeEmail({ name, code, minutes, purpose }) {
  const forgot = purpose === 'forgot';
  const title = forgot ? 'Reset your password' : 'Confirm your new password';
  const intro = forgot
    ? `We received a request to reset your ${APP_NAME} password. Enter this code to continue:`
    : `You asked to change your ${APP_NAME} password. Enter this code to confirm it:`;
  const expires = `The code works once and expires in ${minutes} minutes.`;
  const warning = forgot
    ? 'Never share this code. If you did not ask for it, ignore this email. Your password has not changed.'
    : 'Never share this code. If you did not ask for it, someone knows your password: choose a new one with "Forgot password?" on the sign-in page.';
  return {
    subject: `${title} - ${APP_NAME}`,
    text: `Hi ${name},\n\n${intro}\n\n    ${code}\n\n${expires}\n\n${warning}\n\n${APP_NAME}\n`,
    html: layout({
      title,
      preview: expires,
      body: `${paragraph(`Hi ${name},`)}
${paragraph(intro)}
<p style="margin:0 0 16px;padding:18px 8px;background:#eef0ff;border-radius:12px;text-align:center;font-family:Consolas,Menlo,monospace;font-size:32px;line-height:36px;font-weight:700;letter-spacing:8px;color:#342b82;">${code}</p>
${paragraph(expires)}
${paragraph(warning)}`,
    }),
  };
}

export function passwordChangedEmail({ name }) {
  const title = 'Your password was changed';
  const when = `${new Date().toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' })} UTC`;
  const intro = `The password of your ${APP_NAME} account was changed on ${when}. Other devices were signed out.`;
  const warning =
    'If this was you, there is nothing to do. If not, choose a new password now with "Forgot password?" on the sign-in page, and check that nobody else can read your email.';
  return {
    subject: `${title} - ${APP_NAME}`,
    text: `Hi ${name},\n\n${intro}\n\n${warning}\n\n${APP_NAME}\n`,
    html: layout({ title, preview: 'If this was not you, act now.', body: [`Hi ${name},`, intro, warning].map(paragraph).join('\n') }),
  };
}
