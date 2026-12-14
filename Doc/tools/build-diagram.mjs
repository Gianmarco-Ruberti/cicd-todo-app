#!/usr/bin/env node
/**
 * Schéma du workflow CI/CD — une seule source, trois sorties.
 *
 *   Doc/diagramme-workflow.drawio          -> éditable dans draw.io / diagrams.net
 *   Doc/img/rapport/diagramme-workflow.svg -> vectoriel, pour le web
 *   Doc/img/rapport/diagramme-workflow.png -> 2x, pour le rapport PDF
 *
 * Les positions et les flèches sont décrites une seule fois (LANES, NODES,
 * EDGES ci-dessous). Le .drawio et l'image sortent du même modèle : ils ne
 * peuvent pas diverger.
 *
 * Usage : node Doc/tools/build-diagram.mjs [--no-png]
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { screenshot } from "./headless.mjs";

const DOC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const OUT_DIR = path.join(DOC_DIR, "img", "rapport");
export const DRAWIO_FILE = path.join(DOC_DIR, "diagramme-workflow.drawio");

const KINDS = {
  trigger: { fill: "#dcfce7", stroke: "#15803d" },
  job: { fill: "#dbeafe", stroke: "#1d4ed8" },
  artifact: { fill: "#ede9fe", stroke: "#6d28d9" },
  deploy: { fill: "#ffedd5", stroke: "#c2410c" },
  guard: { fill: "#fef9c3", stroke: "#a16207" },
  legend: { fill: "#f8fafc", stroke: "#cbd5e1" },
};

/** Deux couloirs : la CI automatique et la mise en production manuelle. */
const LANES = [
  {
    id: "lane-ci",
    title: "CI / CD automatique (push ou pull request)",
    x: 10,
    y: 10,
    w: 440,
    h: 710,
  },
  {
    id: "lane-prod",
    title: "Mise en production manuelle (workflow_dispatch)",
    x: 500,
    y: 10,
    w: 420,
    h: 560,
  },
];

/** Boîtes : title = ligne en gras, lines = détails. */
const NODES = [
  {
    id: "n-push",
    kind: "trigger",
    x: 40,
    y: 60,
    w: 380,
    h: 50,
    title: "Push ou Pull request",
    lines: ["déclencheur du workflow ci.yml"],
  },
  {
    id: "n-install",
    kind: "job",
    x: 40,
    y: 145,
    w: 380,
    h: 80,
    title: "Install",
    lines: ["npm ci backend + frontend", "cache npm et binaire Cypress"],
  },
  {
    id: "n-back",
    kind: "job",
    x: 40,
    y: 265,
    w: 180,
    h: 100,
    title: "Backend",
    lines: ["npm audit", "ESLint", "Jest + couverture"],
  },
  {
    id: "n-front",
    kind: "job",
    x: 240,
    y: 265,
    w: 180,
    h: 100,
    title: "Frontend",
    lines: ["npm audit", "ESLint"],
  },
  {
    id: "n-build",
    kind: "artifact",
    x: 40,
    y: 405,
    w: 380,
    h: 70,
    title: "Build",
    lines: ["Vite build", "artefact frontend-dist"],
  },
  {
    id: "n-e2e",
    kind: "job",
    x: 40,
    y: 515,
    w: 380,
    h: 80,
    title: "E2E (matrice)",
    lines: ["Cypress sur chrome, firefox et edge", "backend NODE_ENV=test"],
  },
  {
    id: "n-deploy-test",
    kind: "deploy",
    x: 40,
    y: 635,
    w: 380,
    h: 70,
    title: "Déploiement test",
    lines: ["push sur main uniquement", "rsync + PM2 + healthcheck"],
  },
  {
    id: "n-dispatch",
    kind: "trigger",
    x: 530,
    y: 60,
    w: 360,
    h: 60,
    title: "Bouton Run workflow",
    lines: ["ref à déployer + confirmation DEPLOY"],
  },
  {
    id: "n-confirm",
    kind: "guard",
    x: 530,
    y: 160,
    w: 360,
    h: 50,
    title: "Garde-fou : confirmation",
    lines: ["saisie DEPLOY obligatoire"],
  },
  {
    id: "n-verify",
    kind: "job",
    x: 530,
    y: 245,
    w: 360,
    h: 70,
    title: "Vérifications du ref",
    lines: ["ESLint, Jest, Vite build"],
  },
  {
    id: "n-approve",
    kind: "guard",
    x: 530,
    y: 350,
    w: 360,
    h: 55,
    title: "Approbation",
    lines: ["environment: production"],
  },
  {
    id: "n-deploy-prod",
    kind: "deploy",
    x: 530,
    y: 440,
    w: 360,
    h: 90,
    title: "Déploiement production",
    lines: ["rsync + PM2 + healthcheck", "retour arrière : relancer un ancien tag"],
  },
  {
    id: "n-legend",
    kind: "legend",
    x: 500,
    y: 580,
    w: 420,
    h: 190,
    title: "Légende",
    align: "left",
    lines: [
      "Bleu : étape obligatoire (job)",
      "Vert : déclencheur",
      "Violet : artefact partagé entre jobs",
      "Orange : déploiement",
      "Jaune : garde-fou ou approbation",
      "Flèche : dépendance `needs` :",
      "un job rouge bloque tout ce qui suit",
    ],
  },
];

