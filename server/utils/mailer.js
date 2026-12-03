const env = require("../config/env");

// shortcut: falls back to console logging when RESEND_API_KEY is unset; configure RESEND_API_KEY + EMAIL_FROM for production email delivery.
const sendEmail = async ({ to, subject, text, html }) => {
  const { resendApiKey, from } = env.mailer;

  if (!resendApiKey) {
    console.info(`[mailer:dev] to=${to} subject="${subject}"\n${text}`);
    return { delivered: false, mode: "log" };
  }

  const res = await fetch(env.resendApiUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to: [to], subject, text, html }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Email delivery failed (${res.status}): ${body.slice(0, 200)}`);
  }

  return { delivered: true, mode: "resend" };
};

module.exports = { sendEmail };
