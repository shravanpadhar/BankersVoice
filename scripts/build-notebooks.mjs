// Builds notebooks/*.ipynb from notebooks/src/*.py ("# %%" code cells, "# %% [markdown]" markdown cells).
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const srcDir = "notebooks/src";
for (const f of readdirSync(srcDir).filter((x) => x.endsWith(".py"))) {
  const text = readFileSync(path.join(srcDir, f), "utf8").replace(/\r\n/g, "\n");
  const cells = [];
  for (const chunk of text.split(/^# %%/m).slice(1)) {
    const isMd = chunk.startsWith(" [markdown]");
    let body = chunk.replace(/^ \[markdown\]/, "").replace(/^[^\n]*\n/, "").replace(/\n+$/, "");
    if (isMd) body = body.split("\n").map((l) => l.replace(/^# ?/, "")).join("\n");
    const source = body.split("\n").map((l, i, a) => (i < a.length - 1 ? l + "\n" : l));
    cells.push(isMd
      ? { cell_type: "markdown", metadata: {}, source }
      : { cell_type: "code", metadata: {}, execution_count: null, outputs: [], source });
  }
  const gpu = f.startsWith("03");
  const nb = {
    nbformat: 4, nbformat_minor: 5,
    metadata: {
      kernelspec: { display_name: "Python 3", language: "python", name: "python3" },
      language_info: { name: "python" },
      kaggle: { accelerator: gpu ? "nvidiaTeslaT4" : "none", isInternetEnabled: true, isGpuEnabled: gpu },
    },
    cells,
  };
  const out = path.join("notebooks", f.replace(/\.py$/, ".ipynb"));
  writeFileSync(out, JSON.stringify(nb, null, 1) + "\n");
  console.log(`wrote ${out} (${cells.length} cells)`);
}
