import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { CustomerComparisons } from "./QuoteComparisons";
vi.mock("../services/installerApi", () => ({ bidApi: {} }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function mount(row) {
  const api = {
    post: vi.fn().mockResolvedValue({
      data: {
        requests: [
          {
            id: "r",
            state: "Lagos",
            lga: "Ikeja",
            closes: "2027-01-01",
            ...row,
          },
        ],
      },
    }),
  };
  render(<CustomerComparisons canCreate={false} api={api} token="private" />);
  return api;
}
it("keeps checkout hidden until at least two offers arrive", async () => {
  mount({ count: 1 });
  expect(await screen.findByText(/Waiting for two/)).toBeVisible();
  expect(screen.queryByText(/₦1,000/)).toBeNull();
});
it("asks the API for checkout only after customer action", async () => {
  const api = mount({ count: 2 });
  fireEvent.click(await screen.findByText(/Compare quotes · ₦1,000/));
  await waitFor(() =>
    expect(api.post).toHaveBeenLastCalledWith(
      "/api/billing/comparisons/customer",
      { token: "private", action: "checkout", id: "r" },
    ),
  );
});
it("requires consent to select an installer", async () => {
  const api = mount({
    count: 2,
    paid: true,
    options: ["Alpha", "Beta"].map((id) => ({
      id,
      business: id,
      offer: { price: 5000000 },
    })),
  });
  vi.spyOn(window, "confirm")
    .mockReturnValueOnce(false)
    .mockReturnValueOnce(true);
  const [first, second] = await screen.findAllByText("Choose installer");
  fireEvent.click(first);
  expect(api.post).toHaveBeenCalledTimes(1);
  fireEvent.click(second);
  await waitFor(() =>
    expect(api.post).toHaveBeenLastCalledWith(
      "/api/billing/comparisons/customer",
      {
        token: "private",
        action: "select",
        selection: "Beta",
        id: "r",
        consent: true,
      },
    ),
  );
});
