import { gameSuffix, maxAttempts, resultCategories, resultLabel, shareCardRevision } from '../src/result-link.js';
import { resultMarkup } from '../src/result-markup.js';
import { gameCategories as categories, categoryLabel, dayCardRevision, readDay, steps } from '../src/day-result.js';
import { dayLabel, flameNames } from '../src/streak.js';
import { previewHeight, previewWidth, renderDayImage, renderPreviewImage } from './preview-image.js';

const game = 'https://maxhenneberg.github.io/GuessFiesta/';
const invalidLink = 'Dieser Ergebnislink ist ungültig oder unvollständig.';

function gameLink(url) {
  const previews = url.searchParams.getAll('p');
  if (previews.length === 1 && /^[1-9]\d{0,8}$/.test(previews[0])) {
    return game + 'previews/pr-' + previews[0] + '/';
  }
  return game;
}

function socialMetadata(image, socialTitle, alt, description = '') {
  const imageUrl = image.href.replaceAll('&', '&amp;');

  return `<meta property="og:type" content="rich">
  <meta property="og:title" content="${socialTitle}">
  ${description ? '<meta property="og:description" content="' + description + '">' : ''}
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

function overviewMetadata(url, day, page, home) {
  const { streak, tier, results } = day;
  const title = 'GuessFiesta · ' + dayLabel(streak) + ' in Serie · ' + flameNames[tier];
  const description = categories.map(key => {
    const round = results.get(key);
    if (round && key === 'taler') {
      const score = round.difference ? round.difference.toLocaleString('de-DE') + ' Taler Abstand' : 'Volltreffer';
      return 'Taler All-In in Runde ' + round.stage + ', ' + score;
    }
    const score = !round ? 'nicht geteilt' : key === 'npc' ? steps(round.total)
      : round.solved ? round.rows.length + '/' + maxAttempts : 'nicht gelöst';
    return categoryLabel(key) + ' ' + score;
  }).join(' · ');
  // Forward only the validated snapshot. Keep the preview number out of image cache keys.
  const details = new URL('ergebnis/' + page + '.html', home);
  const params = page === 'tag' ? ['tag', 'von', ...categories] : ['r'];
  for (const key of [...params, 'streak', 'tier']) {
    if (url.searchParams.has(key)) details.searchParams.set(key, url.searchParams.get(key));
  }
  if (page === 'skill') details.searchParams.set('hinweis', 'zielart');
  const image = new URL('/preview.png', url.origin);
  image.search = details.search;
  if (page !== 'tag') image.searchParams.set('kategorie', page);
  image.searchParams.set('card', dayCardRevision);
  return {
    details: details.href.replaceAll('&', '&amp;'),
    markup: socialMetadata(image, title, title + '. ' + description, description),
    content: '<p class="result-score">' + title + '</p><p>' + description + '</p>',
  };
}

function legacyMetadata(url, result, label) {
  const socialTitle = 'GuessFiesta · ' + label;
  const alt = socialTitle + '. ' + resultLabel(result) +
    ' Grüne Felder zeigen Treffer, rote Felder Abweichungen.';
  const image = new URL('/preview.png', url.origin);
  image.searchParams.set('r', url.searchParams.get('r'));
  image.searchParams.set('card', shareCardRevision);
  return socialMetadata(image, socialTitle, alt);
}

function documentFor(url, result, category, crawler) {
  const home = gameLink(url);
  const overview = result?.streak ? overviewMetadata(url, result, category, home) : null;
  const label = overview ? 'Tagesübersicht' : resultCategories[category].label;
  const play = home + gameSuffix(result?.source ?? category);
  // Only the Pages origin can read the viewer's saved round. Keep legacy results standalone.
  const details = overview?.details ?? (result?.codes ? home + 'ergebnis/' + category + '.html?r=' + encodeURIComponent(url.searchParams.get('r')) : '');
  const title = overview ? 'Geteilte Tagesübersicht' : result ? 'Geteiltes ' + label + '-Ergebnis' : 'Ungültiger Ergebnislink';
  return `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#080e27">
  <meta name="robots" content="noindex">
  ${result ? overview?.markup ?? legacyMetadata(url, result, label) : ''}
  ${details && !crawler ? '<meta http-equiv="refresh" content="0;url=' + details + '">' : ''}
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
      ${result ? overview?.content ?? resultMarkup(result, category) : '<p id="invalid-result">' + invalidLink + '</p>'}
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
  return new Response(head ? null : result.streak ? await renderDayImage(result) : await renderPreviewImage(result.rows), {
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
    const keys = url.searchParams.getAll('kategorie');
    const multi = url.searchParams.has('tag');
    const category = multi ? 'tag' : keys[0] ?? 'monster';
    const valid = multi ? !keys.length : keys.length <= 1 && Object.hasOwn(resultCategories, category);
    const day = valid ? readDay(url, category) : null;
    const result = day?.streak ? day : multi ? null : day?.results.get(category);
    if (url.pathname === '/preview.png') return servePreview(result, head);
    const crawler = /Discordbot|Twitterbot/i.test(request.headers.get('user-agent'));
    return new Response(head ? null : documentFor(url, result, result ? category : 'monster', crawler), {
      status: result ? 200 : 400,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store, no-transform',
        'Vary': 'User-Agent',
        'Content-Security-Policy': "default-src 'none'; style-src https://maxhenneberg.github.io; img-src https://maxhenneberg.github.io; base-uri 'none'; frame-ancestors 'none'",
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  },
};
