import { resultCube, solvedLabel } from './result-link.js';

const formatDate = new Intl.DateTimeFormat('de-DE', { dateStyle: 'long', timeZone: 'Europe/Berlin' });

export function resultMarkup({ date, rows }) {
  const prettyDate = formatDate.format(new Date(date + 'T12:00:00Z'));
  const markup = rows.map((hints, index) => {
    const cells = hints.map(match => '<td class="result-cell"><span aria-hidden="true">' +
      resultCube(match) + '</span><span class="sr-only">' + (match ? 'Stimmt' : 'Abweichend') +
      '</span></td>').join('');
    return '<tr><th scope="row">' + (index + 1) + '</th>' + cells + '</tr>';
  }).join('');

  return `<p class="result-score">${solvedLabel(rows.length)}</p>
    <time datetime="${date}">${prettyDate}</time>
    <table class="result-table" aria-label="Hinweismuster">
      <thead><tr><th scope="col">Tipp</th><th scope="col">Klasse</th><th scope="col">Typ</th><th scope="col">Level</th><th scope="col">Fundort</th></tr></thead>
      <tbody>${markup}</tbody>
    </table>`;
}
