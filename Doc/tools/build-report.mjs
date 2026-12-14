#!/usr/bin/env node
/**
 * Construit le rapport CI/CD au format PDF.
 *
 *   Doc/rapport-ci-cd.md  ->  Doc/rapport-ci-cd.pdf
 *
 * Chaîne : Markdown -> HTML mis en page (A4) -> impression PDF par Chrome
 * headless. Aucune dépendance npm : Chrome est déjà installé, et le HTML
 * intermédiaire reste lisible si l'impression échoue.
 *
 * Le schéma du workflow (figure 1) est régénéré avant l'impression : le PDF ne
 * peut pas contenir une image plus ancienne que le schéma.
 *
 * Usage :
 *   node Doc/tools/build-report.mjs
 *   node Doc/tools/build-report.mjs --no-diagram   (réutilise l'image existante)
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildDiagram } from "./build-diagram.mjs";
import { printPdf } from "./headless.mjs";

const TOOLS_DIR = path.dirname(fileURLToPath(import.meta.url));
const DOC_DIR = path.resolve(TOOLS_DIR, "..");
const MD_FILE = path.join(DOC_DIR, "rapport-ci-cd.md");
const PDF_FILE = path.join(DOC_DIR, "rapport-ci-cd.pdf");
const HTML_FILE = path.join(os.tmpdir(), "rapport-ci-cd.html");

/* ------------------------------------------------------------- Markdown -> HTML */

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Gras, italique, code en ligne, liens. */
function inline(text) {
  const codes = [];
  let html = text.replace(/`([^`]+)`/g, (_, code) => {
    codes.push(code);
    return `\u0000${codes.length - 1}\u0000`;
  });
  html = escapeHtml(html);
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  html = html.replace(/&lt;(https?:\/\/[^&\s]+)&gt;/g, '<a href="$1">$1</a>');
  html = html.replace(/\u0000(\d+)\u0000/g, (_, index) => `<code>${escapeHtml(codes[Number(index)])}</code>`);
  return html;
}

const isTableSeparator = (line) => /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(line.trim());
const isBlockStart = (line) =>
  /^(#{1,4}\s|```|\||>\s?|-{3,}$|\s*[-*]\s|\s*\d+\.\s|<!--)/.test(line);

function renderTable(rows) {
  const cellsOf = (row) =>
    row
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((cell) => cell.trim());
  const head = cellsOf(rows[0]);
  const aligns = cellsOf(rows[1]).map((cell) => {
    if (cell.startsWith(":") && cell.endsWith(":")) return "center";
    if (cell.endsWith(":")) return "right";
    return "left";
  });
  const body = rows.slice(2);
  const th = head
    .map((cell, index) => `<th style="text-align:${aligns[index] ?? "left"}">${inline(cell)}</th>`)
    .join("");
  const trs = body
    .map((row) => {
      const cells = cellsOf(row);
      const tds = head
        .map((_, index) => `<td style="text-align:${aligns[index] ?? "left"}">${inline(cells[index] ?? "")}</td>`)
        .join("");
      return `      <tr>${tds}</tr>`;
    })
    .join("\n");
  return `    <table>
      <thead><tr>${th}</tr></thead>
      <tbody>
${trs}
      </tbody>
    </table>`;
}

/** Liste à un niveau (le rapport n'utilise pas de sous-liste). */
function renderList(items, ordered) {
  const tag = ordered ? "ol" : "ul";
  const entries = items
    .map((item) => {
      const content = item.html
        .replace(/^\[x\]\s*/i, '<span class="check">✓</span> ')
        .replace(/^\[ \]\s*/, '<span class="box">☐</span> ');
      return `      <li>${content}</li>`;
    })
    .join("\n");
  return `    <${tag}>
${entries}
    </${tag}>`;
}

/**
 * Convertit le Markdown du rapport en fragments HTML.
 * Sous-ensemble suffisant pour ce document : titres, tableaux, listes, code,
 * citations, images, séparateurs et sauts de page explicites.
 */
