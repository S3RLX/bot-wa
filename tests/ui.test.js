import './helpers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createUi, compact, ago, truncate, code, table, chart } from '../src/lib/ui.js';

test('card per tema, baris kosong dilewati, multi-baris berprefix', () => {
  const rows = [['Nama', 'Budi'], ['Kosong', null], ['Kosong2', ''], 'bebas', ['Bio', 'a\nb']];
  const fancy = createUi('fancy').card('Judul', rows);
  assert.equal(fancy, ['╭──「 *Judul* 」', '│ ◦ *Nama:* Budi', '│ bebas', '│ ◦ *Bio:* a', '│ b', '╰──────────────'].join('\n'));
  assert.ok(createUi('classic').card('J', rows).startsWith('┏━━ *J* ━━\n┃ • *Nama:* Budi'));
  assert.equal(createUi('minimal').card('J', [['A', 1]]), '*J*\n• *A:* 1');
  assert.equal(createUi('tidak-ada').card('J', []).startsWith('╭'), true);   // fallback ke fancy
  assert.ok(createUi('minimal', 'by bot').card('J', []).endsWith('_by bot_'));
});

test('helper: compact, ago, truncate, code, table, chart', () => {
  assert.equal(compact(1234), '1.2K');
  assert.equal(compact(5_600_000), '5.6M');
  assert.equal(ago(0, 30_000), 'baru saja');
  assert.equal(ago(0, 3 * 3600_000), '3 jam lalu');
  assert.equal(ago(0, 800 * 86400_000), '2 tahun lalu');
  assert.equal(truncate('a  b\nc', 10), 'a b c');
  assert.equal(truncate('x'.repeat(20), 5), 'xxxx…');
  assert.equal(code('a```b'), '```\na´´´b\n```');
  assert.equal(table(['A', 'Bb'], [['xxx', 1]]), '```\nA    Bb\n───  ──\nxxx  1\n```');
  assert.equal(chart([{ label: 'JS', value: 3 }, { label: 'Go', value: 1 }], { width: 4 }), 'JS ▰▰▰▱ 75%\nGo ▰▱▱▱ 25%');
});
