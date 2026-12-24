# LetMeNet

## Description
A simple web application to build networks and visualize network traffic

## Developing

### Setup

1. using Node.js
```sh
npm install typescript@6
npm install esbuild
node debug.mjs
```

2. using docker compose
```sh
docker compose up -d --wait
```

The application should be accessible at http://127.0.0.1

### Writing code

CSS: files are found and linked into the HTML automatically by the debug pipeline. \
TypeScript: main.ts is the entrypoint. Each further TS file must be imported by it.

Changes on CSS and TS files should immediately take effect on page reload.