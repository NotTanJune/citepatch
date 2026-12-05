import { describe, it, expect } from "vitest";
import { normalizeDomain, isDomainMatch } from "./scoreboard.js";

describe("Scoreboard Utilities", () => {
  it("normalizes domains correctly", () => {
    expect(normalizeDomain("https://www.Example.com/path?query=1")).toBe("example.com");
    expect(normalizeDomain("sub.domain.co.uk")).toBe("sub.domain.co.uk");
    expect(normalizeDomain("http://localhost:8080")).toBe("localhost");
  });

  it("checks strict domain boundary matching", () => {
    expect(isDomainMatch("docs.example.com", "example.com")).toBe(true);
    expect(isDomainMatch("example.com", "example.com")).toBe(true);
    expect(isDomainMatch("notexample.com", "example.com")).toBe(false);
    expect(isDomainMatch("myexample.com", "example.com")).toBe(false);
  });
});
