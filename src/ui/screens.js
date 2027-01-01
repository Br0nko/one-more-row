import { LOOT, lootBlocked, lootLeft, REWARDS, roundInfo, stagesOf, targetsOf } from '../core/run.js';
import { offerTier } from '../core/shop.js';
import { bossName, bossText, t } from './i18n.js';
import { described, rich } from './rich.js';
import { button, el, face, kindLabel, showDetail } from './shop.js';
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

/** Eine Karte der Beute, aufgebaut wie im Shop: Die Karte öffnet die Details, der Knopf nimmt sie. Münzen erklären sich selbst. */
function lootCard(run, choice, pick) {
  const { module, stone } = run.loot;
  const item = { module: module && { kind: 'module', id: module }, stone: { ...stone, kind: 'stone', id: undefined } }[choice];
  const reason = lootBlocked(run, choice);
  const why = reason && t(`reason.${reason}`);
  const card = el('div', `loot-card${reason ? ' blocked' : ''}`);
  card.dataset.loot = choice;
  card.style.setProperty('--i', LOOT.indexOf(choice));
  if (item) {
    const { picture, title, text, name } = face(item, true);
    const open = () => showDetail(run, item, { label: why ?? t('take'), reason, run: () => pick(choice) });
    card.dataset.rank = offerTier(item);
    card.append(button(`look-${choice}`, picture, open, { className: 'picture', name: `${t('details')}: ${name}` }),
      el('span', 'kind', ...kindLabel(item)), el('b', '', ...title), ...(text ? [el('p', '', ...described(text))] : []));
    card.addEventListener('click', ({ target }) => {
      if (!target.closest('button')) open();
    });
  } else {
    card.append(el('i', '', choice === 'coins' ? '●' : ''), el('b', '', ...(choice === 'coins' ? rich(t('loot.coins', { n: REWARDS.loot })) : [t('loot.module')])));
  }
  if (reason) card.append(el('small', '', why));
  card.append(button(`take-${choice}`, t('take'), () => pick(choice), {
    disabled: reason !== null, className: 'take', name: `${t('take')}: ${card.querySelector('b').textContent}`,
  }));
  return card;
}

function drawLoot(run, pick) {
  $('loot').hidden = !run.loot;
  $('reward').classList.toggle('again', Boolean(run.loot?.taken));
  $('reward-next').hidden = Boolean(run.loot);
  $('loot').querySelector('h3').textContent = run.loot?.taken ? t('lootMore', { n: lootLeft(run) }) : t('loot');
  $('loot-cards').replaceChildren(...(run.loot ? LOOT : []).map((choice) => lootCard(run, choice, pick)));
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
