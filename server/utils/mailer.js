// shortcut: falls back to console logging when RESEND_API_KEY is unset; configure RESEND_API_KEY + EMAIL_FROM for production email delivery.
const sendEmail = async ({ to, subject, text, html }) => {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || "BookByte <no-reply@bookbyte.app>";

  if (!apiKey) {
    console.info(`[mailer:dev] to=${to} subject="${subject}"\n${text}`);
    return { delivered: false, mode: "log" };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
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
