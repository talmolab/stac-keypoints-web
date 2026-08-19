// @vitest-environment happy-dom
import { describe, it, expect } from "vitest";
import { basename, collectIncludedNames, selectEntryXml } from "../xmlEntry";

const body = (extra = "") => `<mujoco model="m"><worldbody/>${extra}</mujoco>`;
const wrapper = (inc: string) => body(`<include file="${inc}"/>`);

/** The two folders that actually broke: a stick-insect hand-off (wrappers +
 *  the bodies they include + arena scenes) and stac-mjx's fruitfly dir
 *  (three sibling variants, no includes at all). */
const STICK = [
  { name: "arena.xml", text: body() },
  { name: "stick_fast.xml", text: wrapper("sungaya_inexpectata_box.xml") },
  { name: "stick_mesh_fast.xml", text: wrapper("sungaya_inexpectata_mesh.xml") },
  { name: "sungaya_inexpectata_box.xml", text: body() },
  { name: "sungaya_inexpectata_mesh.xml", text: body() },
  { name: "white_arena.xml", text: body() },
];
const FLY = [
  { name: "fruitfly_force.xml", text: body() },
  { name: "fruitfly_force_ball.xml", text: body() },
  { name: "fruitfly_force_free.xml", text: body() },
];

describe("basename", () => {
  it("takes the last segment, lowercased", () => {
    expect(basename("model/Stick_Mesh_Fast.xml")).toBe("stick_mesh_fast.xml");
    expect(basename("plain.xml")).toBe("plain.xml");
  });
});

describe("collectIncludedNames", () => {
  it("finds <include> targets across the selection", () => {
    expect(collectIncludedNames(STICK)).toEqual(
      new Set(["sungaya_inexpectata_box.xml", "sungaya_inexpectata_mesh.xml"]),
    );
  });

  it("ignores a commented-out include", () => {
    const src = [{ name: "a.xml", text: body("<!-- <include file=\"b.xml\"/> -->") }];
    expect(collectIncludedNames(src).size).toBe(0);
  });

  it("parses a document that opens with an <?xml?> declaration", () => {
    // Every model on disk has one, and it's what made the include filter
    // no-op the first time round.
    const src = [
      { name: "wrap.xml", text: `<?xml version='1.0' encoding='utf-8'?>\n` + wrapper("body.xml") },
      { name: "body.xml", text: body() },
    ];
    expect(collectIncludedNames(src)).toEqual(new Set(["body.xml"]));
    expect(selectEntryXml(src)).toEqual({ entry: "wrap.xml" });
  });

  it("skips sources that don't parse", () => {
    expect(collectIncludedNames([{ name: "bad.xml", text: "<mujoco" }]).size).toBe(0);
  });
});

describe("selectEntryXml", () => {
  it("uses the only XML without consulting includes", () => {
    expect(selectEntryXml([{ name: "solo.xml", text: body() }])).toEqual({ entry: "solo.xml" });
  });

  it("honours an explicit entry name, matched on basename", () => {
    // This is the re-prompt path: the user already picked the XML, then got
    // asked for its folder. They must not be asked which model a second time.
    expect(selectEntryXml(STICK, "stick_mesh_fast.xml")).toEqual({ entry: "stick_mesh_fast.xml" });
    expect(selectEntryXml(FLY, "model/fruitfly_force.xml")).toEqual({ entry: "fruitfly_force.xml" });
  });

  it("drops <include>d fragments from the candidate list", () => {
    const picked = selectEntryXml(STICK);
    expect(picked).toEqual({
      candidates: ["arena.xml", "stick_fast.xml", "stick_mesh_fast.xml", "white_arena.xml"],
    });
  });

  it("resolves a wrapper + its included body to the wrapper", () => {
    const picked = selectEntryXml([STICK[2], STICK[4]]);
    expect(picked).toEqual({ entry: "stick_mesh_fast.xml" });
  });

  it("asks when siblings are all plausible entry points", () => {
    expect(selectEntryXml(FLY)).toEqual({ candidates: FLY.map((f) => f.name) });
  });

  it("falls back to every XML when includes would leave nothing", () => {
    // Mutually-including pair: filtering by include-target empties the pool,
    // so offer the originals rather than claiming there's no model.
    const cyclic = [
      { name: "a.xml", text: wrapper("b.xml") },
      { name: "b.xml", text: wrapper("a.xml") },
    ];
    expect(selectEntryXml(cyclic)).toEqual({ candidates: ["a.xml", "b.xml"] });
  });

  it("reports no candidates for an empty selection", () => {
    expect(selectEntryXml([])).toEqual({ candidates: [] });
  });
});
