// Feed parsers. Each returns an array of flat { key: value } objects that
// normalizeProduct() understands. No dependencies.

import { stripHtml } from '../../js/feed/normalize.js';

// ---------- format detection ----------

export function detectFormat(text, hint = '') {
  const head = text.slice(0, 2000).trimStart();
  if (/\.json(\?|$)/i.test(hint) || head.startsWith('{') || head.startsWith('[')) return 'json';
  if (head.startsWith('<')) return 'xml';
  return 'csv';
}

// ---------- XML (Google Merchant RSS/Atom, CJ, Awin, Rakuten, generic) ----------

function decodeEntities(s) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}

const RECORD_TAGS = ['item', 'entry', 'product', 'offer', 'prod'];

export function parseXml(text) {
  // Pick the record element that occurs most often.
  let tag = null, best = 0;
  for (const t of RECORD_TAGS) {
    const n = (text.match(new RegExp(`<${t}[\\s>]`, 'g')) || []).length;
    if (n > best) { best = n; tag = t; }
  }
  if (!tag) return [];

  const records = [];
  const recRe = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g');
  for (const m of text.matchAll(recRe)) {
    const body = m[1];
    const obj = {};
    // Leaf elements: <g:price>..</g:price>, <buy-url>..</buy-url>, <link href=".."/>
    const leafRe = /<([\w:.-]+)(\s[^>]*)?>([\s\S]*?)<\/\1>|<([\w:.-]+)(\s[^>]*)?\/>/g;
    for (const lm of body.matchAll(leafRe)) {
      const name = (lm[1] || lm[4]).replace(/^[\w-]+:/, '');   // drop namespace
      const attrs = lm[2] || lm[5] || '';
      let value = lm[3] !== undefined ? lm[3] : '';
      if (/<\w/.test(value.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, ''))) {
        // Nested element (e.g. <g:shipping>): flatten its children.
        for (const inner of value.matchAll(/<([\w:.-]+)[^>]*>([\s\S]*?)<\/\1>/g)) {
          const k = `${name}_${inner[1].replace(/^[\w-]+:/, '')}`;
          if (!(k in obj)) obj[k] = decodeEntities(inner[2]).trim();
        }
        continue;
      }
      if (!value && /href="([^"]+)"/.test(attrs)) value = attrs.match(/href="([^"]+)"/)[1];
      value = decodeEntities(value).trim();
      if (!value) continue;
      if (name in obj) {
        // Repeated tags (e.g. multiple product_type) → join.
        if (name !== 'id' && !String(obj[name]).includes(value)) obj[name] += ` | ${value}`;
      } else obj[name] = value;
    }
    // CJ/others sometimes put fields as attributes on the record element itself.
    const recAttrs = m[0].slice(0, m[0].indexOf('>'));
    for (const a of recAttrs.matchAll(/([\w-]+)="([^"]*)"/g)) if (!(a[1] in obj)) obj[a[1]] = decodeEntities(a[2]);
    records.push(obj);
  }
  return records;
}

// ---------- CSV / TSV / pipe ----------

export function parseCsv(text) {
  text = text.replace(/^﻿/, '');
  const firstLine = text.slice(0, text.indexOf('\n') >>> 0 || text.length);
  const delim = ['\t', '|', ',', ';']
    .map((d) => [d, firstLine.split(d).length])
    .sort((a, b) => b[1] - a[1])[0][0];

  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else q = false;
      } else field += c;
    } else if (c === '"' && field === '') q = true;
    else if (c === delim) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((x) => x !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); if (row.some((x) => x !== '')) rows.push(row); }
  if (rows.length < 2) return [];
  const header = rows[0].map((h) => h.trim());
  return rows.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

// ---------- JSON (Shopify products.json, or an array of flat objects) ----------

export function parseJson(text, { baseUrl } = {}) {
  const data = JSON.parse(text);
  if (Array.isArray(data)) return data;
  if (Array.isArray(data.products)) return data.products.map((p) => shopifyToFlat(p, baseUrl));
  if (Array.isArray(data.items)) return data.items;
  if (Array.isArray(data.frames)) return data.frames; // our own catalog format
  return [];
}

export function shopifyToFlat(p, baseUrl) {
  const variants = p.variants || [];
  const available = variants.filter((v) => v.available !== false);
  const pool = available.length ? available : variants;
  const prices = pool.map((v) => parseFloat(v.price)).filter(Number.isFinite);
  const compare = pool.map((v) => parseFloat(v.compare_at_price)).filter(Number.isFinite);
  const opts = p.options || [];
  const colorIdx = opts.findIndex((o) => /colou?r/i.test(o.name || o));
  const color = colorIdx >= 0 ? pool[0]?.[`option${colorIdx + 1}`] : undefined;
  const tags = Array.isArray(p.tags) ? p.tags.join(', ') : p.tags || '';
  return {
    id: p.id ?? p.handle,
    title: p.title,
    description: stripHtml(p.body_html || ''),
    price: prices.length ? Math.min(...prices) : undefined,
    retailprice: compare.length ? Math.max(...compare) : undefined,
    brand: p.vendor,
    product_type: p.product_type,
    tags,
    color,
    size: variants.map((v) => v.title).join(' | '),
    link: baseUrl && p.handle ? `${baseUrl.replace(/\/$/, '')}/products/${p.handle}` : undefined,
    image: p.images?.[0]?.src || p.image?.src,
    availability: available.length || !variants.length ? 'in stock' : 'out of stock',
  };
}

export function parseFeed(text, { format = 'auto', hint = '', baseUrl } = {}) {
  const fmt = format === 'auto' ? detectFormat(text, hint) : format;
  if (fmt === 'xml') return parseXml(text);
  if (fmt === 'json' || fmt === 'shopify') return parseJson(text, { baseUrl });
  return parseCsv(text);
}
