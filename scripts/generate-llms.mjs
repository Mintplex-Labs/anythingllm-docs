import fs from "fs";
import path from "path";

const ROOT_DIR = process.cwd();
const PAGES_DIR = path.join(ROOT_DIR, "pages");
const PUBLIC_DIR = path.join(ROOT_DIR, "public");
const SITE_URL = (
  process.env.SITE_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  "https://docs.anythingllm.com"
).replace(/\/+$/, "");

const SITE_TITLE = "AnythingLLM Documentation";
const SITE_DESCRIPTION =
  "All-in-one AI application that can do RAG, AI Agents, and much more with no code or infrastructure headaches.";

// Disallowed in public/robots.txt / non-doc utility pages
const EXCLUDED_ROUTES = new Set(["/privacy", "/licences", "/licence"]);

/**
 * Parse YAML-style frontmatter from an MDX/MD file.
 * Returns `{ frontmatter, body }`.
 */
function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) {
    return { frontmatter: {}, body: raw };
  }

  const frontmatter = {};
  const lines = match[1].split(/\r?\n/);
  for (const line of lines) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1];
    let val = kv[2].trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    frontmatter[key] = val;
  }

  return {
    frontmatter,
    body: raw.slice(match[0].length),
  };
}

/**
 * Read and parse a `_meta.json` file if it exists.
 */
function readMeta(dir) {
  const metaPath = path.join(dir, "_meta.json");
  if (!fs.existsSync(metaPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(metaPath, "utf8"));
  } catch (err) {
    console.warn(`Warning: Failed to parse ${metaPath}:`, err.message);
    return null;
  }
}

/**
 * Convert a file path under `pages/` to its Next.js URL route (e.g. `/agent/overview`).
 */
function filePathToRoute(filePath) {
  const rel = path.relative(PAGES_DIR, filePath).replace(/\\/g, "/");
  const withoutExt = rel.replace(/\.mdx?$/, "");
  if (withoutExt === "index") return "/";
  if (withoutExt.endsWith("/index")) {
    return "/" + withoutExt.slice(0, -"/index".length);
  }
  return "/" + withoutExt;
}

/**
 * Resolve a Markdown/JSX href relative to the current page's route.
 */
function resolveHref(href, currentRoute) {
  if (!href) return "";
  const trimmed = href.trim();
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith("#")
  ) {
    return trimmed;
  }

  // Normalize `.mdx` / `.md` suffixes in doc links (preserving #hash)
  const [rawPath, hash] = trimmed.split("#");
  const cleanPath = rawPath.replace(/\.mdx?$/, "");
  const suffix = hash ? `#${hash}` : "";

  let routePath;
  if (cleanPath.startsWith("/")) {
    routePath = cleanPath;
  } else {
    const baseDir =
      currentRoute === "/"
        ? "/"
        : currentRoute.includes("/")
          ? path.posix.dirname(currentRoute)
          : "/";
    routePath = path.posix.resolve(baseDir, cleanPath);
  }

  if (routePath === "/index") routePath = "/";
  return `${SITE_URL}${routePath}${suffix}`;
}

/**
 * Decode common HTML entities used in MDX prose.
 */
