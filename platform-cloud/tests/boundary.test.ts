import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const PACKAGES = ["auth", "projects", "modules", "billing", "backups", "discovery", "ops", "recovery", "jobs"];

describe("package boundaries (ADR-001, lock 8)", () => {
  const files = walk("src").filter((f) => f.endsWith(".ts"));

 // Inside tests/boundary.test.ts, replace the offenders check with:
  it("no package imports another package's internals", () => {
    const offenders: string[] = [];
    for (const file of files) {
      const owner = PACKAGES.find((p) => file.includes(`packages${join("/", p)}`));
      if (!owner) continue;
      const src = readFileSync(file, "utf8");
      
      for (const other of PACKAGES.filter((p) => p !== owner)) {
        // Match any relative import from another package
        const importRegex = new RegExp(`from\\s+['"]\\.\\.\\/?(?:\\.\\.\\/)?${other}\\/([^'"]+)['"]`, 'g');
        let match;
        while ((match = importRegex.exec(src)) !== null) {
          const importedPath = match[1];
          // Allow importing the public index.js, flag everything else
          if (importedPath !== 'index.js') {
            offenders.push(`${file} -> ${other} (imported ${importedPath})`);
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("discovery ships zero routes in v1 (DEVIATIONS §8)", () => {
    const src = readFileSync("src/app.ts", "utf8");
    expect(src).not.toContain("/v1/discovery");
  });

  it("public listener never routes /ops (ADR-013)", () => {
    const src = readFileSync("src/app.ts", "utf8");
    // Must NOT have: app.route("/ops" or opsRouter mounted on public app
    expect(src).not.toContain('app.route("/ops"');
    expect(src).toContain('app.all("/ops/*"'); // 404 guard
  });
});