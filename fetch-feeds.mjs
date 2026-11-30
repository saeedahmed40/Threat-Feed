#!/usr/bin/env node
// Fetches the dashboard's news + podcast feeds server-side (in GitHub Actions)
// and writes data/feeds.json, which index.html reads from the same origin.
// Browsers can't read most RSS feeds directly because of CORS; doing it here
// avoids relying on public CORS proxies. Node 18+ only, no dependencies.
//
// Keep the source/show names in sync with NEWS_FEEDS and the podcast `feeds`
// list in index.html: the page looks entries up by those names.

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const NEWS_FEEDS = [
  { source: 'Dark Reading', type: 'rss', url: 'https://www.darkreading.com/rss.xml' },
  { source: 'NCSC UK', type: 'rss', url: 'https://www.ncsc.gov.uk/api/1/services/v1/report-rss-feed.xml' },
  { source: 'ICO', type: 'rss', url: 'https://news.google.com/rss/search?q=site%3Aico.org.uk%2Fabout-the-ico%2Fmedia-centre%2Fnews-and-blogs&hl=en-GB&gl=GB&ceid=GB%3Aen' },
  { source: 'Hacker News', type: 'hacker-news' },
  { source: 'SecurityWeek', type: 'rss', url: 'https://www.securityweek.com/feed/' }
];

export const PODCAST_FEEDS = [
  { show: 'CyberWire Daily', url: 'https://thecyberwire.libsyn.com/rss' },
  { show: 'Darknet Diaries', url: 'https://feeds.megaphone.fm/darknetdiaries' }
];

const MAX_ITEMS = 12;
const MAX_DESCRIPTION = 4000;
const TIMEOUT_MS = 20000;
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; RSS-fetcher/1.0)',
  Accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5'
};

const NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (match, code) => {
    if (code[0] === '#') {
      const point = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      try { return String.fromCodePoint(point); } catch { return match; }
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? match;
  });
}

// Equivalent of XML textContent: CDATA kept verbatim, entities decoded elsewhere.
export function xmlText(raw = '') {
  return raw
    .split(/(<!\[CDATA\[[\s\S]*?\]\]>)/)
    .map(part => part.startsWith('<![CDATA[') ? part.slice(9, -3) : decodeEntities(part))
    .join('')
    .trim();
}

const escapeRe = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function tagText(block, names) {
  for (const name of names) {
    const match = block.match(new RegExp(`<${escapeRe(name)}(?:\\s[^>]*)?>([\\s\\S]*?)</${escapeRe(name)}>`, 'i'));
    if (match) return xmlText(match[1]);
  }
  return '';
}

function tagAttr(block, name, attr) {
  const tag = block.match(new RegExp(`<${escapeRe(name)}\\b[^>]*>`, 'i'));
  if (!tag) return '';
  const value = tag[0].match(new RegExp(`\\s${escapeRe(attr)}\\s*=\\s*(["'])(.*?)\\1`, 'i'));
  return value ? decodeEntities(value[2]).trim() : '';
}

function itemBlocks(xml) {
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  return items.slice(0, MAX_ITEMS);
}

function linkOf(block) {
  // RSS <link>text</link>, or Atom <link rel="alternate" href="..."/>.
  const text = tagText(block, ['link']);
  if (text) return text;
  const alternate = block.match(/<link\b[^>]*rel\s*=\s*["']alternate["'][^>]*>/i);
  return (alternate && tagAttr(alternate[0], 'link', 'href')) || tagAttr(block, 'link', 'href');
}

export function parseNewsXml(xml) {
  if (!/<(rss|feed|rdf:RDF)[\s>]/i.test(xml)) throw new Error('Response is not an RSS/Atom feed.');
  return itemBlocks(xml).map(block => ({
    title: tagText(block, ['title']),
    description: tagText(block, ['description', 'summary', 'content:encoded', 'content']).slice(0, MAX_DESCRIPTION),
    link: linkOf(block),
    pubDate: tagText(block, ['pubDate', 'published', 'updated', 'dc:date'])
  })).filter(item => item.title);
}

export function parsePodcastXml(xml) {
  if (!/<rss[\s>]/i.test(xml)) throw new Error('Response is not an RSS feed.');
  return itemBlocks(xml).map(block => ({
    title: tagText(block, ['title']),
    audioUrl: tagAttr(block, 'enclosure', 'url') || tagAttr(block, 'media:content', 'url'),
    episodeUrl: linkOf(block),
    description: tagText(block, ['description', 'itunes:summary', 'content:encoded']).slice(0, MAX_DESCRIPTION),
    pubDate: tagText(block, ['pubDate']),
    duration: tagText(block, ['itunes:duration']),
    epNum: tagText(block, ['itunes:episode'])
  })).filter(item => item.title);
}

async function fetchText(url) {
  const response = await fetch(url, { headers: HEADERS, redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}

async function fetchHackerNews() {
  const queries = ['cybersecurity', 'ransomware', 'data breach', 'vulnerability'];
  const batches = await Promise.all(queries.map(async query => {
    const url = `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=8`;
    const json = JSON.parse(await fetchText(url));
    return (json.hits || []).map(hit => ({
      title: hit.title || hit.story_title || '',
      description: hit.story_text || '',
      link: hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`,
      pubDate: hit.created_at
    }));
  }));
  return [...new Map(batches.flat().filter(item => item.title).map(item => [item.link || item.title, item])).values()];
}

async function collect(name, task) {
  try {
    const items = await task();
    if (!items.length) throw new Error('Feed returned no items.');
    console.log(`✓ ${name}: ${items.length} items`);
    return { items };
  } catch (error) {
    console.warn(`✗ ${name}: ${error.message}`);
    return { error: error.message };
  }
}

export async function buildSnapshot() {
  const [news, podcasts] = await Promise.all([
    Promise.all(NEWS_FEEDS.map(async feed => [feed.source, await collect(feed.source, async () =>
      feed.type === 'hacker-news' ? fetchHackerNews() : parseNewsXml(await fetchText(feed.url)))])),
    Promise.all(PODCAST_FEEDS.map(async feed => [feed.show, await collect(feed.show, async () =>
      parsePodcastXml(await fetchText(feed.url)))]))
  ]);
  return { generatedAt: new Date().toISOString(), news: Object.fromEntries(news), podcasts: Object.fromEntries(podcasts) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outFile = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'feeds.json');
  const snapshot = await buildSnapshot();
  await mkdir(dirname(outFile), { recursive: true });
  await writeFile(outFile, JSON.stringify(snapshot));
  const ok = [...Object.values(snapshot.news), ...Object.values(snapshot.podcasts)].filter(feed => feed.items).length;
  console.log(`Wrote ${outFile} (${ok}/${NEWS_FEEDS.length + PODCAST_FEEDS.length} feeds OK)`);
}
