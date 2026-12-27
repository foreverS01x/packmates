import { build } from "esbuild";
import { mkdir, copyFile, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
await mkdir("docs",{recursive:true});
await build({
  entryPoints:["main.tsx"], bundle:true, minify:true, format:"esm",
  target:["chrome91","safari15","firefox93"], jsx:"automatic",
  define:{"process.env.NODE_ENV":JSON.stringify("production")},
  outfile:"docs/app.js", legalComments:"eof",
});
const revision=async f=>createHash("sha256").update(await readFile("docs/"+f)).digest("hex").slice(0,12);
let markup=await readFile("index.html","utf8");
for(const asset of ["app.js","app.css"])markup=markup.replace("./"+asset,"./"+asset+"?v="+await revision(asset));
await writeFile("docs/index.html",markup);
await copyFile("favicon.svg","docs/favicon.svg");
await writeFile("docs/.nojekyll","");
const notes=[];
for(const pkg of ["react","react-dom","scheduler","lucide-react","cuelume"]){
  notes.push(pkg+"\n\n"+await readFile("node_modules/"+pkg+"/LICENSE","utf8"));
}
await writeFile("docs/third-party-notices.txt",notes.join("\n\n"));