export function markdownToHtml(markdown, { baseDir, warnings = [] } = {}) {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  let index = 0;

  const image = (alt, src) => {
    const absolute = path.resolve(baseDir, src);
    if (!existsSync(absolute)) {
      warnings.push(`Image absente : ${src}`);
      return `<div class="missing"><strong>Capture à insérer</strong><br>${escapeHtml(src)}</div>`;
    }
    return `<figure><img src="${pathToFileURL(absolute).href}" alt="${escapeHtml(alt)}"></figure>`;
  };

  while (index < lines.length) {
    const line = lines[index];

    if (!line.trim()) {
      index += 1;
      continue;
    }

    if (/^<!--\s*pagebreak\s*-->$/i.test(line.trim())) {
      out.push('<div class="pagebreak"></div>');
      index += 1;
      continue;
    }

    if (line.trim().startsWith("```")) {
      const body = [];
      index += 1;
      while (index < lines.length && !lines[index].trim().startsWith("```")) {
        body.push(lines[index]);
        index += 1;
      }
      index += 1;
      out.push(`<pre><code>${escapeHtml(body.join("\n"))}</code></pre>`);
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      index += 1;
      continue;
    }

    if (/^-{3,}$/.test(line.trim())) {
      out.push("<hr>");
      index += 1;
      continue;
    }

    if (line.trim().startsWith("|") && index + 1 < lines.length && isTableSeparator(lines[index + 1])) {
      const rows = [];
      while (index < lines.length && lines[index].trim().startsWith("|")) {
        rows.push(lines[index]);
        index += 1;
      }
      out.push(renderTable(rows));
      continue;
    }

    const listMatch = line.match(/^(\s*)([-*]|\d+\.)\s+/);
    if (listMatch) {
      const ordered = /\d/.test(listMatch[2]);
      const itemPattern = ordered ? /^(\s*)\d+\.\s+(.*)$/ : /^(\s*)[-*]\s+(.*)$/;
      const items = [];
      while (index < lines.length) {
        const match = lines[index].match(itemPattern);
        if (match) {
          items.push({ depth: Math.floor(match[1].length / 2), html: inline(match[2]) });
          index += 1;
          continue;
        }
        // Suite du texte d'un item (ligne indentée sans nouveau marqueur).
        if (items.length > 0 && /^\s+\S/.test(lines[index]) && !isBlockStart(lines[index])) {
          items[items.length - 1].html += ` ${inline(lines[index].trim())}`;
          index += 1;
          continue;
        }
        break;
      }
      out.push(renderList(items, ordered));
      continue;
    }

    if (line.trim().startsWith(">")) {
      const body = [];
      while (index < lines.length && lines[index].trim().startsWith(">")) {
        body.push(lines[index].replace(/^\s*>\s?/, ""));
        index += 1;
      }
      out.push(`<blockquote>${inline(body.join(" "))}</blockquote>`);
      continue;
    }

    const onlyImage = line.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (onlyImage) {
      out.push(image(onlyImage[1], onlyImage[2]));
      index += 1;
      continue;
    }

    const paragraph = [];
    while (
      index < lines.length &&
      lines[index].trim() &&
      (!isBlockStart(lines[index]) || paragraph.length === 0)
    ) {
      if (paragraph.length > 0 && isBlockStart(lines[index])) break;
      paragraph.push(lines[index].trim());
      index += 1;
    }
    const text = paragraph.join(" ");
    const inlineImage = text.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    out.push(inlineImage ? image(inlineImage[1], inlineImage[2]) : `<p>${inline(text)}</p>`);
  }

  return out.join("\n");
}

/* --------------------------------------------------------------------- Gabarit */