function decodeEntities(text) {
  return text
    .replace(/&rarr;/g, "→")
    .replace(/&larr;/g, "←")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

/**
 * Convert an HTML/JSX attribute string to a key-value map for simple string props.
 */
function parseProps(attrStr) {
  const props = {};
  const regex = /([A-Za-z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})/g;
  let m;
  while ((m = regex.exec(attrStr)) !== null) {
    props[m[1]] = m[2] ?? m[3] ?? m[4] ?? "";
  }
  return props;
}

/**
 * Format a YouTube embed URL as a standard watch link when possible.
 */
function formatIframeLink(src, title) {
  if (!src) return "";
  const cleanSrc = decodeEntities(src.trim());
  const ytMatch = cleanSrc.match(
    /youtube\.com\/embed\/([A-Za-z0-9_-]+)(?:\?(.*))?/
  );
  if (ytMatch) {
    const videoId = ytMatch[1];
    const query = ytMatch[2] || "";
    const startMatch = query.match(/(?:^|&)start=(\d+)/);
    const tParam = startMatch ? `&t=${startMatch[1]}s` : "";
    return `[${title || "Watch video on YouTube"}](https://www.youtube.com/watch?v=${videoId}${tParam})`;
  }
  return `[${title || "Embedded content"}](${cleanSrc})`;
}

/**
 * Clean a non-code MDX text segment into plain Markdown.
 */
function cleanMdxSegment(segment, currentRoute, changelogEntries) {
  let text = segment;

  // 1. Remove JS/MDX `import ...` statements (single-line and multi-line)
  text = text.replace(
    /^import\s+(?:(?:\{[^}]*\}|\*\s+as\s+[A-Za-z0-9_$]+|[A-Za-z0-9_$]+(?:\s*,\s*\{[^}]*\})?)\s+from\s+)?["'][^"']+["'];?\s*$/gm,
    ""
  );

  // 2. Remove `<style ...>...</style>` blocks
  text = text.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");

  // 3. Remove JSX comments `{/* ... */}`
  text = text.replace(/\{\/\*[\s\S]*?\*\/\}/g, "");

  // 4. Handle dynamic changelog cards expression in `pages/changelog/overview.mdx`
  if (text.includes("Object.keys(META)")) {
    const listMd = changelogEntries
      .map((entry) => `- [${entry.title}](${SITE_URL}${entry.route})`)
      .join("\n");
    text = text.replace(
      /<Cards>\s*\{Object\.keys\(META\)[\s\S]*?\}\s*<\/Cards>/g,
      listMd
    );
  }

  // 5. Protect inline code spans before transforming JSX/HTML tags
  const inlineCodes = [];
  text = text.replace(/`([^`\r\n]+)`/g, (full) => {
    const idx = inlineCodes.length;
    inlineCodes.push(full);
    return `\uE000CODE_${idx}\uE001`;
  });

  // 6. Convert `<Callout ...>...</Callout>` to Markdown blockquotes
  text = text.replace(
    /<Callout\b([^>]*)>([\s\S]*?)<\/Callout>/g,
    (_, attrs, inner) => {
      const props = parseProps(attrs);
      const typeMap = {
        warning: "Warning",
        error: "Important",
        info: "Note",
        default: "Note",
      };
      const label = typeMap[props.type] || "Note";
      const body = inner
        .replace(/<br\s*\/?>/gi, "\n")
        .trim()
        .split(/\r?\n/)
        .map((line) => line.replace(/^\s{2,4}/, ""))
        .join("\n");
      const lines = body.split(/\r?\n/);
      const quoted = lines.map((l) => (l.trim() ? `> ${l}` : ">")).join("\n");
      return `\n> **${label}:**\n${quoted}\n`;
    }
  );

  // 8. Convert `<blockquote ...>...</blockquote>`
  text = text.replace(
    /<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi,
    (_, inner) => {
      const body = inner
        .replace(/<br\s*\/?>/gi, "\n")
        .trim()
        .split(/\r?\n/)
        .map((l) => `> ${l.trim()}`)
        .join("\n");
      return `\n${body}\n`;
    }
  );

  // 8. Convert `<Cards>...</Cards>` and `<Card ...>`
  // Strip `icon={<SomeIcon />}` props first so nested `>` does not truncate `<Card ...>`
  text = text.replace(/\bicon\s*=\s*\{\s*<[^>]+>\s*\}/g, "");
  text = text.replace(/<\/?Cards\b[^>]*>/g, "");
  text = text.replace(
    /<Card\b([^>]*?)\s*\/>/g,
    (_, attrs) => {
      const props = parseProps(attrs);
      if (!props.title) return "";
      const url = props.href ? resolveHref(props.href, currentRoute) : "";
      return url ? `- [${props.title}](${url})` : `- ${props.title}`;
    }
  );
  text = text.replace(
    /<Card\b([^>]*)>([\s\S]*?)<\/Card>/g,
    (_, attrs) => {
      const props = parseProps(attrs);
      if (!props.title) return "";
      const url = props.href ? resolveHref(props.href, currentRoute) : "";
      return url ? `- [${props.title}](${url})` : `- ${props.title}`;
    }
  );

  // 10. Convert feature card anchors (`<a href="...">...<h3>...</h3><p>...</p>...</a>`)
  text = text.replace(
    /<a\b([^>]*)>([\s\S]*?)<\/a>/gi,
    (full, attrs, inner) => {
      const props = parseProps(attrs);
      const url = props.href ? resolveHref(props.href, currentRoute) : "";
      const h3 = inner.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i);
      const p = inner.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i);
      if (h3) {
        const title = h3[1].replace(/<[^>]+>/g, "").trim();
        const desc = p ? p[1].replace(/<[^>]+>/g, "").trim() : "";
        if (url && desc) return `\n- [**${title}**](${url}): ${desc}\n`;
        if (url) return `\n- [**${title}**](${url})\n`;
        return `\n- **${title}**${desc ? `: ${desc}` : ""}\n`;
      }
      const cleanInner = inner
        .replace(/<\/?(?:b|strong)\b[^>]*>/gi, "**")
        .replace(/<\/?u\b[^>]*>/gi, "")
        .replace(/<[^>]+>/g, "")
        .replace(/\s+/g, " ")
        .trim();
      return url ? `[${cleanInner}](${url})` : cleanInner;
    }
  );

  // 11. Convert `<Link href="...">...</Link>`
  text = text.replace(
    /<Link\b([^>]*)>([\s\S]*?)<\/Link>/g,
    (_, attrs, inner) => {
      const props = parseProps(attrs);
      const url = props.href ? resolveHref(props.href, currentRoute) : "";
      const cleanInner = inner
        .replace(/<\/?(?:b|strong)\b[^>]*>/gi, "**")
        .replace(/<\/?u\b[^>]*>/gi, "")
        .replace(/<[^>]+>/g, "")
        .replace(/\s+/g, " ")
        .trim();
      return url ? `[${cleanInner}](${url})` : cleanInner;
    }
  );

  // 12. Remove `<video>...</video>` and `<source ... />`
  text = text.replace(/<video\b[^>]*>[\s\S]*?<\/video>/gi, "");
  text = text.replace(/<source\b[^>]*\/?>/gi, "");

  // 13. Convert `<iframe ...>` (e.g. YouTube embeds)
  text = text.replace(
    /<iframe\b([^>]*)(?:\/>|>[\s\S]*?<\/iframe>)/gi,
    (_, attrs) => {
      const props = parseProps(attrs);
      return formatIframeLink(props.src, props.title);
    }
  );

  // 14. Remove `<Image ... />` and convert inline `<img ... alt="..." />`
  text = text.replace(/<Image\b[\s\S]*?\/>/g, "");
  text = text.replace(/<Image\b[^>]*>[\s\S]*?<\/Image>/g, "");
  text = text.replace(/<img\b([^>]*)\/?>/gi, (_, attrs) => {
    const props = parseProps(attrs);
    return props.alt ? props.alt.trim() : "";
  });

  // 15. Convert `<ul>` / `<li>` lists
  text = text.replace(/<\/?ul\b[^>]*>/gi, "");
  text = text.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_, inner) => {
    const collapsed = inner.replace(/\s+/g, " ").trim();
    return `- ${collapsed}\n`;
  });

  // 16. Convert inline formatting & structural tags
  text = text.replace(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi, (_, inner) => {
    return `\n### ${inner.trim()}\n`;
  });
  text = text.replace(/<\/?p\b[^>]*>/gi, "\n");
  text = text.replace(/<\/?(?:div|span)\b[^>]*>/gi, "");
  text = text.replace(/<\/?(?:b|strong)\b[^>]*>/gi, "**");
  text = text.replace(/<\/?u\b[^>]*>/gi, "");
  text = text.replace(/<kbd\b[^>]*>([\s\S]*?)<\/kbd>/gi, (_, inner) => {
    return `\`${inner.trim()}\``;
  });
  text = text.replace(/<br\s*\/?>/gi, "\n");

  // 17. Decode HTML entities
  text = decodeEntities(text);

  // 18. Resolve relative Markdown links `[label](href)`
  text = text.replace(
    /\[([^\]]+)\]\(([^)\s]+)\)/g,
    (full, label, href) => {
      if (
        href.startsWith("http://") ||
        href.startsWith("https://") ||
        href.startsWith("mailto:") ||
        href.startsWith("#")
      ) {
        return full;
      }
      return `[${label}](${resolveHref(href, currentRoute)})`;
    }
  );

  // 19. Demote Markdown headings by one level so each doc page has a single H1 in llms-full.txt
  text = text.replace(/^(#{1,5})\s+/gm, "#$1 ");

  // 20. Restore inline code spans
  text = text.replace(/\uE000CODE_(\d+)\uE001/g, (_, idx) => {
    return inlineCodes[Number(idx)];
  });

  return text;
}

/**
 * Replace `<Tabs items={[...]}>` / `<Tabs.Tab>` / `</Tabs.Tab>` / `</Tabs>`
 * outside fenced code blocks so tabs wrapping code blocks are handled cleanly.
 */
function preprocessTabs(body) {
  const lines = body.split(/\r?\n/);
  const result = [];
  const tabStack = [];
  let inCode = false;
  let fenceMarker = "";

  for (const line of lines) {
    if (!inCode) {
      const openMatch = line.match(/^(\s*)(`{3,})/);
      if (openMatch) {
        inCode = true;
        fenceMarker = openMatch[2];
        result.push(line);
        continue;
      }

      const tabsOpen = line.match(/<Tabs(?:\s+([^>]*))?>/);
      if (tabsOpen) {
        const attrs = tabsOpen[1] || "";
        const itemsMatch = attrs.match(
          /items\s*=\s*\{\s*\[([^\]]*)\]\s*\}/
        );
        const labels = itemsMatch
          ? [...itemsMatch[1].matchAll(/["']([^"']+)["']/g)].map((m) => m[1])
          : [];
        tabStack.push({ labels, index: 0 });
        const stripped = line.replace(/<Tabs(?:\s+[^>]*)?>/g, "").trim();
        if (stripped) result.push(stripped);
        continue;
      }

      if (/<Tabs\.Tab(?:\s+[^>]*)?>/.test(line)) {
        const current = tabStack[tabStack.length - 1];
        const label = current
          ? current.labels[current.index] || `Tab ${current.index + 1}`
          : "Tab";
        if (current) current.index++;
        const after = line.replace(/<Tabs\.Tab(?:\s+[^>]*)?>/g, "").trim();
        result.push("", `**${label}:**`);
        if (after) result.push("", after);
        continue;
      }

      if (/<\/Tabs\.Tab>/.test(line) || /<\/Tabs>/.test(line)) {
        if (/<\/Tabs>/.test(line) && tabStack.length > 0) {
          tabStack.pop();
        }
        const cleaned = line
          .replace(/<\/Tabs\.Tab>/g, "")
          .replace(/<\/Tabs>/g, "")
          .trim();
        if (cleaned) result.push(cleaned);
        continue;
      }

      result.push(line);
    } else {
      result.push(line);
      const closeRegex = new RegExp(`^\\s*${fenceMarker}\\s*$`);
      if (closeRegex.test(line)) {
        inCode = false;
        fenceMarker = "";
      }
    }
  }

  return result.join("\n");
}

/**
 * Split MDX body into fenced code blocks and prose segments, clean prose,
 * and normalize code fence modifiers (`copy`, `showLineNumbers`).
 */
function mdxToCleanMarkdown(body, currentRoute, changelogEntries) {
  const lines = preprocessTabs(body).split(/\r?\n/);
  const segments = [];
  let currentText = [];
  let inCode = false;
  let fenceMarker = "";
  let fenceIndent = "";
  let codeLines = [];

  for (const line of lines) {
    if (!inCode) {
      const openMatch = line.match(/^(\s*)(`{3,})(.*)$/);
      if (openMatch) {
        if (currentText.length > 0) {
          segments.push({ type: "text", content: currentText.join("\n") });
          currentText = [];
        }
        inCode = true;
        fenceIndent = openMatch[1];
        fenceMarker = openMatch[2];
        const cleanInfo = openMatch[3]
          .replace(/\b(?:copy|showLineNumbers)\b/g, "")
          .trim();
        codeLines = [`${fenceMarker}${cleanInfo ? cleanInfo : ""}`];
      } else {
        currentText.push(line);
      }
    } else {
      const dedented =
        fenceIndent && line.startsWith(fenceIndent)
          ? line.slice(fenceIndent.length)
          : line;
      codeLines.push(dedented);
      const closeRegex = new RegExp(`^\\s*${fenceMarker}\\s*$`);
      if (closeRegex.test(line)) {
        segments.push({ type: "code", content: codeLines.join("\n") });
        inCode = false;
        fenceMarker = "";
        fenceIndent = "";
        codeLines = [];
      }
    }
  }

  if (currentText.length > 0) {
    segments.push({ type: "text", content: currentText.join("\n") });
  }
  if (codeLines.length > 0) {
    segments.push({ type: "code", content: codeLines.join("\n") });
  }

  const out = segments
    .map((seg) =>
      seg.type === "code"
        ? seg.content
        : cleanMdxSegment(seg.content, currentRoute, changelogEntries)
    )
    .join("\n");

  return out
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Build a map of base entry name -> `{ fileEntry, dirEntry }` for a pages directory.
 */
function buildEntryMap(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const entryMap = new Map();

  for (const entry of entries) {
    if (
      entry.name.startsWith("_") ||
      entry.name === "api" ||
      entry.name === "index.css"
    ) {
      continue;
    }
    if (!entry.isDirectory() && !/\.mdx?$/.test(entry.name)) continue;

    const base = entry.isDirectory()
      ? entry.name
      : entry.name.replace(/\.mdx?$/, "");
    const record = entryMap.get(base) || { fileEntry: null, dirEntry: null };
    if (entry.isDirectory()) {
      record.dirEntry = entry;
    } else {
      record.fileEntry = entry;
    }
    entryMap.set(base, record);
  }

  return entryMap;
}

/**
 * Read a doc file and build its normalized page record.
 */
function readPageEntry(filePath, fallbackKey, metaVal, groupPath) {
  const route = filePathToRoute(filePath);
  const raw = fs.readFileSync(filePath, "utf8");
  const { frontmatter, body } = parseFrontmatter(raw);
  const metaTitle = typeof metaVal === "string" ? metaVal : metaVal?.title;
  const title = frontmatter.title || metaTitle || fallbackKey;
  const description = frontmatter.description || "";

  return {
    filePath,
    route,
    title,
    description,
    body,
    groupPath,
  };
}

/**
 * Return ordered keys from `_meta.json` followed by any unlisted keys in `entryMap`.
 */
function getOrderedKeys(meta, entryMap) {
  const orderedKeys = [];
  const seen = new Set();
  for (const key of Object.keys(meta)) {
    orderedKeys.push(key);
    seen.add(key);
  }
  for (const key of entryMap.keys()) {
    if (!seen.has(key)) orderedKeys.push(key);
  }
  return orderedKeys;
}

/**
 * Recursively collect pages from a directory following `_meta.json` order,
 * plus any unlisted `.mdx`/`.md` files in that directory.
 */
function collectDirectoryPages(dir, metaKeyPath = []) {
  const meta = readMeta(dir) || {};
  const entryMap = buildEntryMap(dir);
  const orderedKeys = getOrderedKeys(meta, entryMap);

  const results = [];

  for (const key of orderedKeys) {
    const metaVal = meta[key];
    if (metaVal && typeof metaVal === "object") {
      if (metaVal.type === "separator" || metaVal.type === "menu" || metaVal.href) {
        continue;
      }
    }

    const record = entryMap.get(key);
    if (!record) continue;

    if (record.fileEntry) {
      const filePath = path.join(dir, record.fileEntry.name);
      const route = filePathToRoute(filePath);
      const skipRootHidden = dir === PAGES_DIR && metaVal?.display === "hidden";
      if (!EXCLUDED_ROUTES.has(route) && !skipRootHidden) {
        results.push(readPageEntry(filePath, key, metaVal, metaKeyPath));
      }
    }

    if (record.dirEntry) {
      const subDir = path.join(dir, record.dirEntry.name);
      const dirTitle =
        (typeof metaVal === "string" ? metaVal : metaVal?.title) ||
        record.dirEntry.name;
      const subPages = collectDirectoryPages(subDir, [...metaKeyPath, dirTitle]);
      results.push(...subPages);
    }
  }

  return results;
}

/**
 * Collect top-level sections from `pages/_meta.json` in navigation order.
 */
function collectSiteStructure() {
  const rootMeta = readMeta(PAGES_DIR) || {};
  const sections = [];
  let currentSection = { title: "Overview", items: [] };

  const entryMap = buildEntryMap(PAGES_DIR);
  const orderedKeys = getOrderedKeys(rootMeta, entryMap);

  let optionalSection = { title: "Optional", items: [] };

  for (const key of orderedKeys) {
    const metaVal = rootMeta[key];

    if (metaVal && typeof metaVal === "object" && metaVal.type === "separator") {
      if (currentSection.items.length > 0) {
        sections.push(currentSection);
      }
      currentSection = { title: metaVal.title || key, items: [] };
      continue;
    }

    if (
      metaVal &&
      typeof metaVal === "object" &&
      (metaVal.type === "menu" || metaVal.href || metaVal.display === "hidden")
    ) {
      continue;
    }

    const record = entryMap.get(key);
    if (!record) continue;

    if (record.fileEntry) {
      const filePath = path.join(PAGES_DIR, record.fileEntry.name);
      const route = filePathToRoute(filePath);
      if (!EXCLUDED_ROUTES.has(route)) {
        currentSection.items.push({
          type: "page",
          page: readPageEntry(filePath, key, metaVal, []),
        });
      }
    }

    if (record.dirEntry) {
      const dirPath = path.join(PAGES_DIR, record.dirEntry.name);
      const dirTitle =
        (typeof metaVal === "string" ? metaVal : metaVal?.title) ||
        record.dirEntry.name;
      const pages = collectDirectoryPages(dirPath, [dirTitle]);
      const targetSection = key === "changelog" ? optionalSection : currentSection;
      targetSection.items.push({
        type: "group",
        title: dirTitle,
        pages,
      });
    }
  }

  if (currentSection.items.length > 0) {
    sections.push(currentSection);
  }
  if (optionalSection.items.length > 0) {
    sections.push(optionalSection);
  }

  return sections;
}

/**
 * Render `llms.txt` index following the llmstxt.org specification.
 */
function renderLlmsTxt(sections) {
  const lines = [
    `# ${SITE_TITLE}`,
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    `- [Full Documentation](${SITE_URL}/llms-full.txt): Complete AnythingLLM documentation in a single Markdown file.`,
  ];

  for (const section of sections) {
    lines.push("", `## ${section.title}`);

    for (const item of section.items) {
      if (item.type === "page") {
        const p = item.page;
        const desc = p.description ? `: ${p.description}` : "";
        lines.push(`- [${p.title}](${SITE_URL}${p.route})${desc}`);
      } else if (item.type === "group") {
        if (item.pages.length === 0) continue;
        lines.push("", `### ${item.title}`);
        for (const p of item.pages) {
          const subPath = p.groupPath.slice(1);
          const prefix = subPath.length > 0 ? `${subPath.join(" / ")} — ` : "";
          const desc = p.description ? `: ${p.description}` : "";
          lines.push(`- [${prefix}${p.title}](${SITE_URL}${p.route})${desc}`);
        }
      }
    }
  }

  lines.push("");
  return lines.join("\n");
}

/**
 * Render `llms-full.txt` with all documentation pages in clean Markdown.
 */
function renderLlmsFullTxt(sections) {
  const allPages = [];
  for (const section of sections) {
    for (const item of section.items) {
      if (item.type === "page") {
        allPages.push(item.page);
      } else if (item.type === "group") {
        allPages.push(...item.pages);
      }
    }
  }

  const changelogEntries = allPages.filter((p) =>
    /^\/changelog\/v/.test(p.route)
  );

  const chunks = [
    `# ${SITE_TITLE}`,
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    `Source: ${SITE_URL}`,
    `Index: ${SITE_URL}/llms.txt`,
  ];

  for (const page of allPages) {
    const cleanBody = mdxToCleanMarkdown(
      page.body,
      page.route,
      changelogEntries
    );
    chunks.push("", "---", "");
    chunks.push(`# ${page.title}`, "");
    chunks.push(`URL: ${SITE_URL}${page.route}`);
    if (page.description) {
      chunks.push(`Description: ${page.description}`);
    }
    if (cleanBody) {
      chunks.push("", cleanBody);
    }
  }

  chunks.push("");
  return chunks.join("\n");
}

function main() {
  const sections = collectSiteStructure();
  const llmsTxt = renderLlmsTxt(sections);
  const llmsFullTxt = renderLlmsFullTxt(sections);

  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  const llmsPath = path.join(PUBLIC_DIR, "llms.txt");
  const llmsFullPath = path.join(PUBLIC_DIR, "llms-full.txt");

  fs.writeFileSync(llmsPath, llmsTxt, "utf8");
  fs.writeFileSync(llmsFullPath, llmsFullTxt, "utf8");

  const pageCount = sections.reduce(
    (sum, s) =>
      sum +
      s.items.reduce(
        (inner, item) => inner + (item.type === "page" ? 1 : item.pages.length),
        0
      ),
    0
  );

  console.log(
    `Generated public/llms.txt (${(Buffer.byteLength(llmsTxt) / 1024).toFixed(1)} KB) and public/llms-full.txt (${(Buffer.byteLength(llmsFullTxt) / 1024).toFixed(1)} KB) from ${pageCount} pages.`
  );
}

main();
