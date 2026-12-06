import { SHIP_PAINTS } from './data.js';

// Procedural 2D pixel-art sprite sheet compiled to offscreen canvases
// All ships face RIGHT (+X) so rotation matches atan2(vy, vx) directly.

const PALETTES = {
  drifter: {
    '.': null,
    'o': '#1f2b47',
    'b': '#4a6b94',
    'l': '#7fa8d4',
    'c': '#6be3d4',
    'e': '#f5c77e',
  },
  sentinel: {
    '.': null,
    'o': '#1e2740',
    'b': '#3b648f',
    'l': '#69a6db',
    'c': '#8bf5e6',
    'e': '#ff9e64',
    'a': '#e8c468',
  },
  molder: {
    '.': null,
    'o': '#2c241d',
    'b': '#8f6b3e',
    'l': '#d4a65e',
    'c': '#72e6d8',
    'e': '#ffb563',
    'a': '#5b677d',
  },
  lantern: {
    '.': null,
    'o': '#1c2f2d',
    'b': '#3a7a6c',
    'l': '#7ce38b',
    'c': '#c2ffdc',
    'e': '#74e3ff',
  },
  trader: {
    '.': null,
    'o': '#26293d',
    'b': '#647291',
    'l': '#9eb0d1',
    'c': '#ffd978',
    'e': '#7be0ff',
    'a': '#c78a4e',
  },
  pirate: {
    '.': null,
    'o': '#2b1821',
    'b': '#7d303f',
    'l': '#c95163',
    'c': '#ff9a62',
    'e': '#ff5c6c',
  },
  jammer: {
    '.': null,
    'o': '#241833',
    'b': '#64388a',
    'l': '#ab6fe0',
    'c': '#ff6b9d',
    'e': '#e056ff',
  },
  boss: {
    '.': null,
    'o': '#24131d',
    'b': '#6e2336',
    'l': '#bd425b',
    'c': '#ffd166',
    'e': '#ff4d6d',
    'a': '#483b54',
  },
  asteroid_common: {
    '.': null,
    'o': '#222838',
    'd': '#3c455c',
    'm': '#586480',
    'l': '#7d8ba8',
    'g': '#9db4d4',
  },
  asteroid_rich: {
    '.': null,
    'o': '#23243b',
    'd': '#3f4263',
    'm': '#5b608a',
    'l': '#8790bd',
    'g': '#6ef5d2',
    'y': '#ffd978',
  },
  wreck: {
    '.': null,
    'o': '#1d2230',
    'd': '#475066',
    'm': '#748099',
    'l': '#b0bcd4',
    'g': '#f2b86d',
  },
  crate: {
    '.': null,
    'o': '#2e2416',
    'd': '#8a642e',
    'l': '#f2c46d',
    'c': '#72f0dc',
  },
  station: {
    '.': null,
    'o': '#182036',
    'd': '#344469',
    'm': '#546b99',
    'l': '#8aa6d9',
    'c': '#6be3d4',
    'y': '#ffd978',
  },
};

