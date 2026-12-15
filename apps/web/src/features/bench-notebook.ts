import { Mount } from "@effect/ui";
import type { Html } from "@effect/ui/html";
import { Effect } from "effect";

import type { PlayerMessage } from "./video-player-effect-ui.js";

const course = "/projects/eyeball";

const sessions = [
  ["four-bar-linkage", "1.1 Paper eyebrow"],
  ["hand-driven-eye", "1.2 Steer the eye"],
  ["blinking-lid", "1.3 Blink"],
  ["first-servo", "2.1 First servo"],
  ["alpha-1-teardown", "2.2 Four motors"],
  ["fix-one-flaw", "2.3 Fix one flaw"],
] as const;

const fieldKey = (slug: string, field: string) =>
  `joel-build:eye:v1:${slug}:${field}`;

export const notebookKeys = sessions.flatMap(([slug]) => [
  fieldKey(slug, "note"),
  fieldKey(slug, "done"),
]);

const updateLinks = (root: HTMLElement, storage: Storage) => {
  const links = root.querySelectorAll("a");
  let count = 0;

  for (const [index, [slug, title]] of sessions.entries()) {
    const done = storage.getItem(fieldKey(slug, "done")) === "yes";
    links.item(index).textContent = done ? `✓ ${title}` : title;

    if (done) {
      count += 1;
    }
  }

  const summary = root.querySelector("summary");

  if (summary) {
    summary.textContent = `Bench notebook · ${count} of ${sessions.length} complete`;
  }
};

export const notebookText = (storage: Storage) =>
  sessions
    .map(([slug, title]) => {
      const done = storage.getItem(fieldKey(slug, "done")) === "yes";
      const note = storage.getItem(fieldKey(slug, "note")) ?? "";

      return `## ${title} — ${done ? "done" : "open"}\n\n${note}\n`;
    })
    .join("\n");

const download = (root: HTMLElement, storage: Storage) => {
  const file = new Blob([notebookText(storage)], { type: "text/markdown" });
  const link = root.ownerDocument.createElement("a");
  link.download = "eyeball-notes.md";
  link.href = URL.createObjectURL(file);
  link.click();
  Effect.runFork(
    Effect.sleep("1 second").pipe(
      Effect.andThen(
        Effect.sync(() => {
          URL.revokeObjectURL(link.href);
        })
      )
    )
  );
};

export const setupNotebook = (root: HTMLElement) => {
  const status = root.querySelector("output");
  const note = root.querySelector("textarea");
  const done = root.querySelector("input");
  const slug = root.dataset.session ?? "";
  const controller = new AbortController();
  const options = { signal: controller.signal };

  const offline = () => {
    if (status) {
      status.textContent =
        "Browser storage unavailable. Copy your note before leaving.";
    }
  };

  root.hidden = false;

  try {
    const storage =
      root.ownerDocument.defaultView?.localStorage ?? globalThis.localStorage;

    const sync = () => {
      updateLinks(root, storage);

      if (note && done) {
        note.value = storage.getItem(fieldKey(slug, "note")) ?? "";
        done.checked = storage.getItem(fieldKey(slug, "done")) === "yes";
      }
    };

    sync();
    root.ownerDocument.defaultView?.addEventListener(
      "storage",
      (event) => {
        if (event.key === null || event.key.startsWith("joel-build:eye:v1:")) {
          sync();
        }
      },
      options
    );

    if (note && done) {
      if (note.value) {
        root.setAttribute("open", "");
      }

      const save = (key: string, value: string) => {
        try {
          storage.setItem(fieldKey(slug, key), value);
          updateLinks(root, storage);

          if (status) {
            status.textContent =
              "Saved in this browser only. Download a copy to keep it.";
          }
        } catch {
          offline();
        }
      };

      note.addEventListener(
        "input",
        () => {
          save("note", note.value);
        },
        options
      );
      done.addEventListener(
        "change",
        () => {
          save("done", done.checked ? "yes" : "no");
        },
        options
      );
    }

    root.querySelector("button")?.addEventListener(
      "click",
      () => {
        download(root, storage);
      },
      options
    );
  } catch {
    offline();
  }

  return () => {
    controller.abort();
  };
};

const Notebook = Mount.make(
  "BenchNotebook",
  { args: {} },
  (root: HTMLElement) =>
    Effect.gen(function* mountNotebook() {
      const cleanup = setupNotebook(root);
      yield* Effect.addFinalizer(() => Effect.sync(cleanup));

      return yield* Effect.never;
    }).pipe(Effect.scoped)
);

export const benchNotebook = (h: Html.H<PlayerMessage>, path: string) => {
  const current = sessions.find(([slug]) => path === `${course}/${slug}`);

  if (!current && path !== course) {
    return null;
  }

  return h.details
    .class("bench-notebook")
    .attrs({ hidden: "", "data-session": current?.[0] ?? "" })
    .onMount(Notebook())
    .children(
      h.summary("Bench notebook"),
      h.nav.attr("aria-label", "Eye sessions").children(
        ...sessions.map(([slug, title]) =>
          h.a
            .attrs({
              href: `${course}/${slug}`,
              "aria-current": current?.[0] === slug ? "page" : "false",
            })
            .children(title.slice(4))
        )
      ),
      current
        ? h.label.children(
            "What did I expect? What did I try? What happened?",
            h.textarea.attrs({ rows: "3", placeholder: "Next time I’ll…" })
          )
        : h.p("Open any session to add a bench note."),
      current
        ? h.label.children(
            h.input.attrs({ type: "checkbox" }),
            " I passed the bench check"
          )
        : null,
      h.output(
        "Notes and progress stay in this browser. Clearing site data erases them."
      ),
      h.button.attr("type", "button").children("Download all notes (.md)"),
      current
        ? null
        : h.p.children(
            h.a
              .attr("href", "/move-notes")
              .children("Bring over notes from the old site")
          )
    );
};
