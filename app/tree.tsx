import {Thumbnail} from "./art"
import { ReactFlow, Controls, Background, MiniMap } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { type Item, isSample, parents, software, impact } from "./model";
import { SampleBadge } from "./social";
import { useState } from "react";
import { Cpu, Code2, Combine } from "lucide-react";
export default function Tree({ items, b }: { items: Item[]; b: Item }) {
  let [collapsed, C] = useState<string[]>([]),
    [filter, F] = useState("All"),
    [selected, S] = useState(b);
  let linked = new Set([b.id]);
  for (let n = 0; n < items.length; n++) {
    let size = linked.size;
    for (let x of items)
      for (let p of parents(x))
        if (linked.has(p) || linked.has(x.id)) {
          linked.add(p);
          linked.add(x.id);
        }
    if (size === linked.size) break;
  }
  let family = items.filter((x) => linked.has(x.id)),
    levels: Item[][] = [],
    visited = new Set<string>();
  // Deleted or inaccessible ancestors cannot be drawn. They must not prevent
  // the remaining projects (including the current one) from being laid out.
  const available = new Set(family.map(x => x.id));
  const visibleParents = (x: Item) => parents(x).filter(k => available.has(k));
  while (visited.size < family.length) {
    let row = family.filter(
      (x) => !visited.has(x.id) && visibleParents(x).every((k) => visited.has(k)),
    );
    if (!row.length) break;
    levels.push(row);
    row.forEach((x) => visited.add(x.id));
  }
  let shown = new Set<string>();
  for (let x of levels.flat())
    if (
      !visibleParents(x).length ||
      visibleParents(x).some((k) => shown.has(k) && !collapsed.includes(k))
    )
      shown.add(x.id);
  let nodes = levels.flatMap((l, j) =>
    l
      .filter(
        (x) => shown.has(x.id) && (filter === "All" || x.community === filter),
      )
      .map((x, i, arr) => ({
        id: x.id,
        position: { x: (i - (arr.length - 1) / 2) * 290, y: j * 290 },
        className: "lnode " + (x.extra ? "combined" : x.community) + (x.id === selected.id ? " chosen" : "") + (x.id === b.id ? " current" : ""),
        style: { width: 220 },
        ariaLabel: x.title + " by @" + x.user,
        data: {
          label: (
            <div>
              {x.extra ? <Combine /> : software(x) ? <Code2 /> : <Cpu />} m/
              {x.community}
              <br />
              <div className="nodeThumb"><Thumbnail x={x}/></div><strong>{x.title.slice(0,52)}</strong>
              <br />@{x.user}{isSample(x.id) && <SampleBadge />}
              <br />
              {x.change.slice(0, 52)}
              <br />
              <a href={"/build/" + x.id}>Open ↗</a> ·{" "}
              <button
                className="nodrag"
                onClick={() =>
                  C(
                    collapsed.includes(x.id)
                      ? collapsed.filter((k) => k !== x.id)
                      : [...collapsed, x.id],
                  )
                }
              >
                {collapsed.includes(x.id) ? "Expand" : "Collapse"}
              </button>
            </div>
          ),
        },
      })),
  );
  let edges = family.flatMap((x) =>
    parents(x)
      .filter(
        (k) =>
          !collapsed.includes(k) &&
          nodes.some((n) => n.id === k) &&
          nodes.some((n) => n.id === x.id),
      )
      .map((k) => ({
        id: x.id + "-" + k,
        source: k,
        target: x.id,
        label: x.extra ? "Combined with" : x.relationship,
        animated: x.id === selected.id,
      })),
  );
  return (
    <>
      <p className="note">
        {family.length} projects · {levels.length} generations ·{" "}
        {new Set(family.map((i) => i.user)).size} makers ·{" "}
        {impact(family, "Estimated")} kg estimated ·{" "}
        {impact(family, "Measured")} kg measured
      </p>
      <div className="lineagebar" role="group" aria-label="Filter lineage">
        {["All", "software", "hardware"].map((k) => (
          <button key={k} aria-pressed={filter === k} onClick={() => F(k)}>{k === "All" ? "All" : "m/" + k}</button>
        ))}
        <span className="legend"><i className="software"/>Software <i className="hardware"/>Hardware <i className="combined"/>Combined</span>
      </div>
      <div className="nodepreview" aria-live="polite"><b><a href={"/build/"+selected.id}>{selected.title} ↗</a></b> <a className="note" href={"/profile/"+selected.user}>@{selected.user}</a>{isSample(selected.id) && <SampleBadge />}<p>{selected.change || selected.summary}</p>{selected.id !== b.id && (
        <a href={"/compare/" + b.id + "?q=" + selected.id}>
          Compare with {selected.title} →
        </a>
      )}</div>
      <div style={{ height: 530 }}>
        <ReactFlow
          key={filter + collapsed.join()}
          fitView
          nodesDraggable={false}
          nodes={nodes}
          edges={edges}
          onNodeClick={(_, n) => S(items.find((i) => i.id === n.id)!)}
        >
          <Controls />
          <MiniMap pannable zoomable />
          <Background />
        </ReactFlow>
      </div>
    </>
  );
}
