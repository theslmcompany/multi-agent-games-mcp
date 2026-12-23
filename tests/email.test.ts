import { afterEach, describe, expect, it, vi } from "vitest";
import { sendEmail } from "../src/email.js";

const config = { apiKey: "re_test", from: "Games <hello@example.com>" };
const email = { to: "a@b.co", subject: "Verify", intro: "Confirm it.", action: "Verify", url: "https://x.test/v?a=1&b=2" };

describe("sendEmail", () => {
  afterEach(() => void vi.unstubAllGlobals());

  it("posts the message to Resend with the key", async () => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response("{}"));
    vi.stubGlobal("fetch", fetch);
    await sendEmail(config, email);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers).toMatchObject({ authorization: "Bearer re_test" });
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ from: config.from, to: "a@b.co", subject: "Verify" });
    expect(body.text).toContain(email.url);
    expect(body.html).toContain('href="https://x.test/v?a=1&amp;b=2"');
  });

  it("raises when Resend refuses", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("domain not verified", { status: 403 })));
    await expect(sendEmail(config, email)).rejects.toThrow("Resend 403: domain not verified");
  });
});
