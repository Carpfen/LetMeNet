#!/bin/sh

apk update && apk upgrade
npm install typescript@6
npm install esbuild
exec node debug.mjs