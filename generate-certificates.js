const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

// ── Config ────────────────────────────────────────────────────────────────────
const HTML_FILE = path.resolve(__dirname, 'Certificado - Engenharia de Prompts e Uso Seguro de IA.html');
const PARTICIPANTS_FILE = path.join(__dirname, 'participants.json');
const OUTPUT_DIR = path.join(__dirname, 'certificados');

// ── Brazilian Portuguese title-case normalization ─────────────────────────────
const LOWER_WORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'com', 'a', 'o']);

function toProperName(name) {
  return name.trim().split(/\s+/).map((word, i) => {
    const lower = word.toLowerCase();
    if (i > 0 && LOWER_WORDS.has(lower)) return lower;
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }).join(' ');
}

// ── Safe filename (preserves accents, removes special chars) ─────────────────
function toSafeFilename(name) {
  return name
    .replace(/[<>:"/\\|?*]/g, '')
    .replace(/\s+/g, '_')
    .trim();
}

// ── Main ─────────────────────────────────────────────────────────────────────
(async () => {
  const participants = JSON.parse(fs.readFileSync(PARTICIPANTS_FILE, 'utf8'));

  if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR);

  console.log(`\n🎓 Gerando ${participants.length} certificados...\n`);

  const browser = await puppeteer.launch({ headless: 'new' });
  const fileUrl = 'file:///' + HTML_FILE.replace(/\\/g, '/');

  for (let i = 0; i < participants.length; i++) {
    const name = toProperName(participants[i]);
    console.log(`[${String(i + 1).padStart(2, '0')}/${participants.length}] ${name}`);

    const page = await browser.newPage();
    await page.goto(fileUrl, { waitUntil: 'networkidle0' });

    // Inject name and auto-fit font size for long names
    await page.evaluate((participantName) => {
      const nameEl = document.querySelector('.name');
      if (!nameEl) return;
      nameEl.textContent = participantName;

      let sizePt = 38;
      nameEl.style.fontSize = sizePt + 'pt';
      nameEl.style.whiteSpace = 'nowrap';

      while (nameEl.scrollWidth > nameEl.clientWidth && sizePt > 18) {
        sizePt -= 0.5;
        nameEl.style.fontSize = sizePt + 'pt';
      }

      // Wrap to two lines if still overflowing at minimum size
      if (nameEl.scrollWidth > nameEl.clientWidth) {
        nameEl.style.whiteSpace = 'normal';
        nameEl.style.fontSize = '22pt';
        nameEl.style.lineHeight = '1.15';
      }
    }, name);

    // Wait for fonts to fully render
    await page.evaluateHandle('document.fonts.ready');

    const pdfPath = path.join(OUTPUT_DIR, `Certificado_${toSafeFilename(name)}.pdf`);

    await page.pdf({
      path: pdfPath,
      format: 'A4',
      landscape: true,
      printBackground: true,
      margin: { top: 0, right: 0, bottom: 0, left: 0 }
    });

    await page.close();
  }

  await browser.close();

  console.log(`\n✅ Concluído! ${participants.length} PDFs salvos em: ./certificados/\n`);
})().catch(err => {
  console.error('\n❌ Erro:', err.message);
  process.exit(1);
});
