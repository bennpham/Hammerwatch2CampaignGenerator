#!/usr/bin/env node
// Pack demos/ and their installer into one zip for a PC with Node and the game, no checkout needed:
//   npm run demo:zip [-- OUT.zip]
import { build } from 'esbuild'
import JSZip from 'jszip'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const out = path.resolve(process.argv[2] ?? 'out-scenarios/hw2-campaigns.zip')
const { outputFiles } = await build({ entryPoints: ['scripts/dev/demo.ts'], bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'warning' })
const cmd = (extra) =>
  ['@echo off', 'cd /d "%~dp0"', 'where node >nul 2>nul', 'if errorlevel 1 (', '  echo Node.js is needed: https://nodejs.org', '  pause', '  exit /b 1', ')', `node install.mjs --dir campaigns ${extra}%*`, 'pause', ''].join('\r\n')
const zip = new JSZip()
const root = zip.folder('hw2-campaigns')
root.file('install.mjs', outputFiles[0].contents)
root.file('INSTALL.cmd', cmd(''))
root.file('INSTALL-with-boss-kill-statue.cmd', cmd('--debug '))
root.file('README.txt', readFileSync('demos/README.md', 'utf-8').replace(/\r?\n/g, '\r\n'))
for (const f of readdirSync('demos').filter((x) => x.endsWith('.txt'))) root.file(`campaigns/${f}`, readFileSync(path.join('demos', f), 'utf-8').replace(/\r?\n/g, '\r\n'))
mkdirSync(path.dirname(out), { recursive: true })
writeFileSync(out, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }))
console.log(out)
