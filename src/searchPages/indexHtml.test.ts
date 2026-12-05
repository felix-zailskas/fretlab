import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { renderHead } from "./renderHead";

const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
const llms = readFileSync(new URL("../../public/llms.txt", import.meta.url), "utf8");

// Normalise whitespace so Prettier's line wrapping doesn't matter.
const flat = (s: string) => s.replace(/\s+/g, " ").replace(/ \/>/g, "/>").trim();

describe("index.html", () => {
  it("keeps its home tags in sync with renderHead(null)", () => {
    const block = /<!--app-head-->([\s\S]*?)<!--\/app-head-->/.exec(html)![1];
    expect(flat(block)).toBe(flat(renderHead(null)));
  });

  it("describes the app as one entity with its features in structured data", () => {
    const json = JSON.parse(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)![1],
    );
    expect(json.name).toBe("Fretlab Studio");
    expect(json.alternateName).toBe("Fretlab");
    expect(json.featureList.length).toBeGreaterThanOrEqual(8);
    expect(json.sameAs).toContain("https://github.com/felix-zailskas/fretlab");
    expect(html).toContain('<meta property="og:site_name" content="Fretlab Studio" />');
  });
});

describe("llms.txt", () => {
  it("names the app, says what sets it apart and links the topic pages", () => {
    expect(llms.startsWith("# Fretlab Studio")).toBe(true);
    expect(llms).toMatch(/not affiliated/i);
    expect(llms).toContain("https://fretlab.studio/scales/minor-pentatonic/all-shapes");
  });
});
