import { it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import axios from "axios";
import ProposalPage from "./ProposalPage";
vi.mock("axios", () => ({ default: { post: vi.fn() } }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("accepts an alternative and replaces the controls with the recorded decision", async () => {
  const data = {
    revision: 2,
    expires: "2027-01-01",
    options: ["Standard", "Plus"].map((name) => ({
      name,
      items: [],
      subtotal: 200,
      vat: 15,
      total: 215,
    })),
  };
  axios.post.mockResolvedValueOnce({ data }).mockResolvedValueOnce({
    data: { ...data, selected: 1, decision: "accepted" },
  });
  vi.spyOn(window, "confirm").mockReturnValue(true);
  render(
    <MemoryRouter initialEntries={["/proposal#private"]}>
      <ProposalPage />
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByText("Accept Plus"));
  expect(
    await screen.findByText(/Your response has been recorded/),
  ).toBeVisible();
  expect(axios.post).toHaveBeenLastCalledWith(
    "/api/proposals/view",
    { token: "private", decision: "accepted", selected: 1, response: "" },
    expect.anything(),
  );
  expect(screen.queryByText("Decline")).toBeNull();
});
