/** Transactional email through Resend's HTTP API. */
export interface EmailConfig {
  apiKey: string;
  from: string;
}

export interface Email {
  to: string;
  subject: string;
  /** One line saying what the link does. */
  intro: string;
  action: string;
  url: string;
}

// Nothing a user typed goes into the body: anyone can sign up with anyone's address.
export async function sendEmail(config: EmailConfig, { to, subject, intro, action, url }: Email): Promise<void> {
  const href = url.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  const ignore = "If you did not ask for this, ignore this email.";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${config.apiKey}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: config.from,
      to,
      subject,
      text: `${intro}\n\n${url}\n\n${ignore}`,
      html: `<p>${intro}</p><p><a href="${href}">${action}</a></p><p>${ignore}</p>`,
    }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}
