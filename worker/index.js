import { readResultLink, resultCube, solvedLabel } from '../src/result-link.js';
import { resultMarkup } from '../src/result-markup.js';

const game = 'https://maxhenneberg.github.io/GuessFiesta/';

function gameLink(url) {
  const previews = url.searchParams.getAll('p');
  if (previews.length === 1 && /^[1-9]\d{0,8}$/.test(previews[0])) {
    return game + 'previews/pr-' + previews[0] + '/';
  }
  return game;
}

function previewText({ rows }) {
  const line = row => row.map(resultCube).join('');
  const summary = rows.slice(0, 10).map(line);
  if (rows.length === 11) summary.push(line(rows.at(-1)));
  else if (rows.length > 11) summary.push('…', line(rows.at(-1)));
  return [solvedLabel(rows.length), ...summary].join('&#10;');
}

function documentFor(url, result) {
  const home = gameLink(url);
  const title = result ? 'Geteiltes Monster-Ergebnis' : 'Ungültiger Ergebnislink';
  const description = result ? previewText(result) : 'Dieser Ergebnislink ist ungültig oder unvollständig.';
  return `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#10131f">
  <meta name="robots" content="noindex">
  <meta property="og:type" content="rich">
  <meta property="og:title" content="GuessFiesta · Monster">
  <meta property="og:description" content="${description}">
  <title>${title} · GuessFiesta</title>
  <link rel="icon" href="${home}favicon.png" type="image/png">
  <link rel="stylesheet" href="${home}styles.css">
</head>
<body>
  <header class="site-header">
    <div class="shell header-layout">
      <a class="brand" href="${home}"><span class="brand-mark" aria-hidden="true"></span>GuessFiesta</a>
      <span class="header-label">Das Fiesta-Online-Rätsel</span>
    </div>
  </header>
  <main class="shell content result-shell">
    <section class="play result-panel" aria-labelledby="result-title">
      <p class="category">Monster</p>
      <h1 id="result-title">Geteiltes Ergebnis</h1>
      ${result ? resultMarkup(result) : '<p id="invalid-result">' + description + '</p>'}
      <a class="result-action" href="${home}">Selbst spielen <span aria-hidden="true">→</span></a>
    </section>
  </main>
</body>
</html>`;
}

export default {
  fetch(request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const url = new URL(request.url);
    const result = readResultLink(url);
    return new Response(request.method === 'HEAD' ? null : documentFor(url, result), {
      status: result ? 200 : 400,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store, no-transform',
        'Content-Security-Policy': "default-src 'none'; style-src https://maxhenneberg.github.io; img-src https://maxhenneberg.github.io; base-uri 'none'; frame-ancestors 'none'",
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  },
};
