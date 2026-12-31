import { it, expect, vi, afterEach } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import LeadAlerts from "./LeadAlerts";
const alertApi = vi.hoisted(() => ({
  get: vi.fn(),
  connect: vi.fn(),
  update: vi.fn(),
}));
vi.mock("../../services/installerApi", () => ({ alertApi }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("offers Telegram only when configured and permits email opt-out", async () => {
  alertApi.get
    .mockResolvedValueOnce({ data: { email: true } })
    .mockResolvedValue({ data: { email: false, telegram: true } });
  alertApi.connect.mockResolvedValue({
    data: { url: "https://t.me/gridtestbot?start=test" },
  });
  render(<LeadAlerts />);
  const email = await screen.findByRole("checkbox");
  expect(screen.queryByText("Connect Telegram")).toBeNull();
  fireEvent.click(email);
  expect(alertApi.update).toHaveBeenCalledWith({ email: false });
  await waitFor(() => expect(email).not.toBeChecked());
  fireEvent.click(screen.getByText("Connect Telegram"));
  expect(await screen.findByText("Open Telegram")).toHaveAttribute(
    "href",
    "https://t.me/gridtestbot?start=test",
  );
});
