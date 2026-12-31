import { expect, it, vi, afterEach } from "vitest";
import { deliverNext } from "../../services/fulfilment.js";
import { reportSnapshot } from "../../services/report.js";

const db = vi.hoisted(() => ({ from: vi.fn(), storage: { from: vi.fn() } }));
vi.mock("../../lib/supabase.js", () => ({ supabaseAdmin: db }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("stores a generated PDF, then reuses the same attachment after an email failure", async () => {
  vi.stubEnv("PLATFORM_ADMIN_IDS", "operator");
  const row = {
    reference: "sample",
    consumer_id: "example",
    email: "buyer@example.org",
    snapshot: reportSnapshot({
      appliances: [{ name: "Fan", power: 60, hours: 8, units: 2 }],
      gridHours: 24,
      gridTariff: 100,
      capex: 2000000,
      lifespan: 25,
    }),
  };
  db.from.mockImplementation(() => ({
    select() {
      return this;
    },
    eq() {
      return this;
    },
    not() {
      return this;
    },
    is() {
      return this;
    },
    lte() {
      return this;
    },
    order() {
      return this;
    },
    limit() {
      return this;
    },
    maybeSingle() {
      return { data: { ...row } };
    },
    update(values) {
      Object.assign(row, values);
      return this;
    },
  }));
  let stored;
  const upload = vi.fn((path, bytes) => {
    stored = bytes;
    return { data: { path } };
  });
  db.storage.from.mockReturnValue({
    upload,
    download: () => ({ data: new Blob([stored]) }),
  });
  const send = vi
    .fn()
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValueOnce({ ok: true });
  vi.stubGlobal("fetch", send);
  await expect(deliverNext()).rejects.toMatchObject({ stage: "email" });
  expect(row.pdf_path).toBe("example/sample.pdf");
  expect(row.delivered_at).toBeUndefined();
  expect(row.failure_stage).toBe("email");
  expect(row.failed_at).toBeTruthy();
  await deliverNext();
  expect(row.delivered_at).toBeTruthy();
  expect(upload).toHaveBeenCalledTimes(1);
  expect(stored.subarray(0, 5).toString()).toBe("%PDF-");
  expect(send.mock.calls[1][1].body).toEqual(send.mock.calls[0][1].body);
  expect(JSON.parse(send.mock.calls[1][1].body).attachments[0].content).toBe(
    stored.toString("base64"),
  );
});
