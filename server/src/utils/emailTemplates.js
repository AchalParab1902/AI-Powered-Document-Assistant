// The emails the app sends. Tables and inline styles, because many email
// programs ignore everything else. No images or links, so nothing is blocked
// and users do not learn to click links in password emails.

const APP_NAME = 'DocuMind';

const escapeHtml = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const paragraph = (text) => `<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:#4d5470;">${escapeHtml(text)}</p>`;

// preview: the grey text that inboxes show next to the subject.
function layout({ title, preview, body, footer = `This is an automatic message about the security of your ${APP_NAME} account.` }) {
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
<tr><td style="padding:20px 4px 0;font-size:12px;line-height:18px;color:#69718a;">${footer}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

const CODE_TEXTS = {
  forgot: {
    title: 'Reset your password',
    intro: `We received a request to reset your ${APP_NAME} password. Enter this code to continue:`,
    warning: 'Never share this code. If you did not ask for it, ignore this email. Your password has not changed.',
  },
  change: {
    title: 'Confirm your new password',
    intro: `You asked to change your ${APP_NAME} password. Enter this code to confirm it:`,
    warning: 'Never share this code. If you did not ask for it, someone knows your password: choose a new one with "Forgot password?" on the sign-in page.',
  },
  email: {
    title: 'Confirm your new email address',
    intro: `You asked to use this address for your ${APP_NAME} account. Enter this code to confirm it:`,
    warning: 'Never share this code. If you did not ask for it, ignore this email. Nothing happens without the code.',
  },
};

// purpose: a key of CODE_TEXTS, see passwordService.js and emailChangeService.js
export function codeEmail({ name, code, minutes, purpose }) {
  const { title, intro, warning } = CODE_TEXTS[purpose];
  const expires = `The code works once and expires in ${minutes} minutes.`;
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

// An email that consists only of paragraphs.
const plainEmail = ({ name, title, preview, paragraphs, footer }) => ({
  subject: `${title} - ${APP_NAME}`,
  text: `${[`Hi ${name},`, ...paragraphs, footer, APP_NAME].filter(Boolean).join('\n\n')}\n`,
  html: layout({ title, preview, footer, body: [`Hi ${name},`, ...paragraphs].map(paragraph).join('\n') }),
});

const now = () => `${new Date().toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' })} UTC`;
const ACT_NOW = 'If this was not you, act now.';

export const passwordChangedEmail = ({ name }) =>
  plainEmail({
    name,
    title: 'Your password was changed',
    preview: ACT_NOW,
    paragraphs: [
      `The password of your ${APP_NAME} account was changed on ${now()}. Other devices were signed out.`,
      'If this was you, there is nothing to do. If not, choose a new password now with "Forgot password?" on the sign-in page, and check that nobody else can read your email.',
    ],
  });

// Goes to the old address, which can no longer be used to reset the password.
export const emailChangedEmail = ({ name }) =>
  plainEmail({
    name,
    title: 'Your email address was changed',
    preview: ACT_NOW,
    paragraphs: [
      `The email address of your ${APP_NAME} account was changed on ${now()}. You can no longer sign in with this one.`,
      `If this was you, there is nothing to do. If not, someone knows your password. Contact the person who runs ${APP_NAME} right away, and change this password everywhere else you use it.`,
    ],
  });

export const securityAlertsOffEmail = ({ name }) =>
  plainEmail({
    name,
    title: 'Security alerts were turned off',
    preview: ACT_NOW,
    paragraphs: [
      `The security alerts of your ${APP_NAME} account were turned off on ${now()}. You will no longer get an email when your password changes.`,
      'If this was not you, choose a new password now with "Forgot password?" on the sign-in page.',
    ],
  });

export const accountDeletedEmail = ({ name }) =>
  plainEmail({
    name,
    title: 'Your account was deleted',
    preview: 'Your documents and conversations are gone.',
    paragraphs: [`Your ${APP_NAME} account was deleted on ${now()}, with all its documents and conversations. This cannot be undone.`],
  });

// A notification from the app, for users who also want them by email.
export const noticeEmail = ({ name, title, message }) =>
  plainEmail({
    name,
    title,
    preview: 'Open the app to see more.',
    paragraphs: [message],
    footer: `You get this email because email notifications are on. You can turn them off in the settings of ${APP_NAME}.`,
  });
