// Picking the entry-point MJCF out of a multi-file upload.
//
// The folder picker (webkitdirectory) hands us every file in the directory,
// and real model folders hold several XMLs: variants of the same walker
// (`fruitfly_force.xml` / `_ball` / `_free`), scene fragments (`arena.xml`),
// and the body definitions that a wrapper `<include>`s. Exactly one of them
// is the model the user meant to load; the rest still have to be staged
// alongside it so `<include>` resolves.

/** Last path segment, lowercased — folder pickers hand back
 *  `webkitRelativePath`-style names, plain pickers hand back basenames. */
export function basename(p: string): string {
  const seg = p.split("/").pop() ?? p;
  return seg.toLowerCase();
}

/** Basenames pulled in by `<include file="…"/>` anywhere in `sources`.
 *  An included XML is a fragment, never the entry point. Parsed rather than
 *  regexed so a commented-out `<include>` doesn't count.
 *
 *  The `<?xml …?>` declaration is stripped first: every model on disk carries
 *  one, and happy-dom's DOMParser rejects the whole document over it, which
 *  would make this silently return nothing under test while working in the
 *  browser. Dropping it parses identically in both. */
export function collectIncludedNames(
  sources: Array<{ name: string; text: string }>,
): Set<string> {
  const included = new Set<string>();
  const parser = new DOMParser();
  for (const src of sources) {
    let doc: Document;
    try {
      doc = parser.parseFromString(src.text.replace(/^\s*<\?xml[^?]*\?>/, ""), "application/xml");
    } catch {
      continue;
    }
    if (doc.getElementsByTagName("parsererror").length > 0) continue;
    for (const el of Array.from(doc.getElementsByTagName("include"))) {
      const file = el.getAttribute("file");
      if (file) included.add(basename(file));
    }
  }
  return included;
}

/** Resolve which XML to load.
 *
 *  - `entryName` wins outright when it matches one of the sources, so a
 *    caller that already knows the file (e.g. the user picked it, then got
 *    re-prompted for its folder) never has to ask again.
 *  - Otherwise `<include>` targets are dropped, since they're fragments.
 *  - A single survivor is used; several means the caller must ask. */
export function selectEntryXml(
  sources: Array<{ name: string; text: string }>,
  entryName?: string,
): { entry: string } | { candidates: string[] } {
  if (sources.length === 0) return { candidates: [] };
  if (sources.length === 1) return { entry: sources[0].name };

  if (entryName) {
    const want = basename(entryName);
    const hit = sources.find((s) => basename(s.name) === want);
    if (hit) return { entry: hit.name };
  }

  const included = collectIncludedNames(sources);
  const roots = sources.filter((s) => !included.has(basename(s.name)));
  const pool = roots.length > 0 ? roots : sources;
  if (pool.length === 1) return { entry: pool[0].name };
  return { candidates: pool.map((s) => s.name) };
}
