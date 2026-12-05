import assert from 'node:assert/strict';
import test from 'node:test';
import { generatePaletteName } from '../palette-name.mjs';

test('the same ordered hex palette always produces the same name', () => {
  const palette = ['#EE607D', '#E49A93', '#BA96B3', '#8493D4', '#58CBEA'];
  const name = generatePaletteName(palette);
  assert.equal(generatePaletteName([...palette]), name);
  assert.equal(generatePaletteName(palette.map(color => color.toLowerCase())), name);
});

test('neutral, single-hue and hue-wrap palettes have three nonempty words', () => {
  for (const palette of [
    ['#000000', '#888888', '#FFFFFF'],
    ['#6699CC', '#336699'],
    ['#FF0011', '#FF1100'],
  ]) assert.match(generatePaletteName(palette), /^[A-Z][a-z]+ [A-Z][a-z]+ [A-Z][a-z]+$/);

  const [, noun, motion] = generatePaletteName(['#FF0011', '#FF1100']).split(' ');
  assert.ok(['Ember', 'Ruby', 'Poppy'].includes(noun));
  assert.ok(['Drift', 'Glide', 'Sway', 'Float', 'Breath', 'Ripple'].includes(motion));
});

test('seeded random five-color palettes give a varied set of names', () => {
  let seed = 71832;
  const color = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return '#' + (seed >>> 8).toString(16).padStart(6, '0');
  };
  const names = new Set(Array.from({length: 1000}, () =>
    generatePaletteName(Array.from({length: 5}, color))));
  assert.ok(names.size >= 500, `Only ${names.size} distinct names`);
  for (const name of names) assert.match(name, /^[A-Z][a-z]+ [A-Z][a-z]+ [A-Z][a-z]+$/);
});
