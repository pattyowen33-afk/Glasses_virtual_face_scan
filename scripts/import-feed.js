#!/usr/bin/env node
// Import retailer / affiliate product feeds into data/catalog.json.
//
//   node scripts/import-feed.js <file-or-url> [more…] [options]
//
// Supported inputs (auto-detected, .gz OK):
//   - Google Merchant Center feeds (RSS/Atom XML, or TSV) – what most
//     affiliate networks (CJ, Impact, Awin, Rakuten, ShareASale) export
//   - Network-specific XML (e.g. CJ <product><buy-url>…) and CSV/TSV/pipe files
//   - Shopify storefront JSON (/products.json), with --shopify for paging
//
// Options:
//   --out <path>          Output file (default: data/catalog.json)
//   --merge               Add to the existing output instead of replacing it
//   --brand <name>        Force brand for every product in this run
//   --source <name>       Label stored on each frame (e.g. "CJ: Acme Optical")
//   --format <fmt>        auto | xml | csv | json | shopify
//   --shopify             Treat each URL as a Shopify store; fetch all pages of /products.json
//   --base-url <url>      Store URL used to build product links for Shopify JSON files
//   --assume-eyewear      Keep products even if the title doesn't say glasses/frames
//   --default-style <s>   Style to use when it can't be inferred (default: skip)
//   --require-size        Skip products with no lens/bridge size
//   --currency <ISO>      Currency when the feed doesn't say (default USD)
//   --limit <n>           Keep at most n frames from each input
//   --verbose             Print every skipped product and why

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { parseFeed } from './lib/parsers.js';
import { normalizeProduct, resolveFields } from '../js/feed/normalize.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const opts = { inputs: [], out: path.join(ROOT, 'data/catalog.json'), format: 'auto' };
  const flags = new Set(['merge', 'shopify', 'assume-eyewear', 'require-size', 'verbose', 'help']);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { opts.inputs.push(a); continue; }
    const k = a.slice(2);
    const camel = k.replace(/-(\w)/g, (_, c) => c.toUpperCase());
    if (flags.has(k)) opts[camel] = true;
    else opts[camel] = argv[++i];
  }
  if (opts.limit) opts.limit = Number(opts.limit);
  return opts;
}

async function readInput(src) {
  let buf;
  if (/^https?:\/\//i.test(src)) {
    const res = await fetch(src, { headers: { 'user-agent': 'FrameFinder-feed-import/0.1' } });
    if (!res.ok) throw new Error(`${src}: HTTP ${res.status}`);
    buf = Buffer.from(await res.arrayBuffer());
  } else {
    buf = fs.readFileSync(src);
  }
  if (buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf);
  return buf.toString('utf8');
}

async function readShopifyStore(base) {
  const root = base.replace(/\/(products\.json.*)?$/, '');
  const all = [];
  for (let page = 1; page <= 50; page++) {
    const text = await readInput(`${root}/products.json?limit=250&page=${page}`);
    const items = parseFeed(text, { format: 'json', baseUrl: root });
    all.push(...items);
    if (items.length < 250) break;
  }
  return { items: all, baseUrl: root };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || !opts.inputs.length) {
    const src = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8');
    console.log(src.split('\n').slice(1, 26).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
    process.exit(opts.help ? 0 : 1);
  }

  let existing = { frames: [], sources: [] };
  if (opts.merge && fs.existsSync(opts.out)) {
    existing = { frames: [], sources: [], ...JSON.parse(fs.readFileSync(opts.out, 'utf8')) };
  }
  const byId = new Map(existing.frames.map((f) => [f.id, f]));
  const sources = [...existing.sources];

  for (const input of opts.inputs) {
    let items;
    try {
      if (opts.shopify) {
        ({ items } = await readShopifyStore(input));
      } else {
        const text = await readInput(input);
        items = parseFeed(text, { format: opts.format, hint: input, baseUrl: opts.baseUrl });
      }
    } catch (err) {
      console.error(`✗ ${input}: ${err.message}`);
      process.exitCode = 1;
      continue;
    }

    const skipped = {};
    let kept = 0, withSize = 0;
    const label = opts.source || (opts.brand ? opts.brand : path.basename(input.split('?')[0]));
    for (const raw of items) {
      if (opts.limit && kept >= opts.limit) break;
      const r = normalizeProduct(raw, {
        brand: opts.brand, source: label, assumeEyewear: opts.assumeEyewear,
        defaultStyle: opts.defaultStyle, requireSize: opts.requireSize, currency: opts.currency,
      });
      if (r.skip) {
        skipped[r.skip] = (skipped[r.skip] || 0) + 1;
        if (opts.verbose) console.log(`  skip (${r.skip}): ${resolveFields(raw).title || resolveFields(raw).id || '(untitled)'}`);
        continue;
      }
      byId.set(r.frame.id, r.frame);
      kept++;
      if (r.frame.sizeKnown || r.frame.frameWidth) withSize++;
    }
    sources.push({ input: /^https?:/.test(input) ? new URL(input).host : path.basename(input), label, products: items.length, kept, withSize });
    console.log(`✓ ${input}\n    ${items.length} products → ${kept} frames kept (${withSize} with sizes)`);
    const reasons = Object.entries(skipped).sort((a, b) => b[1] - a[1]);
    if (reasons.length) console.log(`    skipped: ${reasons.map(([k, v]) => `${v} ${k}`).join(', ')}`);
  }

  const frames = [...byId.values()].sort((a, b) => a.brand.localeCompare(b.brand) || a.price - b.price);
  const out = { generatedAt: new Date().toISOString(), sources, frames };
  fs.mkdirSync(path.dirname(opts.out), { recursive: true });
  fs.writeFileSync(opts.out, JSON.stringify(out, null, 1) + '\n');
  console.log(`\nWrote ${frames.length} frames to ${path.relative(process.cwd(), opts.out) || opts.out}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
