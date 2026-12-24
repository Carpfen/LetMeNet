import { readFile, writeFile, mkdir, glob } from "node:fs/promises";
import { outputDir, fillHtmlLanguage, fillHtmlMeta, getLanguages } from "./build.mjs";
import esbuild from "esbuild";
import { minify } from 'html-minifier-terser';




let mainTSFilename = "not-found.js";

// TypeScript compiler
let tsFilesOutputs = (await esbuild.build({
    entryPoints: ["src/main.ts"],
    outdir: outputDir,
    bundle: true,
    splitting: true,
    format: "esm",
    target: "es2022",
    minify: true,
    entryNames: "[hash]",
    metafile: true,
    logLevel: "info"
})).metafile.outputs;

Object.keys(tsFilesOutputs).forEach(outputFile => {
    if(tsFilesOutputs[outputFile].entryPoint === "src/main.ts") {
        mainTSFilename = outputFile.substring(outputDir.length);
    }
});

let tsMemory = (await esbuild.build({
    entryPoints: ["src/main.ts"],
    write: false,
    bundle: true,
    format: "iife",
    target: "es2022",
    minify: true,
    logLevel: "info"
})).outputFiles[0].text;




// CSS compressor
let cssFilesOutputs = (await esbuild.build({
    entryPoints: ["src/**/*.css"],
    outdir: outputDir,
    bundle: false,
    minify: true,
    entryNames: "[hash]",
    metafile: true,
    logLevel: "info"
})).metafile.outputs;

let cssMemory = (await esbuild.build({
    stdin: {
        contents: (await Array.fromAsync(glob("src/**/*.css"))).sort()
            .map(f => `@import ${JSON.stringify("./" + f)};`)
            .join("\n"),
        resolveDir: ".",
        loader: "css"
    },
    write: false,
    bundle: true,
    minify: true,
    logLevel: "info"
})).outputFiles[0].text;




// build html files
let minifyHTML = async (html) => await minify(html, {
    collapseWhitespace: true,
    conservativeCollapse: false,
    removeComments: true,
    removeRedundantAttributes: false,
    removeScriptTypeAttributes: false,
    removeStyleLinkTypeAttributes: false,
    minifyCSS: false,
    minifyJS: false,
    decodeEntities: false
});

let tsMemoryScript = `<script>${tsMemory}</script>`;
let tsFilesScript = `<script src="${mainTSFilename}" type="module"></script>`;

let cssMemoryStyle = `<style>${cssMemory}</style>`;
let cssFilesStyle = Object.keys(cssFilesOutputs).map((href) => `<link rel="stylesheet" href="${href.substring(outputDir.length)}">`).join("\n");

let html = fillHtmlMeta(await readFile("src/index.html", "utf-8"), process.env.APP_VERSION);

// loop through languages
(await getLanguages()).forEach(async (lang) => {
    let langHTML = await fillHtmlLanguage(html, lang);
    await writeFile(`${outputDir}/LetMeNet_${lang.toUpperCase()}.html`, await minifyHTML(langHTML
        .replaceAll("{{styles}}", cssMemoryStyle)
        .replaceAll("{{scripts}}", tsMemoryScript)), "utf-8");
    await mkdir(outputDir + "/" + lang, { recursive: true });
    await writeFile(`${outputDir}/${lang}/index.html`, await minifyHTML(langHTML
        .replaceAll("{{styles}}", cssFilesStyle)
        .replaceAll("{{scripts}}", tsFilesScript)), "utf-8");
});