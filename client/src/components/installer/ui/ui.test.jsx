import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Button, Input, Select, Tabs, ErrorState } from "./index";

afterEach(cleanup);

it("associates fields with labels and validation feedback", () => {
  render(
    <>
      <Input label="Power" error="Enter watts" />
      <Select label="Supply" hint="Choose a source">
        <option>Grid</option>
      </Select>
    </>,
  );
  expect(screen.getByLabelText("Power")).toBeInvalid();
  expect(screen.getByLabelText("Power")).toHaveAccessibleDescription(
    "Enter watts",
  );
  expect(screen.getByRole("combobox")).toHaveAccessibleDescription(
    "Choose a source",
  );
});

it("keeps retry and ordinary actions from submitting forms", () => {
  const retry = vi.fn();
  render(
    <form>
      <Button>Cancel</Button>
      <ErrorState onRetry={retry}>Failed</ErrorState>
    </form>,
  );
  expect(screen.getByText("Cancel")).toHaveAttribute("type", "button");
  fireEvent.click(screen.getByText("Retry"));
  expect(retry).toHaveBeenCalledOnce();
});

it("wraps focus and selection together on left arrow", () => {
  function Example() {
    const [value, setValue] = useState("a");
    return (
      <Tabs
        label="Customer"
        value={value}
        onChange={setValue}
        items={[
          { id: "a", label: "Profile", content: "Details" },
          { id: "b", label: "Quotes", content: "Prices" },
        ]}
      />
    );
  }
  render(<Example />);
  fireEvent.keyDown(screen.getByRole("tab", { selected: true }), {
    key: "ArrowLeft",
  });
  expect(screen.getByRole("tab", { selected: true })).toHaveFocus();
  expect(screen.getByRole("tabpanel")).toHaveTextContent("Prices");
});
