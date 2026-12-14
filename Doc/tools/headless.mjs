/**
 * Pilote Chrome (ou Edge) en mode headless pour produire des images et des PDF.
 *
 * Pourquoi pas une bibliothèque : le projet n'a pas de générateur PDF en
 * dépendance, et Chrome est déjà installé sur les postes et les runners.
 * Aucun paquet npm à ajouter, donc rien à maintenir.
 *
 * Recherche du binaire : CHROME_PATH, puis les emplacements habituels
 * Windows / Linux / macOS.
 */
import { existsSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import os from "node:os";
import path from "node:path";

const execFileAsync = promisify(execFile);

const CANDIDATES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);

export function findBrowser() {
  const found = CANDIDATES.find((candidate) => existsSync(candidate));
  if (!found) {
    throw new Error(
      "Chrome/Edge introuvable. Installe Chrome ou définis CHROME_PATH vers le binaire.",
    );
  }
  return found;
}

function profileDir() {
  return path.join(os.tmpdir(), `rapport-cicd-chrome-${process.pid}`);
}

async function runChrome(args) {
  const bin = findBrowser();
  const full = [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-background-networking",
    `--user-data-dir=${profileDir()}`,
    ...args,
  ];
  try {
    await execFileAsync(bin, full, { maxBuffer: 32 * 1024 * 1024 });
  } catch (error) {
    const stderr = (error.stderr || "").toString().trim();
    throw new Error(`Chrome a échoué (${error.code ?? "inconnu"}) :\n${stderr || error.message}`);
  }
}

/**
 * Capture une page HTML en PNG.
 * @param {{ htmlFile: string, pngFile: string, width: number, height: number, scale?: number }} options
 */
export async function screenshot({ htmlFile, pngFile, width, height, scale = 2 }) {
  await runChrome([
    `--window-size=${width},${height}`,
    `--force-device-scale-factor=${scale}`,
    "--hide-scrollbars",
    `--screenshot=${pngFile}`,
    htmlFile,
  ]);
}

/**
 * Imprime une page HTML en PDF (format et marges viennent du CSS @page).
 * @param {{ htmlFile: string, pdfFile: string }} options
 */
export async function printPdf({ htmlFile, pdfFile }) {
  await runChrome([
    "--no-pdf-header-footer",
    "--print-to-pdf-no-header",
    "--run-all-compositor-stages-before-draw",
    "--virtual-time-budget=1000",
    `--print-to-pdf=${pdfFile}`,
    htmlFile,
  ]);
}
