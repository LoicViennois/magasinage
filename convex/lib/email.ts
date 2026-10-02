type ResendConfig = { apiKey: string; from: string };

/**
 * Returns the Resend configuration, or null when email is not configured.
 * Features that need email (verification, password reset, magic links)
 * are only enabled when this is non-null.
 */
export function getResendConfig(
  apiKey: string | undefined,
  from: string | undefined,
): ResendConfig | null {
  return apiKey && from ? { apiKey, from } : null;
}

export async function sendEmail(
  config: ResendConfig,
  message: { to: string; subject: string; text: string },
) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: config.from,
      to: [message.to],
      subject: message.subject,
      text: message.text,
    }),
  });
  if (!response.ok) {
    // Resend error bodies can echo request data; keep logs to the status.
    throw new Error(`Could not send email (Resend status ${response.status})`);
  }
}
