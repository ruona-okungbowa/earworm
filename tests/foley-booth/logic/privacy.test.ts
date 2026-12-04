import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Validates: Requirements 7.1, 7.3, 7.4, 7.5, 9.2, 12.3
const root = resolve(import.meta.dirname, "../../../apps/foley-booth/src");
const rel = (readdirSync(root, { recursive: true, encoding: "utf8" }) as string[]).map((f) =>
  f.replaceAll("\\", "/"),
);
const sources = rel
  .filter((f) => /\.(?:[cm]?[jt]s|[jt]sx)$/.test(f))
  .map((f) => ({ file: f, text: readFileSync(join(root, f), "utf8") }));

const MEDIA = /\.(?:mp3|wav|ogg|mp4|webm|mov)$/i;
const FORBIDDEN: Array<[string, RegExp]> = [
  ["fetch(", /\bfetch\s*\(/],
  ["XMLHttpRequest", /\bXMLHttpRequest\b/],
  ["localStorage", /\blocalStorage\b/],
  ["sessionStorage", /\bsessionStorage\b/],
  ["indexedDB", /\bindexedDB\b/],
  ["caches", /\bcaches\b/],
  ["document.cookie", /\bdocument\.cookie\b/],
  ["SpeechRecognition", /\b(?:webkit)?SpeechRecognition\b/],
];

describe("privacy scan of apps/foley-booth/src", () => {
  it("finds source files to scan", () => {
    expect(sources.length).toBeGreaterThan(0);
  });

  it.each(FORBIDDEN)("never uses %s", (_name, re) => {
    expect(sources.filter((s) => re.test(s.text)).map((s) => s.file)).toEqual([]);
  });

  it("contains no audio or video files and imports none", () => {
    expect(rel.filter((f) => MEDIA.test(f))).toEqual([]);
    const importRe = /(?:from|import)\s*\(?\s*["']([^"']+)["']/g;
    const imported = sources.flatMap((s) =>
      [...s.text.matchAll(importRe)]
        .map((m) => m[1] as string)
        .filter((spec) => MEDIA.test(spec.replace(/[?#].*$/, "")))
        .map((spec) => `${s.file}: ${spec}`),
    );
    expect(imported).toEqual([]);
  });

  it("keeps <video and URL.createObjectURL / revokeObjectURL out of logic/ and story/", () => {
    const re = /<video\b|\bURL\.(?:createObjectURL|revokeObjectURL)\b/;
    const allowed = (f: string) =>
      f === "runtime/picture-source.ts" || f === "runtime/export.ts" || f.startsWith("ui/");
    const hits = sources.filter((s) => re.test(s.text)).map((s) => s.file);
    expect(hits.filter((f) => !allowed(f))).toEqual([]);
    expect(hits.filter((f) => f.startsWith("logic/") || f.startsWith("story/"))).toEqual([]);
  });
});
