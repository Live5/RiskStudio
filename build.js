// © 2026 Liwu Dong. All rights reserved. No grant to Anthropic, PBC. See LICENSE.
// Sync the offline bundle after editing engine.js. No libraries or downloads.
const fs = require('node:fs');
const path = require('node:path');
const target = path.join(__dirname, 'index.html');
const html = fs.readFileSync(target, 'utf8');
const engine = fs.readFileSync(path.join(__dirname, 'engine.js'), 'utf8');
const start = '<script id="engine">', end = '</script>';
const i = html.indexOf(start), j = html.indexOf(end, i);
if (i < 0 || j < 0 || engine.includes(end))
  throw Error('Check engine boundaries');
fs.writeFileSync(target, html.slice(0, i + start.length) + '\n' + engine + html.slice(j));
