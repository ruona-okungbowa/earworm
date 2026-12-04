import { describe, expect, it } from "vitest";
import { formatTimecode } from "foley-booth/logic";

describe("formatTimecode", () => {
  // Validates: Requirements 14.2
  it("formats mm:ss.mmm", () => {
    expect(formatTimecode(0)).toBe("00:00.000");
    expect(formatTimecode(8000)).toBe("00:08.000");
    expect(formatTimecode(61234.9)).toBe("01:01.234");
  });
  it("shows count-in and bad values as zero", () => {
    expect(formatTimecode(-500)).toBe("00:00.000");
    expect(formatTimecode(NaN)).toBe("00:00.000");
  });
});
