import path from "node:path";
import { readConfig } from "./config";

export function dataDir(): string {
  const dir = readConfig().dataDir;
  if (path.isAbsolute(dir)) return dir;
  if (dir === "data" || dir === "./data") return path.join(process.cwd(), "data");
  return path.join(/* turbopackIgnore: true */ process.cwd(), dir);
}

export function dataFile(name: string): string {
  return path.join(/* turbopackIgnore: true */ dataDir(), name);
}