/** Dépendances (champ `needs` des workflows). */
const EDGES = [
  ["n-push", "n-install"],
  ["n-install", "n-back"],
  ["n-install", "n-front"],
  ["n-back", "n-build"],
  ["n-front", "n-build"],
  ["n-build", "n-e2e"],
  ["n-e2e", "n-deploy-test"],
  ["n-dispatch", "n-confirm"],
  ["n-confirm", "n-verify"],
  ["n-verify", "n-approve"],
  ["n-approve", "n-deploy-prod"],
];

const WIDTH =
  Math.max(
    ...LANES.map((lane) => lane.x + lane.w),
    ...NODES.map((node) => node.x + node.w),
  ) + 10;
// Hauteur calculée sur les couloirs ET les boîtes : une boîte qui dépasse le
// couloir doit rester dans le cadre, sinon l'export la coupe.
const HEIGHT =
  Math.max(
    ...LANES.map((lane) => lane.y + lane.h),
    ...NODES.map((node) => node.y + node.h),
  ) + 10;

const nodeById = new Map(NODES.map((node) => [node.id, node]));

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* ------------------------------------------------------------------ draw.io */

function drawioNode(node) {
  const { fill, stroke } = KINDS[node.kind];
  const align = node.align === "left" ? "align=left;spacingLeft=12;" : "";
  const style = [
    "rounded=1",
    "whiteSpace=wrap",
    "html=1",
    `fillColor=${fill}`,
    `strokeColor=${stroke}`,
    "strokeWidth=1.5",
    "fontSize=12",
    "fontColor=#0f172a",
    "spacing=6",
    "arcSize=10",
    node.align === "left" ? "verticalAlign=top" : "",
    align,
  ]
    .filter(Boolean)
    .join(";");
  const value = [node.title, ...node.lines].join("\n").replace(/\n/g, "&#10;");
  return `        <mxCell id="${node.id}" value="${escapeXml(value)}" style="${style};" vertex="1" parent="1">
          <mxGeometry x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" as="geometry" />
        </mxCell>`;
}

function drawioLane(lane) {
  const style =
    "rounded=1;whiteSpace=wrap;html=1;fillColor=none;strokeColor=#94a3b8;dashed=1;" +
    "strokeWidth=1.5;verticalAlign=top;align=left;spacingLeft=14;spacingTop=8;" +
    "fontSize=13;fontStyle=1;fontColor=#475569;";
  return `        <mxCell id="${lane.id}" value="${escapeXml(lane.title)}" style="${style}" vertex="1" parent="1">
          <mxGeometry x="${lane.x}" y="${lane.y}" width="${lane.w}" height="${lane.h}" as="geometry" />
        </mxCell>`;
}

function drawioEdge(from, to, index) {
  const style =
    "edgeStyle=orthogonalEdgeStyle;rounded=1;html=1;strokeColor=#475569;" +
    "strokeWidth=1.5;endArrow=block;endFill=1;exitX=0.5;exitY=1;entryX=0.5;entryY=0;";
  return `        <mxCell id="e-${index}" style="${style}" edge="1" parent="1" source="${from}" target="${to}">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>`;
}

