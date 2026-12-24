import { ArrowDown, ArrowUp, X, Replace } from "lucide-react";
import { useEffect, useRef } from "react";
import { replaceFile, sortTakes } from "./importQueue";

export function ImportList({
  files,
  ordered,
  issues,
  change,
  notify,
}: {
  files: File[];
  ordered: boolean;
  issues: Map<File, string>;
  change: (next: File[]) => void;
  notify: (message: string) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const target = useRef<number | null>(null);
  useEffect(() => {
    const index = target.current ?? files.findIndex((f) => issues.has(f));
    target.current = null;
    if (index >= 0)
      list.current?.querySelectorAll<HTMLElement>(".take")[index]?.focus();
  }, [files, issues]);

  function update(next: File[], index: number, message: string) {
    target.current = index;
    change(next);
    notify(message);
  }
  function move(i: number, delta: number) {
    const next = [...files],
      j = i + delta;
    [next[i], next[j]] = [next[j], next[i]];
    update(
      next,
      j,
      `${next[j].name} moved to position ${j + 1} of ${next.length}.`,
    );
  }
  return (
    <section className="importList" aria-label="Import queue">
      <div className="row">
        <strong>
          {files.length} {files.length === 1 ? "clip" : "clips"}
        </strong>
        <span className="spacer" />
        {ordered && files.length > 1 && (
          <button
            className="tiny"
            onClick={() =>
              update(sortTakes(files), 0, "Clips sorted by filename.")
            }
          >
            Sort by name
          </button>
        )}
      </div>
      {issues.size > 0 && (
        <p role="alert">
          {issues.size} {issues.size === 1 ? "clip needs" : "clips need"}{" "}
          attention. Replace or remove each flagged clip, then retry.
        </p>
      )}
      <div
        className="files"
        ref={list}
        role="list"
        aria-label={`${files.length} selected clips`}
      >
        {files.map((f, i) => {
          const error = issues.get(f);
          const label = "Replace " + f.name;
          return (
            <div
              key={f.name}
              className="take"
              tabIndex={-1}
              role="listitem"
              aria-label={`${i + 1} of ${files.length}, ${f.name}`}
              aria-describedby={error ? "issue-" + i : undefined}
            >
              <div className="row">
                <span title={f.name}>
                  {i + 1}. {f.name}
                </span>
                <div className="row">
                  {ordered && (
                    <>
                      <button
                        className="icon"
                        aria-label={"Move up " + f.name}
                        disabled={!i}
                        onClick={() => move(i, -1)}
                      >
                        <ArrowUp />
                      </button>
                      <button
                        className="icon"
                        aria-label={"Move down " + f.name}
                        disabled={i === files.length - 1}
                        onClick={() => move(i, 1)}
                      >
                        <ArrowDown />
                      </button>
                    </>
                  )}
                  <button
                    className="icon"
                    aria-label={"Remove " + f.name}
                    onClick={() =>
                      update(
                        files.filter((x) => x !== f),
                        Math.min(i, files.length - 2),
                        "Removed " + f.name,
                      )
                    }
                  >
                    <X />
                  </button>
                </div>
              </div>
              {error && (
                <div className="issue">
                  <p id={"issue-" + i}>
                    Couldn't read {f.name}. {error}
                  </p>
                  <button
                    className="tiny"
                    aria-label={label}
                    onClick={(e) =>
                      e.currentTarget.nextElementSibling instanceof
                        HTMLInputElement &&
                      e.currentTarget.nextElementSibling.click()
                    }
                  >
                    <Replace /> Replace
                  </button>
                  <input
                    hidden
                    type="file"
                    accept="video/*"
                    aria-label={label}
                    onChange={(e) => {
                      const next = e.target.files?.[0];
                      e.target.value = "";
                      if (!next) return;
                      try {
                        update(
                          replaceFile(files, f, next),
                          i,
                          "Replaced " + f.name + " with " + next.name,
                        );
                      } catch (err) {
                        notify((err as Error).message);
                      }
                    }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
