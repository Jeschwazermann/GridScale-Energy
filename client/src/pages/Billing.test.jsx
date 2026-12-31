import { it, expect, vi, afterEach } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { ReportRequest } from "./Billing";

const post = vi.hoisted(() => vi.fn());
vi.mock("axios", () => ({ default: { create: () => ({ post }) } }));
vi.mock("../services/installerApi", () => ({}));
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.useRealTimers();
  post.mockReset();
});

async function submit() {
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "buyer@example.org" },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button"));
  });
}
it("blocks repeat submissions for five minutes including after a refresh", async () => {
  vi.useFakeTimers();
  post.mockResolvedValue({ data: { retryAfter: 300 } });
  const view = render(<ReportRequest />);
  await submit();
  expect(screen.getByText("Resend in 5:00")).toBeDisabled();
  view.unmount();
  render(<ReportRequest />);
  await submit();
  expect(post).toHaveBeenCalledTimes(1);
  act(() => vi.advanceTimersByTime(299000));
  expect(screen.getByText("Resend in 0:01")).toBeDisabled();
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByText("Resend my private link")).toBeEnabled();
});
it("uses server retry time and allows correcting a mistyped email", async () => {
  post.mockRejectedValueOnce({
    response: { status: 429, data: { retryAfter: 72 } },
  });
  render(<ReportRequest />);
  await submit();
  expect(screen.getByText("Resend in 1:12")).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "other@example.org" },
  });
  expect(screen.getByRole("button")).toBeEnabled();
});
it("keeps the button available on a failed send", async () => {
  post.mockRejectedValueOnce({ response: { status: 503 } });
  render(<ReportRequest />);
  await submit();
  expect(screen.getByRole("button")).toBeEnabled();
});
