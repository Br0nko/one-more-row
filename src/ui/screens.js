import { LOOT, lootBlocked, lootLeft, REWARDS, roundInfo, stagesOf, targetsOf } from '../core/run.js';
import { tierOf } from '../core/effects.js';
import { pieceTier } from '../core/shop.js';
import { bossName, bossText, t } from './i18n.js';
import { drawPiece } from './renderer.js';
import { moduleTags, pieceTags, rich } from './rich.js';
import { createGhost, createIcon } from './sprites.js';

// Etappenansicht und Münzabrechnung zwischen den Runden.
const $ = (id) => document.getElementById(id);

export function drawMap(run) {
  $('map-stage').textContent = run.endless ? `${t('stage')} ${run.stage + 1}` : t('stageOf', { n: run.stage + 1, total: stagesOf(run).length });
  $('map-mode').hidden = !run.night && !run.endless;
  $('map-mode').textContent = [run.night && t('mode.night'), run.endless && t('endless')].filter(Boolean).join(' · ');
  $('map-rounds').replaceChildren(...targetsOf(run).map((_, i) => {
    const { target, boss, level } = roundInfo(run, i);
    const item = document.createElement('li');
    item.className = i < run.round ? 'done' : i === run.round ? 'now' : '';
    if (i === run.round) item.setAttribute('aria-current', 'step');
    const name = document.createElement('b');
    name.textContent = boss ? bossName(boss, level) : t('round', { n: i + 1 });
    const goal = document.createElement('i');
    goal.textContent = target;
    item.append(name, goal);
    if (boss) {
      item.classList.add('boss');
      const text = document.createElement('span');
      text.append(...rich(bossText(boss, level)));
      item.prepend(createGhost(boss, 44));
      item.append(text);
    }
    return item;
  }));
  $('map-coins').textContent = run.coins;
}

/** Bild, Name und Beschreibung einer Karte der Beute. */
function lootCard({ module, stone }, choice) {
  if (choice === 'module' && module) {
    return [createIcon('module', module, 32), [t(`module.${module}`), ...moduleTags(module)], t(`module.${module}.text`)];
  }
  if (choice === 'stone') {
    const canvas = document.createElement('canvas');
    drawPiece(canvas, stone, 8);
    return [canvas, [pieceTags(stone, true)], t(`ability.${stone.ability}.text`)];
  }
  const coin = document.createElement('i');
  coin.textContent = '●';
  return choice === 'coins'
    ? [coin, rich(t('loot.coins', { n: REWARDS.loot })), '']
    : [document.createElement('i'), [t('loot.module')], ''];
}

function drawLoot(run, pick) {
  $('loot').hidden = !run.loot;
  $('reward').classList.toggle('again', Boolean(run.loot?.taken));
  $('reward-next').hidden = Boolean(run.loot);
  $('loot').querySelector('h3').textContent = run.loot?.taken ? t('lootMore', { n: lootLeft(run) }) : t('loot');
  $('loot-cards').replaceChildren(...(run.loot ? LOOT : []).map((choice) => {
    const [picture, title, text] = lootCard(run.loot, choice);
    const reason = lootBlocked(run, choice);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'btn loot-card';
    card.dataset.loot = choice;
    card.style.setProperty('--i', LOOT.indexOf(choice));
    if (choice === 'module' && run.loot.module) card.dataset.rank = tierOf(run.loot.module);
    if (choice === 'stone') card.dataset.rank = pieceTier(run.loot.stone);
    card.disabled = reason !== null;
    const name = document.createElement('b');
    name.append(...title);
    const line = document.createElement('span');
    line.append(...rich(text));
    card.append(picture, name, line);
    if (reason) {
      const why = document.createElement('small');
      why.textContent = t(`reason.${reason}`);
      card.append(why);
    }
    card.addEventListener('click', () => pick(choice));
    return card;
  }));
}

/** pick(choice): Karte der Beute gewählt */
export function drawReward(run, pick) {
  drawLoot(run, pick);
  const { reward, current } = run;
  const { boss } = roundInfo(run);
  $('reward-title').textContent = t(boss ? 'coinsBoss' : 'won');
  $('reward-score').textContent = current.score;
  $('reward-target').textContent = current.config.target;
  const rows = [
    [t('coinsWin'), `+${reward.win} ●`],
    [t('coinsStones'), `+${reward.stones} ●`],
    reward.pennies > 0 && [t('coinsCleared'), `+${reward.pennies} ●`],
    reward.interest > 0 && [t('module.interest'), `+${reward.interest} ●`],
    reward.curses > 0 && [t('curseCost'), `−${reward.curses} ●`],
    [t('coinsTotal'), `${run.coins} ●`],
  ].filter(Boolean);
  $('reward-coins').replaceChildren(...rows.flatMap(([label, value], i) => {
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = value;
    for (const node of [dt, dd]) node.style.setProperty('--i', i);
    return [dt, dd];
  }));
}