export function buildDrawio() {
  const cells = [
    ...LANES.map(drawioLane),
    ...EDGES.map(([from, to], index) => drawioEdge(from, to, index)),
    ...NODES.map(drawioNode),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<!--
  Schéma du workflow CI/CD du projet cicd-todo-app.
  Fichier éditable avec draw.io / diagrams.net (ouvrir, puis File > Open From).
  Généré par Doc/tools/build-diagram.mjs : ne pas éditer à la main, modifier
  les tableaux LANES / NODES / EDGES du script.
-->
<mxfile host="app.diagrams.net" type="device">
  <diagram id="workflow-cicd" name="Workflow CI/CD">
    <mxGraphModel dx="1000" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="826" math="0" shadow="0">
      <root>
        <mxCell id="0" />
        <mxCell id="1" parent="0" />
${cells.join("\n")}
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
`;
}

/* ---------------------------------------------------------------------- SVG */

function svgTextBlock(node) {
  const centerX = node.align === "left" ? node.x + 14 : node.x + node.w / 2;
  const anchor = node.align === "left" ? "start" : "middle";
  const titleSize = 12.5;
  const lineSize = 11;
  const titleHeight = 17;
  const lineHeight = 14;
  const total = titleHeight + node.lines.length * lineHeight;
  const startY = node.y + (node.h - total) / 2 + titleSize;

  const parts = [
    `<text x="${centerX}" y="${startY}" text-anchor="${anchor}" font-size="${titleSize}" font-weight="bold" fill="#0f172a">${escapeXml(
      node.title,
    )}</text>`,
  ];
  node.lines.forEach((line, index) => {
    parts.push(
      `<text x="${centerX}" y="${startY + titleHeight + index * lineHeight}" text-anchor="${anchor}" font-size="${lineSize}" fill="#334155">${escapeXml(
        line,
      )}</text>`,
    );
  });
  return parts.join("\n");
}

function svgEdge(from, to) {
  const a = nodeById.get(from);
  const b = nodeById.get(to);
  const x1 = a.x + a.w / 2;
  const y1 = a.y + a.h;
  const x2 = b.x + b.w / 2;
  const y2 = b.y;
  const points =
    Math.abs(x1 - x2) < 1
      ? `M ${x1} ${y1} V ${y2}`
      : (() => {
          const midY = y1 + (y2 - y1) / 2;
          return `M ${x1} ${y1} V ${midY} H ${x2} V ${y2}`;
        })();
  return `    <path d="${points}" fill="none" stroke="#475569" stroke-width="1.6" marker-end="url(#arrow)" />`;
}

export function buildSvg() {
  const lanes = LANES.map(
    (lane) => `    <g>
      <rect x="${lane.x}" y="${lane.y}" width="${lane.w}" height="${lane.h}" rx="10" fill="none" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="7 5" />
      <text x="${lane.x + 14}" y="${lane.y + 24}" font-size="13" font-weight="bold" fill="#475569">${escapeXml(
        lane.title,
      )}</text>
    </g>`,
  ).join("\n");

  const nodes = NODES.map((node) => {
    const { fill, stroke } = KINDS[node.kind];
    return `    <g>
      <rect x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="1.5" />
${svgTextBlock(node)}
    </g>`;
  }).join("\n");

  const edges = EDGES.map(([from, to]) => svgEdge(from, to)).join("\n");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" font-family="Helvetica, Arial, sans-serif">
  <defs>
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#475569" />
    </marker>
  </defs>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="#ffffff" />
${lanes}
${edges}
${nodes}
</svg>
`;
}

/* ---------------------------------------------------------------------- PNG */

async function buildPng(svg, pngFile) {
  const htmlFile = path.join(os.tmpdir(), "diagramme-workflow.html");
  const html = `<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><title>Workflow CI/CD</title>
<style>html,body{margin:0;padding:0;background:#fff}svg{display:block}</style></head>
<body>${svg}</body>
</html>
`;
  await writeFile(htmlFile, html, "utf8");
  await screenshot({
    htmlFile: pathToFileURL(htmlFile).href,
    pngFile,
    width: WIDTH,
    height: HEIGHT,
    scale: 2,
  });
}

/* --------------------------------------------------------------------- main */

export async function buildDiagram({ png = true, quiet = false } = {}) {
  await mkdir(OUT_DIR, { recursive: true });

  const drawio = buildDrawio();
  const svg = buildSvg();
  const svgFile = path.join(OUT_DIR, "diagramme-workflow.svg");
  const pngFile = path.join(OUT_DIR, "diagramme-workflow.png");

  await writeFile(DRAWIO_FILE, drawio, "utf8");
  await writeFile(svgFile, svg, "utf8");
  if (png) await buildPng(svg, pngFile);

  if (!quiet) {
    console.log(`draw.io : ${DRAWIO_FILE}`);
    console.log(`SVG     : ${svgFile}`);
    if (png) console.log(`PNG     : ${pngFile}`);
  }

  return { drawio: DRAWIO_FILE, svg: svgFile, png: png ? pngFile : null };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  buildDiagram({ png: !process.argv.includes("--no-png") }).catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
