/**
 * Compares the built docs pages with the ones production serves, so a change of build is known to
 * change nothing a reader or a crawler sees. Run after `npm run build`:
 *
 *   node scripts/docs-parity.mjs [origin]
 *
 * Prints every difference in the article text, heading ids, links, images, head tags and JSON-LD.
 * A difference every page has is printed once. It decides nothing: read the list and explain each
 * line. Exits 1 when there is one.
 */
import { readdirSync, readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

import { JSDOM } from "jsdom";

const origin = process.argv[2] ?? "https://safeunfollow.app";
const USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/142.0.0.0";

const squash = text => text.replace(/\s+/g, " ").trim();

/** Every JSON-LD node on the page, by type. */
function nodesOf(document) {
  const byType = {};
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    const block = JSON.parse(script.textContent);
    for (const { "@context": _context, ...node } of block["@graph"] ?? [block]) {
      (byType[node["@type"]] ??= []).push(node);
    }
  }
  return byType;
}

function read(html) {
  const { document } = new JSDOM(html).window;
  const jsonLd = nodesOf(document);
  // Jekyll's <main> also held the date and the JSON-LD; the app keeps the article on its own.
  const article = document.querySelector("article.docs-prose") ?? document.querySelector("main");
  if (!article) throw new Error("no article on the page");
  article.querySelectorAll("script, .last-updated, .docs-contents").forEach(node => node.remove());
  const all = (selector, pick) => [...article.querySelectorAll(selector)].map(pick);
  const text = all("h1,h2,h3,h4,p,li,td,th,pre", node => squash(node.textContent)).filter(Boolean);

  const head = { title: document.title };
  for (const meta of document.querySelectorAll("meta[name], meta[property]")) {
    head[meta.getAttribute("name") ?? meta.getAttribute("property")] = meta.content;
  }
  head.canonical = document.querySelector('link[rel="canonical"]')?.href;
  return {
    text,
    lists: {
      "heading ids": all("h1,h2,h3,h4,h5,h6", node => node.id),
      links: all("a[href]", node => node.getAttribute("href")),
      images: all("img", node => `${node.getAttribute("src")} ${node.alt}`),
    },
    head,
    jsonLd,
  };
}

/** Items on one side only, counting repeats. */
function without(items, others) {
  const rest = [...others];
  return items.filter(item => {
    const at = rest.indexOf(item);
    if (at !== -1) rest.splice(at, 1);
    return at === -1;
  });
}

function differences(live, built) {
  const found = [];
  const compareLists = (name, a, b) => {
    for (const item of without(a, b)) found.push(`- ${name}: ${item}`);
    for (const item of without(b, a)) found.push(`+ ${name}: ${item}`);
  };
  const compareRecords = (name, a, b) => {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (isDeepStrictEqual(a[key], b[key])) continue;
      found.push(`~ ${name}${key}: ${JSON.stringify(a[key])} -> ${JSON.stringify(b[key])}`);
    }
  };

  compareLists("text", live.text, built.text);
  for (const name of Object.keys(live.lists)) compareLists(name, live.lists[name], built.lists[name]);
  compareRecords("head ", live.head, built.head);
  for (const type of new Set([...Object.keys(live.jsonLd), ...Object.keys(built.jsonLd)])) {
    const [a = [], b = []] = [live.jsonLd[type], built.jsonLd[type]];
    if (a.length !== b.length) found.push(`~ JSON-LD ${type}: ${a.length} -> ${b.length} nodes`);
    else a.forEach((node, i) => compareRecords(`JSON-LD ${type}.`, node, b[i]));
  }
  return found;
}

const files = ["docs.html"].concat(
  readdirSync("dist/docs", { recursive: true })
    .filter(name => name.endsWith(".html"))
    .sort()
    .map(name => `docs/${name}`)
);

const byPath = new Map();
for (const file of files) {
  const path = `/${file.replace(/\.html$/, "")}`;
  const response = await fetch(origin + path, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) throw new Error(`${origin}${path} answered ${response.status}`);
  const built = readFileSync(`dist/${file}`, "utf-8");
  byPath.set(path, differences(read(await response.text()), read(built)));
}

const [first, ...others] = byPath.values();
const everywhere = first.filter(line => others.every(found => found.includes(line)));
const print = (title, lines) => {
  console.log(`\n${title}: ${lines.length === 0 ? "equal" : `${lines.length} differences`}`);
  for (const line of lines) console.log(`  ${line.length > 400 ? `${line.slice(0, 400)}…` : line}`);
};
print(`On all ${files.length} pages`, everywhere);
for (const [path, found] of byPath) print(path, found.filter(line => !everywhere.includes(line)));
process.exitCode = [...byPath.values()].some(found => found.length > 0) ? 1 : 0;
