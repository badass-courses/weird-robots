import { expect, it } from "@effect/vitest";

import { readWikiPage } from "../scripts/wiki.ts";

const page = (privacy: string) =>
  readWikiPage([
    "bench.svx",
    `---\ntitle: Bench\nprivacy: "${privacy}"\n---\nTest the linkage.`,
  ]);

it("rejects a private note before rendering it as a public page", () => {
  expect(page("public").path).toBe("/bench");
  expect(() => page("private")).toThrow(/privacy/u);
  expect(() => page("internal")).toThrow(/privacy/u);
});
