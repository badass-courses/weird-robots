import { expect, it } from "@effect/vitest";

import { notebookText, setupNotebook } from "../src/features/bench-notebook.js";

const fixture = (slug: string) => {
  const root = document.createElement("details");
  root.dataset.session = slug;
  const done = document.createElement("input");
  done.type = "checkbox";
  const note = document.createElement("textarea");
  const summary = document.createElement("summary");
  root.append(
    summary,
    ...Array.from({ length: 6 }, () => document.createElement("a")),
    done,
    note,
    document.createElement("output")
  );
  document.body.append(root);
  const dispose = setupNotebook(root);

  const cleanup = () => {
    dispose();
    root.remove();
  };

  return { done, note, summary, cleanup, root };
};

it("keeps the observation with its session and allows undo", () => {
  localStorage.clear();
  const one = fixture("four-bar-linkage");
  one.note.value = "loosened pin";
  one.note.dispatchEvent(new Event("input"));
  one.done.click();
  one.cleanup();
  const two = fixture("hand-driven-eye");
  expect(two.note.value).toBe("");
  expect(two.done.checked).toBe(false);
  expect(two.summary.textContent).toContain("1 of 6");
  two.cleanup();
  const again = fixture("four-bar-linkage");
  expect(again.note.value).toBe("loosened pin");
  expect(again.done.checked).toBe(true);
  expect(again.root.open).toBe(true);
  expect(notebookText(localStorage)).toContain(
    "1.1 Paper eyebrow — done\n\nloosened pin"
  );
  localStorage.setItem("joel-build:eye:v1:four-bar-linkage:note", "second tab");
  window.dispatchEvent(
    new StorageEvent("storage", {
      key: "joel-build:eye:v1:four-bar-linkage:note",
    })
  );
  expect(again.note.value).toBe("second tab");
  again.done.click();
  expect(again.summary.textContent).toContain("0 of 6");
  again.cleanup();
  localStorage.clear();
});
