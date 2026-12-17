import { gameSuffix, readResultLink, resultCategories, resultLabel, shareCardRevision } from '../src/result-link.js';
import { resultMarkup } from '../src/result-markup.js';
import { previewHeight, previewWidth, renderPreviewImage } from './preview-image.js';

const game = 'https://maxhenneberg.github.io/GuessFiesta/';
const invalidLink = 'Dieser Ergebnislink ist ungültig oder unvollständig.';

function gameLink(url) {
  const previews = url.searchParams.getAll('p');
  if (previews.length === 1 && /^[1-9]\d{0,8}$/.test(previews[0])) {
    return game + 'previews/pr-' + previews[0] + '/';
  }
  return game;
}

function socialMetadata(url, result, label) {
  const socialTitle = 'GuessFiesta · ' + label;
  const alt = socialTitle + '. ' + resultLabel(result) +
    ' Grüne Felder zeigen Treffer, rote Felder Abweichungen.';
  const image = new URL('/preview.png', url.origin);
  image.searchParams.set('r', url.searchParams.get('r'));
  image.searchParams.set('card', shareCardRevision);
  const imageUrl = image.href.replaceAll('&', '&amp;');

  return `<meta property="og:type" content="rich">
  <meta property="og:title" content="${socialTitle}">
  <meta property="og:image" content="${imageUrl}">
  <meta property="og:image:type" content="image/png">
  <meta property="og:image:width" content="${previewWidth}">
  <meta property="og:image:height" content="${previewHeight}">
  <meta property="og:image:alt" content="${alt}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${socialTitle}">
  <meta name="twitter:image" content="${imageUrl}">
  <meta name="twitter:image:alt" content="${alt}">`;
}

function documentFor(url, result, category) {
  const home = gameLink(url);
  const { label } = resultCategories[category];
  const play = home + gameSuffix(category);
  // Only the Pages origin can read the viewer's saved round. Keep legacy results standalone.
  const details = result?.codes ? home + 'ergebnis/' + category + '.html?r=' + encodeURIComponent(url.searchParams.get('r')) : '';
  const title = result ? 'Geteiltes ' + label + '-Ergebnis' : 'Ungültiger Ergebnislink';
  return `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#080e27">
  <meta name="robots" content="noindex">
  ${result ? socialMetadata(url, result, label) : ''}
  ${details ? '<meta http-equiv="refresh" content="0;url=' + details + '">' : ''}
  <title>${title} · GuessFiesta</title>
  <link rel="icon" href="${home}favicon.png" type="image/png">
  <link rel="stylesheet" href="${home}styles.css">
</head>
<body>
  <header class="site-header">
    <div class="shell header-layout">
      <a class="brand" href="${play}"><span class="brand-mark" aria-hidden="true"></span>GuessFiesta</a>
      <span class="header-label">Das Fiesta-Online-Rätsel</span>
    </div>
  </header>
  <main class="shell content result-shell">
    <section class="play result-panel" aria-labelledby="result-title">
      <p class="category">${label}</p>
      <h1 id="result-title">Geteiltes Ergebnis</h1>
      ${result ? resultMarkup(result, category) : '<p id="invalid-result">' + invalidLink + '</p>'}
      <a class="result-action" href="${details || play}">${details ? 'Ergebnis öffnen' : 'Selbst spielen'} <span aria-hidden="true">→</span></a>
    </section>
  </main>
</body>
</html>`;
}

async function servePreview(result, head) {
  if (!result) {
    return new Response(head ? null : invalidLink, {
      status: 400,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  return new Response(head ? null : await renderPreviewImage(result.rows), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=86400, no-transform',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export default {
  fetch(request) {
    const head = request.method === 'HEAD';
    if (request.method !== 'GET' && !head) {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const url = new URL(request.url);
    if (url.pathname === '/robots.txt') {
      return new Response(head ? null : 'User-agent: *\nDisallow:\n', {
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
    // Older monster links have no category. Reject ambiguous links rather than mislabeling a card.
    const categories = url.searchParams.getAll('kategorie');
    const category = categories[0] ?? 'monster';
    const valid = categories.length <= 1 && Object.hasOwn(resultCategories, category);
    const result = valid ? readResultLink(url) : null;
    if (url.pathname === '/preview.png') return servePreview(result, head);
    return new Response(head ? null : documentFor(url, result, valid ? category : 'monster'), {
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
