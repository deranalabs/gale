// The RUN OVER screen: the final numbers, the best score, the rank the score earned, the
// upgrades the run took, and one row per cycle the run lasted.
import { rankFor } from './score.js';

export function showRunReport(doc, report) {
  const $ = (id) => doc.getElementById(id);
  const { score, best, storms, isles, islesTotal = 3, upgrades = [], cycles, verdict, runs = 1, bestNew = false } = report;

  $('over-run').textContent = `RUN ${runs}`;
  $('over-verdict').textContent = verdict;
  $('over-score').textContent = String(score);
  $('over-best').textContent = bestNew ? `${best} · NEW` : String(best);
  $('over-storms').textContent = String(storms);
  $('over-isles').textContent = `${isles} / ${islesTotal}`;

  const rank = rankFor(score);
  $('over-rank').textContent = rank.title;
  $('over-rank-note').textContent = rank.note;

  $('over-upgrades').innerHTML =
    upgrades.length === 0
      ? '<span class="up-taken">none</span>'
      : upgrades
          .map((u) => `<span class="up-taken">${u.name}${u.count > 1 ? ` x${u.count}` : ''}</span>`)
          .join('');

  const body = $('over-cycles');
  body.innerHTML = cycles
    .map(
      (c) =>
        `<tr>` +
        `<td>${c.cycle}</td>` +
        `<td>${c.score}</td>` +
        `<td>${c.seeds}</td>` +
        `<td>${c.storms}</td>` +
        `<td>${c.contracts}</td>` +
        `<td>x${c.tier.toFixed(2)}</td>` +
        `</tr>`,
    )
    .join('');

  $('over-note').textContent =
    stormNote(storms) +
    ' The wind keeps a ledger: bank seeds early, roof your glass before the squall, and ride the tailwind while it lasts.';
}

function stormNote(storms) {
  if (storms <= 0) return 'No storm was survived: the first squall took you.';
  if (storms === 1) return 'One storm weathered. The next cycle hits harder.';
  return `${storms} storms weathered. The next cycle always hits harder.`;
}
