import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AccessBanner from "../components/installer/AccessBanner";
import { useWorkspaceAccess } from "./useWorkspaceAccess";

const fetchWorkspace = vi.hoisted(() => vi.fn());
vi.mock("../services/installerApi", () => ({ fetchWorkspace }));
function Portal() {
  const access = useWorkspaceAccess("owner");
  return (
    <>
      <AccessBanner access={access} />
      <button disabled={access.readOnly}>Save</button>
    </>
  );
}
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it("uses server time for trial days and restores tools after payment on focus", async () => {
  const serverTime = Date.parse("2026-01-01T00:00:00Z");
  fetchWorkspace
    .mockResolvedValueOnce({
      data: { serverTime, plan: "trial", expires: "2026-01-02T00:01:00Z" },
    })
    .mockResolvedValueOnce({
      data: { serverTime, plan: "inactive", expires: null },
    })
    .mockResolvedValueOnce({
      data: { serverTime, plan: "solo", expires: "2026-02-01" },
    });
  render(
    <MemoryRouter>
      <Portal />
    </MemoryRouter>,
  );
  expect(await screen.findByText(/2 days remaining/)).toBeVisible();
  fireEvent.focus(window);
  expect(await screen.findByText(/Read-only workspace/)).toBeVisible();
  expect(screen.getByText("Save")).toBeDisabled();
  fireEvent.focus(window);
  await waitFor(() => expect(screen.getByText("Save")).toBeEnabled());
  expect(screen.queryByText(/Read-only workspace/)).toBeNull();
});
it("keeps edits disabled when access cannot be checked", async () => {
  fetchWorkspace.mockRejectedValue(new Error("offline"));
  render(
    <MemoryRouter>
      <Portal />
    </MemoryRouter>,
  );
  expect(await screen.findByText(/Access check unavailable/)).toBeVisible();
  expect(screen.getByText("Save")).toBeDisabled();
});
