// Generates src/lib/evidence.json: the only numbers the site and slides quote.
// Run: npx tsx scripts/evidence.ts
import { writeFileSync } from "node:fs";
import { evidence } from "../src/lib/engine";

const e = evidence(200);
writeFileSync("src/lib/evidence.json", JSON.stringify(e, null, 2));
console.log(JSON.stringify(e, null, 2));
