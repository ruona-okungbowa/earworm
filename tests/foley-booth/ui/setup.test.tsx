// **Validates: Requirements 4.1, 4.2, 4.4, 4.5**
import { act, createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "foley-booth/ui";
import { render, unmount } from "../../helpers/react";

const PRIVACY =
  "Sound is analysed on this device. Nothing is recorded or sent.";

let getUserMedia: ReturnType<typeof vi.fn>;

beforeEach(() => {
  getUserMedia = vi.fn(async () => {
    throw new DOMException("denied", "NotAllowedError");
  });
  vi.spyOn(navigator.mediaDevices, "getUserMedia").mockImplementation(
    getUserMedia as never,
  );
});

afterEach(async () => {
  await unmount();
  vi.restoreAllMocks();
});

const button = (host: HTMLElement, name: string) => {
  const b = [...host.querySelectorAll("button")].find(
    (x) => x.textContent === name,
  );
  if (!b) throw new Error(`no button "${name}"`);
  return b;
};

const click = (el: HTMLElement) =>
  act(async () => {
    el.click();
  });

describe("Setup", () => {
  it("shows the privacy text before any browser prompt", async () => {
    const host = await render(createElement(App));
    await click(button(host, "Use microphone"));

    expect(host.textContent).toContain(PRIVACY);
    expect(getUserMedia).not.toHaveBeenCalled();

    await click(button(host, "Continue"));
    expect(getUserMedia).toHaveBeenCalled();
  });

  it("falls back to Tap_Mode with a friendly status line and no alert when permission is denied", async () => {
    const host = await render(createElement(App));
    await click(button(host, "Use microphone"));
    await click(button(host, "Continue"));

    await vi.waitFor(() =>
      expect(host.querySelector('[role="status"]')?.textContent).toMatch(
        /Use Space or tap/,
      ),
    );
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(host.querySelector('[data-testid="mic-level"]')).toBeNull(); // MicCheck never mounted
  });

  it('"Use Space or tap" reaches the Booth without any microphone call', async () => {
    const host = await render(createElement(App));
    await click(button(host, "Use Space or tap"));

    expect(button(host, "Record armed layer")).toBeTruthy();
    expect(host.textContent).not.toContain(PRIVACY);
    expect(getUserMedia).not.toHaveBeenCalled();
  });
});
