// Builds dist/app.js: the card painters (cards.js, card-v3.js, card-tarot.js), then the story (proto.tsx's body with its engine and fonts) and the entry.
// Run: npm install && npm run build. dist/ is committed, so people who only run the skill never need npm.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
const R = path.dirname(fileURLToPath(import.meta.url));
const src = (f) => fs.readFileSync(path.join(R, "src", f), "utf8");
const body = src("proto.tsx").split("//@@BODY")[1].split("//@@END")[0];
const gen = 'import { useState, useEffect, useLayoutEffect, useRef } from "react";\nimport type { ReactNode, CSSProperties } from "react";\nimport { createRoot } from "react-dom/client";\n'
  + src("fonts.gen.ts") + src("cardfonts.gen.ts") + src("engine.ts") + body + src("entry.tsx");
fs.writeFileSync(path.join(R, "src/_app.gen.tsx"), gen);
const r = await build({ entryPoints: [path.join(R, "src/_app.gen.tsx")], bundle: true, minify: true, format: "iife", jsx: "automatic", target: "es2019",
  define: { "process.env.NODE_ENV": '"production"' }, write: false, logLevel: "warning" });
fs.mkdirSync(path.join(R, "dist"), { recursive: true });
fs.writeFileSync(path.join(R, "dist/app.js"), `${src("cards.js")}\n${src("card-v3.js")}\n${src("card-tarot.js")}\n${r.outputFiles[0].text}`);
console.log("dist/app.js", Math.round(fs.statSync(path.join(R, "dist/app.js")).size / 1024), "KB");
