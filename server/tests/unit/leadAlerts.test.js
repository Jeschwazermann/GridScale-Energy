import { it, expect, vi, afterEach } from "vitest";
import { notify } from "../../services/leadAlerts.js";
import { mail } from "../../services/fulfilment.js";
vi.mock("../../services/fulfilment.js", () => ({ mail: vi.fn() }));
vi.mock("../../lib/supabase.js", () => ({ supabaseAdmin: {} }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
it("only sends to eligible recipients, with an opaque email deduplication key", async () => {
  vi.stubEnv("CLIENT_URL", "https://gridscale.example");
  const job = {
    id: "row-1",
    channel: "email",
    phone: "SECRET",
    name: "SECRET",
  };
  expect(await notify(job, null)).toBe("skipped");
  expect(mail).not.toHaveBeenCalled();
  expect(await notify(job, { email: "admin@example.org" })).toBe("sent");
  expect(mail).toHaveBeenCalledWith(
    "admin@example.org",
    expect.any(String),
    expect.stringContaining("/installer/leads"),
    "lead-row-1",
  );
  expect(JSON.stringify(mail.mock.calls)).not.toContain("SECRET");
});
it("sends Telegram messages without customer data and rejects provider errors", async () => {
  vi.stubEnv("CLIENT_URL", "https://gridscale.example");
  vi.stubEnv("TELEGRAM_BOT_NAME", "test");
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "fake");
  vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "x".repeat(32));
  const send = vi
    .fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true }) })
    .mockResolvedValueOnce({ ok: false });
  vi.stubGlobal("fetch", send);
  const job = { channel: "telegram", name: "SECRET" };
  await notify(job, { chat: "100" });
  expect(send.mock.calls[0][1].body).not.toContain("SECRET");
  await expect(notify(job, { chat: "100" })).rejects.toThrow();
});
