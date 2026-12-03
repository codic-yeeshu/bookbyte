const buildPasswordResetEmail = ({ resetUrl }) => ({
  subject: "Reset your BookByte password",
  text: `Use this link to set a new BookByte password (valid for 30 minutes):\n\n${resetUrl}\n\nIf you didn't request this, you can safely ignore this email.`,
  html: `<p>Use this link to set a new BookByte password (valid for 30 minutes):</p><p><a href="${resetUrl}">${resetUrl}</a></p><p>If you didn't request this, you can safely ignore this email.</p>`,
});

const buildMagicLinkEmail = ({ signInUrl }) => ({
  subject: "Your BookByte sign-in link",
  text: `Click to sign in to BookByte (valid for 15 minutes):\n\n${signInUrl}\n\nIf you didn't request this, you can safely ignore this email.`,
  html: `<p>Click to sign in to BookByte (valid for 15 minutes):</p><p><a href="${signInUrl}">${signInUrl}</a></p><p>If you didn't request this, you can safely ignore this email.</p>`,
});

module.exports = {
  buildPasswordResetEmail,
  buildMagicLinkEmail,
};
