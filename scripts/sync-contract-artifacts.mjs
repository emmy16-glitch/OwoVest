import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const contracts = ["OwoFlex", "OwoLock", "OwoGoal", "OwoSave"];

for (const name of contracts) {
  const artifactPath = join(root, "contracts", "out", `${name}.sol`, `${name}.json`);
  const artifact = JSON.parse(readFileSync(artifactPath, "utf8"));
  const object = artifact.bytecode?.object;

  if (!Array.isArray(artifact.abi) || typeof object !== "string" || object.length === 0) {
    throw new Error(`Missing ABI or deployable bytecode for ${name}: ${artifactPath}`);
  }

  const bytecode = object.startsWith("0x") ? object : `0x${object}`;
  const outputPath = join(root, "apps", "web", "src", "abi", `${name}.json`);
  writeFileSync(outputPath, `${JSON.stringify({ abi: artifact.abi, bytecode }, null, 2)}\n`);
  process.stdout.write(`Synced ${name} ABI and bytecode\n`);
}