const CSS = `
@page { size: A4; margin: 18mm 16mm 18mm 16mm; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body {
  margin: 0;
  font-family: "Segoe UI", Helvetica, Arial, sans-serif;
  font-size: 10.2pt;
  line-height: 1.5;
  color: #1e293b;
}
h1 {
  font-size: 26pt;
  line-height: 1.15;
  margin: 0 0 6mm 0;
  color: #0f172a;
  letter-spacing: -0.5pt;
}
h3 {
  font-size: 11pt;
  font-weight: 600;
  color: #334155;
  margin: 5mm 0 2mm 0;
}
h1 + h3 {
  font-size: 12.5pt;
  font-weight: 500;
  color: #475569;
  margin: 0 0 6mm 0;
}
h2 {
  font-size: 15pt;
  color: #0b4f9e;
  margin: 9mm 0 3mm 0;
  padding-bottom: 1.5mm;
  border-bottom: 1px solid #cbd5e1;
  page-break-after: avoid;
}
h4 { font-size: 10.5pt; margin: 5mm 0 2mm 0; }
p { margin: 0 0 3mm 0; }
ul, ol { margin: 0 0 3mm 0; padding-left: 6mm; }
li { margin-bottom: 1.2mm; }
strong { color: #0f172a; }
code {
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 8.8pt;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  border-radius: 3px;
  padding: 0.3mm 1.2mm;
}
pre {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-left: 3px solid #94a3b8;
  border-radius: 3px;
  padding: 3mm;
  overflow: hidden;
  page-break-inside: avoid;
}
pre code { background: none; border: none; padding: 0; font-size: 8.4pt; line-height: 1.35; }
table {
  width: 100%;
  border-collapse: collapse;
  margin: 2mm 0 4mm 0;
  font-size: 9pt;
}
th {
  background: #e8eef7;
  color: #0f172a;
  text-align: left;
  font-weight: 600;
  padding: 1.8mm 2mm;
  border: 1px solid #cbd5e1;
}
td {
  padding: 1.6mm 2mm;
  border: 1px solid #dbe3ec;
  vertical-align: top;
}
tr { page-break-inside: avoid; }
tr:nth-child(even) td { background: #f8fafc; }
hr { border: none; border-top: 1px solid #e2e8f0; margin: 5mm 0; }
blockquote {
  margin: 2mm 0 4mm 0;
  padding: 2mm 3mm;
  border-left: 3px solid #cbd5e1;
  color: #475569;
  font-style: italic;
}
a { color: #0b4f9e; text-decoration: none; }
figure { margin: 4mm 0 5mm 0; text-align: center; page-break-inside: avoid; }
figure img { max-width: 100%; border: 1px solid #e2e8f0; border-radius: 4px; }
.missing {
  border: 1.5px dashed #cbd5e1;
  border-radius: 4px;
  background: #f8fafc;
  color: #64748b;
  padding: 14mm 4mm;
  text-align: center;
  font-size: 9pt;
  page-break-inside: avoid;
}
.pagebreak { page-break-after: always; }
.check { color: #15803d; font-weight: bold; }
.box { color: #94a3b8; }
`;

/* ----------------------------------------------------------------------- main */

async function main() {
  const withDiagram = !process.argv.includes("--no-diagram");

  if (withDiagram) {
    await buildDiagram({ png: true });
  }

  const markdown = await readFile(MD_FILE, "utf8");
  const warnings = [];
  const body = markdownToHtml(markdown, { baseDir: DOC_DIR, warnings });

  const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>Rapport CI/CD — Todo App</title>
<style>${CSS}</style>
</head>
<body>
${body}
</body>
</html>
`;

  await mkdir(path.dirname(HTML_FILE), { recursive: true });
  await writeFile(HTML_FILE, html, "utf8");
  await printPdf({ htmlFile: pathToFileURL(HTML_FILE).href, pdfFile: PDF_FILE });

  console.log(`Source  : ${MD_FILE}`);
  console.log(`HTML    : ${HTML_FILE}`);
  console.log(`PDF     : ${PDF_FILE}`);
  for (const warning of warnings) console.warn(`Attention : ${warning}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
