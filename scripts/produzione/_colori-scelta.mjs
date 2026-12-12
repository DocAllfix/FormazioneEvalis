// Scatti di confronto per scegliere i colori di categoria (12/12/2026): genera apertura, schede e
// piramide in ogni tema indicato e le salva in <out>/img. Uso: node scripts/produzione/_colori-scelta.mjs <out>
import fs from "node:fs"; import path from "node:path"; import { execFileSync } from "node:child_process";
import { chromium } from "@playwright/test"; import sharp from "sharp";
const S = process.argv[2];
const TEMI = ["ambra","navy","privacy","manageriale","sociale","ai","compliance","mestieri","prova-cobalto","prova-lilla","prova-rosa","prova-tortora","prova-oliva","prova-turchese"];
const ES = [["apertura","produzione/14001/_slide-src/14001-m01-contenuti.json","14001_m01_s001"],["cards","produzione/14001/_slide-src/14001-m01-contenuti.json","14001_m01_s017"],["piramide","produzione/fad23101/_slide-src/fad23101-m01-contenuti.json","fad23101_m01_s042"]];
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
for (const t of TEMI) for (const [nome, src, id] of ES) {
  const dir = path.join(S, "gen", t, nome); if (!fs.existsSync(path.join(dir, id + ".html"))) execFileSync("node", ["scripts/produzione/build-slide.mjs", src, "--out", dir, "--tema", t], { stdio: "ignore" });
  await p.goto("file://" + path.resolve(dir, id + ".html").replace(/\\/g, "/"));
  const png = await p.locator("section").screenshot();
  await sharp(png).resize({ width: 560 }).webp({ quality: 80 }).toFile(path.join(S, "img", `${nome}-${t}.webp`));
}
await b.close(); console.log("ok");
