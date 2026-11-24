type ResendConfig = { apiKey: string; from: string; apiUrl: string };

const RESEND_API_URL = "https://api.resend.com";

/**
 * Returns the Resend configuration, or null when email is not configured.
 * Features that need email (verification, password reset, magic links)
 * are only enabled when this is non-null.
 */
export function getResendConfig(
  apiKey: string | undefined,
  from: string | undefined,
  apiUrl: string | undefined,
): ResendConfig | null {
  return apiKey && from
    ? { apiKey, from, apiUrl: (apiUrl ?? RESEND_API_URL).replace(/\/$/, "") }
    : null;
}

export async function sendEmail(
  config: ResendConfig,
  message: { to: string; subject: string; text: string; html?: string },
) {
  const response = await fetch(`${config.apiUrl}/emails`, {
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
      ...(message.html ? { html: message.html } : {}),
    }),
  });
  if (!response.ok) {
    // Resend error bodies can echo request data; keep logs to the status.
    throw new Error(`Could not send email (Resend status ${response.status})`);
  }
}