const GRIDS = {
  drifter: [
    '....oo.........',
    '...obbo........',
    '..obllbo.......',
    '.eebllbbbo.....',
    '.eeblcccbbbo...',
    '..obllccbbbllo.',
    '..obllccbbbllo.',
    '.eeblcccbbbo...',
    '.eebllbbbo.....',
    '..obllbo.......',
    '...obbo........',
    '....oo.........',
  ],
  sentinel: [
    '.....ooo.......',
    '....obllo......',
    '..ooobllbo.....',
    '.eebbbllbbbo...',
    '..obllaccbbbo..',
    '.eebllacccbbllo',
    '.eebllacccbbllo',
    '..obllaccbbbo..',
    '.eebbbllbbbo...',
    '..ooobllbo.....',
    '....obllo......',
    '.....ooo.......',
  ],
  molder: [
    '...oooooo......',
    '..oabbbllo.....',
    '.oabllllbooo...',
    'eebllllbbblbo..',
    'eebllccbbb..oo.',
    'eebllccbbb.....',
    'eebllccbbb.....',
    'eebllccbbb..oo.',
    'eebllllbbblbo..',
    '.oabllllbooo...',
    '..oabbbllo.....',
    '...oooooo......',
  ],
  lantern: [
    '....ooooo......',
    '..ooblllboo....',
    '.obllcccblbo...',
    '.eblccbcclbo...',
    'eeblcbccbllbo..',
    'eeblcccccblbo..',
    'eeblcccccblbo..',
    'eeblcbccbllbo..',
    '.eblccbcclbo...',
    '.obllcccblbo...',
    '..ooblllboo....',
    '....ooooo......',
  ],
  trader: [
    '...oooo..oooo.....',
    '..oaaao.oaaaoo....',
    '.obbbboobbbblbo...',
    'eeblllooblllccbo..',
    'eeblllbbllllccblo.',
    'eeblllbbllllccblo.',
    'eeblllooblllccbo..',
    '.obbbboobbbblbo...',
    '..oaaao.oaaaoo....',
    '...oooo..oooo.....',
  ],
  pirate: [
    '......ooo......',
    '....oobllo.....',
    '..oobllbo..oo..',
    '.eebllbbbooblo.',
    '..obllccbbllbo.',
    '.eeblcccbbbo...',
    '.eeblcccbbbo...',
    '..obllccbbllbo.',
    '.eebllbbbooblo.',
    '..oobllbo..oo..',
    '....oobllo.....',
    '......ooo......',
  ],
  jammer: [
    '.....oo........',
    '...ooblo....oo.',
    '..obllbo..oobo.',
    '.eebllbbbobbo..',
    '..obllcccbbbo..',
    '.eeblccccbbllo.',
    '.eeblccccbbllo.',
    '..obllcccbbbo..',
    '.eebllbbbobbo..',
    '..obllbo..oobo.',
    '...ooblo....oo.',
    '.....oo........',
  ],
  boss: [
    '.......ooooo...........',
    '.....ooblllboo.........',
    '....obllbbllbo....oo...',
    '..ooobllabbllbo..oblo..',
    '.eebbbllabblllboobllbo.',
    '.eebllaaabbbllllblllbo.',
    '..obllaaabbbccclllllbo.',
    '.eebllbbbbbbccccbllbo..',
    '.eebllbbbbbcccccbbbo...',
    '..obllbbbbbbccccbllbo..',
    '.eebllaaabbbccclllllbo.',
    '.eebllaaabbbllllblllbo.',
    '.eebbbllabblllboobllbo.',
    '..ooobllabbllbo..oblo..',
    '....obllbbllbo....oo...',
    '.....ooblllboo.........',
    '.......ooooo...........',
  ],
  asteroid_common: [
    '....ooooo....',
    '..oodmmmdoo..',
    '.odmlllmmmdo.',
    '.odmlglmmddo.',
    'odmmlmmmmdddo',
    'odmmmmmdmdddo',
    'odmmmdmdgdddo',
    '.oddmdddmddo.',
    '.oodddddddoo.',
    '...ooooooo...',
  ],
  asteroid_rich: [
    '....ooooo....',
    '..oodmmmdoo..',
    '.odmlgglmmdo.',
    '.odmgglmmddo.',
    'odmmllmyydddo',
    'odmggmmyydddo',
    'odmmmdmdggddo',
    '.oddmdddmddo.',
    '.oodddddddoo.',
    '...ooooooo...',
  ],
  wreck: [
    '...ooo.......',
    '..odmlo..oo..',
    '.odmllmodmlo.',
    'odmglmmmdlo..',
    '.odmmddmmdo..',
    '..oodddmglmo.',
    '....oo.oddo..',
    '........oo...',
  ],
  crate: [
    '.oooooo.',
    'odlllllo',
    'odlccldo',
    'odlccldo',
    'oddddddo',
    '.oooooo.',
  ],
  station: [
    '.........oooooo.........',
    '.......oodmmmmddo.......',
    '......odmmllllmmdo......',
    '.....odmlccmmccmlo......',
    '....odmmlmmmmmmlmdo.....',
    '..ooodmmmdooooodmmdooo..',
    '.odmmmmmmo....ommmmmmdo.',
    'odmllccmdo.yy.odmccllmdo',
    'odmllccmdo.yy.odmccllmdo',
    '.odmmmmmmo....ommmmmmdo.',
    '..ooodmmmdooooodmmdooo..',
    '....odmmlmmmmmmlmdo.....',
    '.....odmlccmmccmlo......',
    '......odmmllllmmdo......',
    '.......oodmmmmddo.......',
    '.........oooooo.........',
  ],
};

const spriteCache = new Map();

export function getSprite(name, pixelSize = 2, paintId = null) {
  const paintKey = paintId && SHIP_PAINTS[paintId]?.map ? paintId : 'default';
  const key = `${name}_${pixelSize}_${paintKey}`;
  if (spriteCache.has(key)) return spriteCache.get(key);

  const grid = GRIDS[name] || GRIDS.drifter;
  const basePalette = PALETTES[name] || PALETTES.drifter;
  const paintOverride = paintKey !== 'default' ? SHIP_PAINTS[paintKey].map : null;
  const palette = paintOverride ? { ...basePalette, ...paintOverride } : basePalette;
  const h = grid.length;
  const w = grid[0].length;

  const canvas = document.createElement('canvas');
  canvas.width = w * pixelSize;
  canvas.height = h * pixelSize;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < h; y++) {
    const row = grid[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * pixelSize, y * pixelSize, pixelSize, pixelSize);
    }
  }

  spriteCache.set(key, canvas);
  return canvas;
}
