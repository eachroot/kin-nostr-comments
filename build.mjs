import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { version } from "./package.json";

const result = await Bun.build({
  entrypoints: ["src/index.js"],
  format: "iife",
  target: "browser",
  minify: true,
});
if (!result.success || result.outputs.length !== 1) throw new AggregateError(result.logs, "Expected one browser script");
const notices = await Promise.all(["LICENSE", "node_modules/@noble/curves/LICENSE", "node_modules/@noble/hashes/LICENSE"].map(
  file => readFile(file, "utf8").then(text => text.trim().replaceAll("\r\n", "\n"))
));
const js = "/*! kin-nostr-comments v" + version + "\n" + notices.join("\n\n") + "\n*/\n" + await result.outputs[0].text();
await mkdir("dist", { recursive: true });
await writeFile("dist/comments.js", js);
console.log("dist/comments.js", Buffer.byteLength(js), "bytes", createHash("sha256").update(js).digest("hex"));
