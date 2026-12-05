import { fromHex, spaces } from './model.mjs?v=no-hue-badge';

const adjectives = [
  ['Quiet', 'Muted', 'Soft', 'Still', 'Subtle'],
  ['Deep', 'Dusky', 'Shadowed', 'Velvet', 'Inky'],
  ['Pale', 'Airy', 'Mistbound', 'Gossamer', 'Glowing'],
  ['Warm', 'Cool', 'Gentle', 'Mellow', 'Lucent'],
  ['Bright', 'Vivid', 'Lively', 'Radiant', 'Electric'],
];

const hueFamilies = [
  ['Ember', 'Ruby', 'Poppy'],
  ['Coral', 'Amber', 'Apricot', 'Copper'],
  ['Honey', 'Marigold', 'Citrus'],
  ['Fern', 'Jade', 'Clover'],
  ['Lagoon', 'Mint', 'Glacier'],
  ['Indigo', 'Cobalt', 'Sapphire'],
  ['Iris', 'Orchid', 'Lilac'],
  ['Slate', 'Ash', 'Pearl'],
];
const hueBoundaries = [15, 49, 70, 155, 195, 255, 345];

const motions = [
  ['Drift', 'Glide', 'Sway', 'Float', 'Breath', 'Ripple'],
  ['Flow', 'Current', 'Eddy', 'Weave', 'Sweep', 'Turn'],
  ['Orbit', 'Arc', 'Spiral', 'Waltz', 'Loop', 'Roll'],
  ['Surge', 'Cascade', 'Rush', 'Flare', 'Flight', 'Whirl'],
];

function pick(words, key) {
  // Hash each part with a distinct suffix to avoid coupling the three picks.
  let hash = 2166136261;
  for (const character of key) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return words[((hash ^ (hash >>> 16)) >>> 0) % words.length];
}

export function generatePaletteName(colors) {
  const hexes = colors.map(color => color.toUpperCase());
  const key = hexes.join(',');
  const hues = [];
  const weights = Array(hueFamilies.length - 1).fill(0);
  let saturation = 0, lightness = 0;
  for (const hex of hexes) {
    const [h, s, l] = spaces.hsl.coords(fromHex(hex));
    saturation += s;
    lightness += l;
    // Chroma discounts tints and shades whose hue contributes little visually.
    const chroma = s * (1 - Math.abs(l / 50 - 1));
    if (chroma < 8) continue;
    const band = hueBoundaries.findIndex(boundary => h < boundary);
    weights[Math.max(0, band)] += chroma;
    hues.push(h);
  }
  const averageS = saturation / (hexes.length || 1);
  const averageL = lightness / (hexes.length || 1);
  const mood = averageS < 22 ? 0 : averageL < 37 ? 1 : averageL > 69 ? 2 : averageS < 63 ? 3 : 4;
  const strongest = Math.max(...weights);
  const family = hues.length
    ? pick(weights.map((weight, index) => ({ weight, index })).filter(({ weight }) => weight === strongest), key + ':family').index
    : hueFamilies.length - 1;

  hues.sort((a, b) => a - b);
  // Remove the largest circular gap to find the shortest arc containing the hues.
  const spread = hues.length < 2 ? 0 : 360 - Math.max(hues[0] + 360 - hues.at(-1),
    ...hues.slice(1).map((hue, index) => hue - hues[index]));
  const motion = spread < 35 ? 0 : spread < 105 ? 1 : spread < 185 ? 2 : 3;
  return [pick(adjectives[mood], key + ':adjective'), pick(hueFamilies[family], key + ':noun'),
    pick(motions[motion], key + ':motion')].join(' ');
}
