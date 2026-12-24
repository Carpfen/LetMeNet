import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { outputDir, fillHtmlLanguage, fillHtmlMeta, getLanguages } from "./build.mjs";
import { inspect } from "node:util";
import ts from "typescript";
import esbuild from "esbuild";



const mimeTypes = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".map": "application/json; charset=utf-8",
    ".txt": "text/plain; charset=utf-8"
};



// TypeScript type checking (this doesn't compiles TS!)
// pushes errors in tsDiagnostics that is pulled by the http server
const tsDiagnostics = [];
ts.createWatchProgram(ts.createWatchCompilerHost(
    ["src/main.ts"],
    {
        rootDir: "src",
        outDir: outputDir,
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ES2022,
        noEmit: true,
    },
    ts.sys,
    ts.createEmitAndSemanticDiagnosticsBuilderProgram,
    (diag) => tsDiagnostics.push(diag),
    (status) => {
        // 6031 = Start im Watch-Modus, 6032 = Dateiänderung erkannt
        if (status.code === 6031 || status.code === 6032) {
            tsDiagnostics.length = 0;
        }
    },
    undefined,
    {
        watchFile: ts.WatchFileKind.DynamicPriorityPolling,
        watchDirectory: ts.WatchDirectoryKind.DynamicPriorityPolling
    }
));



// TypeScript compiler output file parsing
let mainTSFilename = "not-found.js";

const getMainTSFilenamePlugin = {
    name: 'getMainTSFilename',
    setup(build) {
        build.onEnd(result => {
            if(!result.metafile) return;
            Object.keys(result.metafile.outputs).forEach(outputFile => {
                if(result.metafile.outputs[outputFile].entryPoint === "src/main.ts") {
                    mainTSFilename = outputFile.substring(outputDir.length);
                }
            });
        });
    }
}


// TypeScript compiler
await (await esbuild.context({
    entryPoints: ["src/main.ts"],
    outdir: outputDir,
    bundle: true,
    splitting: true,
    format: "esm",
    target: "es2022",
    minify: true,
    sourcemap: true,
    entryNames: "[name]-[hash]",
    metafile: true,
    logLevel: "silent",
    plugins: [getMainTSFilenamePlugin]
})).watch();



// CSS compressor output files parsing
let cssFilenames = [];

const getCSSFilenamesPlugin = {
    name: 'getCSSFilenames',
    setup(build) {
        build.onEnd(result => {
            if(!result.metafile) return;
            cssFilenames.length = 0;
            Object.keys(result.metafile.outputs).forEach(outputFile => {
                cssFilenames.push(outputFile.substring(outputDir.length));
            });
        });
    }
}


// CSS compressor
await (await esbuild.context({
    entryPoints: ["src/**/*.css"],
    outdir: outputDir,
    bundle: false,
    minify: true,
    entryNames: "[name]-[hash]",
    metafile: true,
    logLevel: "silent",
    plugins: [getCSSFilenamesPlugin]
})).watch();



// http server that hosts the files and fills placeholders
const httpServer = createServer(async (req, res) => {
    // Redirect / -> /de/
    if(req.url ==="/") {
        res.writeHead(302, {"Location": "/de/"});
        res.end();
        return;
    }

    let responseBody;
    let contentType = ".txt";
    let responseCode = 200;

    try {
        // normalize path:   /abc/def/?ghi=jkl   ->   abc/def
        let path = req.url.split(/[?#]/, 1)[0].replace(/^\/+|\/+$/g, "");

        if(path === "health") {
            responseBody = "0";
        } else if((await getLanguages()).includes(path)) {
            // index.html requested
            // send TS errors if there are some, else send the filled in html file
            const err = tsDiagnostics.find((d) => d.category === ts.DiagnosticCategory.Error);
            if(!err) {
                // send filled index.html
                let html = fillHtmlMeta(await readFile("src/index.html", "utf-8"), "development");
                html = await fillHtmlLanguage(html, path);
                responseBody = html.replaceAll("{{styles}}", cssFilenames.map((href) => `<link rel="stylesheet" href="${href}">`).join("\n"))
                                    .replaceAll("{{scripts}}", `<script src="${mainTSFilename}" type="module"></script>`);
                contentType = ".html";

            } else {
                // report TS error
                const msg = ts.flattenDiagnosticMessageText(err.messageText, " ");
                if(!err.file || err.start === undefined) {
                    responseBody = `TS Fehler: ${msg}`;
                } else {
                    const { line } = err.file.getLineAndCharacterOfPosition(err.start);
                    responseBody = `${err.file.fileName}:${line + 1}\n${msg}`;
                }
            }

        } else if(path.endsWith(".css") || path.endsWith(".js") || path.endsWith(".map")) {
            responseBody = await readFile(outputDir + "/" + path);
            contentType = extname(path);

        } else {
            responseCode = 404;
        }

    } catch(e) {
        responseCode = 400;
        responseBody = inspect(e, {depth: 0, colors: false});
    }

    if(responseBody) {
        res.writeHead(responseCode, {
            "Content-Type": mimeTypes[contentType],
            "Content-Length": Buffer.byteLength(responseBody)
        });
        res.end(responseBody);
    } else {
        res.writeHead(responseCode);
        res.end();
    }
});


function shutdownHttpServer() {
    httpServer.close(() => process.exit(0));
    httpServer.closeAllConnections?.();
}

httpServer.on("error", (err) => {
    console.error("Server Error:", err.code, err.message);
    shutdownHttpServer();
});

httpServer.listen(80, "0.0.0.0");

process.on("SIGTERM", shutdownHttpServer);
process.on("SIGINT", shutdownHttpServer);