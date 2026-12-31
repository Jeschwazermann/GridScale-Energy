import { it, expect, vi, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import VerificationPage from "./VerificationPage";

const api = vi.hoisted(() => ({
  status: vi.fn(),
  queue: vi.fn(),
  review: vi.fn(),
}));
vi.mock("../../services/installerApi", () => ({ verificationApi: api }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
function mount(data) {
  api.status.mockResolvedValue({ data });
  render(
    <MemoryRouter>
      <VerificationPage />
    </MemoryRouter>,
  );
}
it("lets applicants select statewide or local service and hides reviewer controls", async () => {
  mount({ verification: "draft", reviewer: false });
  fireEvent.change(await screen.findByLabelText("Service state"), {
    target: { value: "Lagos" },
  });
  expect(screen.getByRole("option", { name: "Ikeja" })).toBeVisible();
  expect(screen.queryByText("Review queue")).toBeNull();
  expect(api.queue).not.toHaveBeenCalled();
});
it("shows requested changes and allows correcting a submission", async () => {
  mount({
    verification: "changes_requested",
    latest: { details: { business: "Sun" }, feedback: "Confirm expiry" },
  });
  expect(await screen.findByText("Confirm expiry")).toBeVisible();
  expect(screen.getByLabelText("Business or trading name")).toHaveValue("Sun");
});
it("separates a pending applicant from the reviewer queue", async () => {
  api.queue.mockResolvedValue({ data: [] });
  mount({ verification: "submitted", reviewer: true });
  expect(
    await screen.findByText("No applications in this queue."),
  ).toBeVisible();
  expect(screen.queryByText("Submit application")).toBeNull();
});
