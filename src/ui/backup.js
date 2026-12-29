import { t } from './i18n.js';
import { importCode, progressCode, resetProgress } from './progress.js';

// Sicherung in den Optionen: Freischaltungen mitnehmen oder zurücksetzen.
const $ = (id) => document.getElementById(id);

let confirming = false; // „Wirklich löschen?“ steht auf der Taste

function drawReset() {
  $('reset').textContent = t(confirming ? 'resetConfirm' : 'reset');
  $('reset').classList.toggle('danger', confirming);
}

export function drawBackup() {
  confirming = false;
  drawReset();
  $('code-own').value = progressCode();
  $('code-copy').textContent = t('copy');
  $('code-result').textContent = '';
}

$('code-copy').addEventListener('click', async () => {
  $('code-own').select();
  try {
    await navigator.clipboard.writeText($('code-own').value);
    $('code-copy').textContent = t('labCopied');
  } catch {
    $('code-copy').textContent = t('codeManual'); // ohne https keine Zwischenablage, Text ist markiert
  }
});
$('code-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const added = importCode($('code-input').value);
  if (added !== null) {
    $('code-input').value = '';
    drawBackup();
  }
  $('code-result').textContent = added === null ? t('codeWrong') : t('codeDone', { n: added });
});

/** onReset: beendet den laufenden Run, der sonst sofort wieder Aufgaben erfüllen würde. */
export function bindReset(onReset) {
  $('reset').addEventListener('click', () => {
    if (!confirming) {
      confirming = true;
      drawReset();
      return;
    }
    resetProgress();
    onReset();
    drawBackup();
    $('code-result').textContent = t('resetDone');
  });
}
