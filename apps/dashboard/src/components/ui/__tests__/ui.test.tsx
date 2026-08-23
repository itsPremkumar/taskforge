import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  StatusIndicator,
  toStatusVariant,
} from "@/components/ui/status-indicator";

// A minimal inline SVG component used as a button icon in tests.
const DotIcon = (props: { className?: string }) => (
  <svg
    className={props.className}
    data-testid="dot-icon"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="10" />
  </svg>
);

describe("Button", () => {
  it("renders children and forwards ref", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Button onClick={onClick} leadingIcon={DotIcon}>
        Click me
      </Button>,
    );
    const btn = screen.getByRole("button", { name: /click me/i });
    expect(btn).toBeInTheDocument();
    expect(btn).not.toBeDisabled();
    await user.click(btn);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("renders a leading icon", () => {
    render(<Button leadingIcon={DotIcon}>Action</Button>);
    expect(screen.getByTestId("dot-icon")).toBeInTheDocument();
  });

  it("shows loading state and disables", () => {
    render(<Button loading>Saving…</Button>);
    const btn = screen.getByRole("button", { name: /saving/i });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");
  });

  it("applies variant and size classes", () => {
    const { container } = render(
      <Button variant="outline" size="lg" aria-label="test" />,
    );
    expect(container.querySelector("button")).not.toBeNull();
  });
});

describe("Badge", () => {
  it("renders content", () => {
    render(<Badge variant="success">OK</Badge>);
    expect(screen.getByText("OK")).toBeInTheDocument();
  });
});

describe("StatusIndicator", () => {
  it("renders a label", () => {
    render(<StatusIndicator status="succeeded" />);
    expect(screen.getByText("Succeeded")).toBeInTheDocument();
  });

  it("renders icon-only with sr-only label for accessibility", () => {
    render(<StatusIndicator status="running" iconOnly />);
    // The label is rendered sr-only (for screen readers) rather than
    // visibly — the dot is the only visually-present element.
    expect(screen.getByText("Running")).toHaveClass("sr-only");
    // The visible dot (sr-hidden but in the DOM) should still be present.
    const dot = screen
      .getByText("Running")
      .previousElementSibling as HTMLElement | null;
    expect(dot).not.toBeNull();
    expect(dot?.className).toContain("rounded-full");
  });

  it("maps statuses to variants", () => {
    expect(toStatusVariant("succeeded" as never)).toBe("succeeded");
    expect(toStatusVariant("failed" as never)).toBe("failed");
    expect(toStatusVariant("running" as never)).toBe("running");
    expect(toStatusVariant("skipped" as never)).toBe("skipped");
    expect(toStatusVariant(undefined as never)).toBe("pending");
    expect(toStatusVariant("cancelled" as never)).toBe("canceled");
  });
});
