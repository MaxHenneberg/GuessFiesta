import { resultCube, solvedLabel } from './result-link.js';

const formatDate = new Intl.DateTimeFormat('de-DE', { dateStyle: 'long', timeZone: 'Europe/Berlin' });

export function resultMarkup({ date, rows }, category = 'monster') {
  const columns = category === 'gebiete' ? ['Typ', 'Level', 'Arten', 'Monster'] : ['Klasse', 'Typ', 'Level', 'Fundort'];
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
      <thead><tr><th scope="col">Tipp</th>${columns.map(label => '<th scope="col">' + label + '</th>').join('')}</tr></thead>
      <tbody>${markup}</tbody>
    </table>`;
}
