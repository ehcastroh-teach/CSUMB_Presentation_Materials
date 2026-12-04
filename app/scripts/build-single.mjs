// Offline fallback: inlines styles.css, every local script and the brand SVGs (as data URIs) into one file,
// dist/prompting-playbook.html, that opens from disk with no server. Google Fonts stay linked; without a
// network the font stacks fall back to system faces. No dependencies.
// Usage: node scripts/build-data.mjs && node scripts/build-single.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(APP, p), "utf8");

let html = read("index.html");
html = html.replace(/<link rel="stylesheet" href="styles\.css">/, () => `<style>\n${read("styles.css")}\n</style>`);
html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
  if (/^https?:/.test(src)) return m;
  let js = read(src);
  // Brand assets referenced by path inside pack data become data URIs.
  js = js.replace(/"(packs\/[a-z0-9-]+\/brand\/[a-z0-9-]+\.svg)"/g, (mm, p) =>
    JSON.stringify("data:image/svg+xml;base64," + Buffer.from(read(p)).toString("base64")));
  return `<script>\n${js.replace(/<\/script/gi, "<\\/script")}\n</script>`;
});

const out = `<!doctype html>\n<html lang="en">\n<head>\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n</head>\n<body>\n${html}\n</body>\n</html>\n`;
fs.mkdirSync(path.join(APP, "dist"), { recursive: true });
fs.writeFileSync(path.join(APP, "dist/prompting-playbook.html"), out);
console.log(`build-single: wrote dist/prompting-playbook.html (${(Buffer.byteLength(out) / 1024).toFixed(0)} KB)`);
