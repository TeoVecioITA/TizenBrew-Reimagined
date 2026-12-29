// The icons of the apps, drawn by hand after the real ones.
import { CONDENSED, at, blur, box, circle, clip, glow, line, middle, path, shade, squircle, starOfDots, text, turnArrow } from './kit.js';

const white = '#eef3ff';
const smile = (width, colour = white) => line(`M${-width} 0Q0 ${width * 0.62} ${width * 0.86} ${width * 0.08}`, colour, 3) + line(`M${width * 0.55} ${-width * 0.06}L${width * 0.98} ${-width * 0.1}L${width * 0.86} ${width * 0.32}`, colour, 2.6);
export const disney = (colour = white) => line('M-20 -13Q2 -34 24 -4', colour, 1.8) + middle(-3, 13, 'Disney', 18, { fill: colour, weight: 700, font: "'Segoe Script','Comic Sans MS',cursive", width: 50 }) + line('M27 7H35M31 3V11', colour, 2);
export const prime = (colour = white) => middle(0, -8, 'prime', 24, { fill: colour, width: 58 }) + middle(0, 13, 'video', 24, { fill: colour, width: 56 }) + at(0, 22, 1, smile(26, colour));
export const netflix = (colour, width) => middle(0, width * 0.13, 'NETFLIX', width * 0.36, { fill: colour, weight: 700, font: CONDENSED, width });
const apple = path('M5 -9C2 -9 1 -7.5 -1 -7.5S-4 -9 -7 -9C-12 -9 -15 -4 -15 1C-15 8 -10 14 -7 14C-4.500 14 -4 12.500 -1 12.500S2.500 14 5 14C8 14 10.500 10 12 6.500C8 5 7 -2 11 -5C9.500 -7.500 7 -9 5 -9ZM-1 -9.500C-1.500 -14 2.500 -17.500 6 -18C6.500 -13.500 3 -9.500 -1 -9.500Z', white);

// The app icons on the Home screen of the TV, around 0,0 and 92 wide.
export const homeApps = {
    netflix: squircle(48, '#dfe6fb') + netflix('#d3122c', 78),
    prime: squircle(47, '#0a5cf5') + prime(),
    disney: shade(['#0d3a86', '#0c7fc0', '#16c3e0'], 'down', paint => squircle(46, paint)) + disney(),
    now: shade(['#0a9bb8', '#0c8ca6', '#076680'], 'slant', paint => squircle(46, paint)) + path('M-16 44L-2 6L6 6L4 46Z', '#5fd6e2', 'opacity=".28"') + middle(0, 12, 'NOW', 32, { fill: white, weight: 900, width: 72, more: 'font-style="italic"' }),
    appleTv: squircle(46, '#04060d') + at(-13, 1, 0.72, apple) + text(-1, 9, 'tv', 28, { fill: white, weight: 600 }),
    youtube: squircle(46, '#dfe6fb') + box(-37, -8, 24, 17, 5, '#f3122b') + path('M-28 -4L-20 0.500L-28 5Z', white) + text(-10, 7, 'YouTube', 20, { fill: '#262a35', weight: 600, font: CONDENSED, width: 48 }),
    bixby: shade(['#0a8cf8', '#1c34f0', '#5a14f0'], 'slant', paint => squircle(46, paint)) + path('M-20 -30H-8C-5 -30 -3 -28 -3 -25V-18C8 -28 20 -20 20 -10C20 2 11 10 0 10C-11 10 -20 2 -20 -10Z', '#dfe8ff') + circle(5, -9, 9, '#2447f2') + middle(0, 29, 'Bixby', 16, { fill: white }),
    qvc: squircle(46, '#365da6') + box(-27, -8, 16, 16, 1, 'none', 'stroke="#f0b8c8" stroke-width="1.600"') + middle(-19, 5, 'Q', 13, { fill: white }) + text(-8, 5, 'QVC+', 15, { fill: white, weight: 500, width: 35 }),
    smartThings: shade(['#18a4fa', '#0b62f5'], 'down', paint => squircle(47, paint)) + at(0, -10, 1, starOfDots(20, white, 3)) + circle(20, -30, 8.5, '#1360b8') + at(20, -29.5, 1, turnArrow(4, white, 1.6)) + middle(0, 27, 'SmartThings', 12.5, { fill: white, width: 68 }),
    browser: shade(['#2a5cf6', '#3a22ee'], 'down', paint => squircle(47, paint)) + circle(0, -12, 20, '#e8edff') + shade(['#a9a0f5', '#52d6d2'], 'right', paint => `<ellipse cx="0" cy="-11" rx="29" ry="7" fill="${paint}" transform="rotate(-45 0 -11)"/>`) + path('M-14 -26A20 20 0 0 1 17 -22L-9 4A20 20 0 0 1 -14 -26Z', '#e8edff') + middle(0, 27, 'Browser', 15, { fill: white, width: 57 }),
    promotion: shade(['#1fa8d6', '#17bcd0'], 'down', paint => squircle(47, paint)) + box(-21, -25, 19, 14, 2, white) + box(2, -25, 19, 14, 2, white) + box(-17, -8, 15, 18, 2, white) + box(2, -8, 15, 18, 2, white) + line('M-2 -26C-6 -36 -16 -34 -13 -27M2 -26C6 -36 16 -34 13 -27', white, 3) + middle(0, 23, 'Samsung', 12.5, { fill: white, width: 53 }) + middle(0, 35, 'Promotion', 12.5, { fill: white, width: 58 }),
    gallery: shade(['#c41af0', '#ee1a90', '#f59a1c'], 'right', paint => `<g transform="rotate(-35)">${squircle(1, 'none')}</g>${squircle(47, paint)}`) + [0, 60, 120, 180, 240, 300].map(turn => `<ellipse cx="0" cy="-26" rx="7.500" ry="12" fill="${white}" transform="rotate(${turn} 0 -13)"/>`).join('') + circle(0, -13, 5, '#f0932b') + middle(0, 27, 'Gallery', 15, { fill: white, width: 50 })
};

const slices = (r, colour, width) => [0, 45, 90, 135].map(turn => `<path d="M0 ${-r}V${r}" stroke="${colour}" stroke-width="${width}" transform="rotate(${turn})"/>`).join('');

// The large tiles of the App Settings page, 250 by 250 from the top left corner.
export const tiles = {
    moonlight: (focused = false) => (focused ? '' : box(0, 0, 253, 252, 12, '#23243a')) + circle(127, 97, 73, '#5f7fb0') + circle(127, 97, 55, '#dbe6fb') + at(127, 97, 1, slices(56, '#2b3553', 3.6)) + middle(127, 201, 'MOONLIGHT', 29, { width: 170, weight: 700 }) + middle(127, 224, 'GAME STREAMING', 15.5, { width: 138, weight: 700 }),
    youtube: box(0, 0, 253, 250, 12, '#e6ecfa') + box(37, 67, 180, 117, 30, '#fa0319') + path('M109 92L164 125L109 159Z', '#e6ecfa'),
    tizenBrew: shade(['#38c3ea', '#3aa6dc', '#4a78d6'], 'down', paint => box(0, 0, 249, 249, 12, paint))
        + line('M168 103H184C199 103 206 111 206 125V163C206 180 198 188 184 188H168', '#1e4274', 20) + line('M168 118H178C185 118 188 121 188 128V161C188 169 185 173 178 173H168', '#1e4274', 13)
        + line('M168 110H181C193 110 197 116 197 126V162C197 175 192 180 181 180H168', '#f7a53a', 8)
        + shade(['#f3b04a', '#f0854a'], 'down', paint => path('M52 78H162V196C162 210 154 217 142 217H72C60 217 52 210 52 196Z', paint, 'stroke="#1e4274" stroke-width="9"'))
        + path('M58 82C44 84 38 74 40 66C42 57 52 54 60 58C62 46 74 46 80 52C82 36 98 28 112 33C124 36 130 44 131 54C146 56 152 68 148 80C146 98 124 108 118 90C112 82 106 84 104 92C100 104 88 100 86 90C80 80 72 82 58 82Z', '#f3cdb4', 'stroke="#1e4274" stroke-width="8" stroke-linejoin="round"')
        + [[70, 116, 6], [107, 138, 10], [77, 162, 7], [118, 187, 5], [140, 126, 4], [98, 104, 4]].map(([x, y, r]) => circle(x, y, r, '#5b4148')).join('')
        + at(168, 69, 1, [0, 60, 120, 180, 240, 300].map(turn => `<path d="M0 0L4 -48L25 -22Z" fill="#36b2e6" stroke="#1e4274" stroke-width="4" stroke-linejoin="round" transform="rotate(${turn})"/>`).join(''), circle(0, 0, 7, '#f7cf6a', 'stroke="#1e4274" stroke-width="3"')),
    vibelight: clip(box(0, 0, 253, 248, 52, '#000'),
        shade(['#12086e', '#3b0fa8', ['#7a12c0', 0.72], ['#1c0440', 0.76], '#0c0226'], 'down', paint => box(0, 0, 253, 248, 0, paint)),
        [[28, 30], [57, 18], [220, 25], [196, 12], [240, 82], [18, 112], [240, 140], [35, 155], [192, 40]].map(([x, y]) => circle(x, y, 1.6, '#e8d8ff')).join(''),
        [-9, -6.5, -4.4, -2.7, -1.3, 0, 1.3, 2.7, 4.4, 6.5, 9].map(x => line(`M${126 + x * 20} 182L${126 + x * 62} 250`, '#e93bd0', 2)).join(''),
        [182, 187, 195, 207, 224].map(y => line(`M0 ${y}H253`, '#e93bd0', 2)).join(''),
        shade(['#2ec8ff', '#7a4bff', '#ff3bd4'], 'right', paint => blur(5, circle(126, 115, 81, 'none', `stroke="${paint}" stroke-width="11"`)) + circle(126, 115, 82, '#1a0a62', `stroke="${paint}" stroke-width="4"`)),
        shade(['#ffd21c', '#ff9d2b', '#ff4f9a', '#f02fd0'], 'down', paint => circle(126, 115, 64, paint)),
        clip(circle(126, 115, 64.5, '#000'), [[118, 2], [126, 3], [134, 4], [143, 5], [153, 6], [163, 6]].map(([y, h]) => box(60, y, 132, h, 0, '#33106e')).join('')),
        at(126, 115, 1, slices(65, '#2a1066', 4), circle(0, 0, 6, '#2a1066'))),
    origin: shade(['#2b2390', '#1a1068'], 'down', paint => box(0, 0, 253, 250, 12, paint)) + shade(['#5a45f8', '#3a12f0'], 'down', paint => circle(126, 105, 82, paint)) + path('M106 63C106 58 110 57 114 59L174 97C179 101 179 107 174 111L116 150C110 154 105 152 105 146Z', '#e4ebfb') + middle(127, 226, 'ORIGIN', 26, { weight: 900, width: 136, more: 'letter-spacing="5"' }),
    // The mark of the project itself, taken from its logo.
    brew: logo => box(0, 0, 253, 250, 12, '#7cc4ea') + `<svg x="20" y="8" width="226" height="236" viewBox="0 0 168 175">${logo}</svg>`
};

export const cardIcons = {
    video: path('M-17 -8L-12 25H12L17 -8Z', '#e8edfb') + path('M-17 -8L-12 25H-6L-8 -8ZM-2.500 -8L-2 25H3L3.500 -8ZM9 -8L7 25H12L17 -8Z', '#f0214a') + [[-10, -13], [-3, -18], [5, -18], [11, -12], [0, -11]].map(([x, y]) => circle(x, y, 7, '#f6ecc8')).join('') + circle(0, -11, 5, '#f8c92c'),
    sport: circle(0, 0, 23, '#ff8414') + clip(circle(0, 0, 23, '#000'), line('M-23 2Q0 -14 23 -2M-10 -23Q6 0 4 23M10 -23Q-6 -4 -18 20M22 10Q6 6 6 -23', '#241505', 2)),
    games: path('M-14 -17H14C20 -17 22 -13 22 -8L23 10C23 18 14 18 11 11L9 7H-9L-11 11C-14 18 -23 18 -23 10L-22 -8C-22 -13 -20 -17 -14 -17Z', '#6d4bea') + line('M-11 -9V1M-16 -4H-6', '#f2f0ff', 3.6) + [[11, -9, '#f7d34a'], [16, -4, '#f28a5a'], [11, 1, '#e8f0ff'], [6, -4, '#6fe0e0']].map(([x, y, colour]) => circle(x, y, 3, colour)).join(''),
    lifestyle: path('M0 18C-14 7 -21 0 -21 -8C-21 -20 -6 -22 0 -11C6 -22 21 -20 21 -8C21 0 14 7 0 18Z', '#fb3b58'),
    info: circle(0, -7, 16, '#fbdc12') + path('M-9 5H9L8 12H-8Z', '#fbdc12') + path('M-8 12H8V17Q8 23 0 23T-8 17Z', '#e6ecfb'),
    education: path('M-23 -14H23V17H4L0 20L-4 17H-23Z', '#2f9fe0') + path('M-19 -18Q-8 -21 -1 -16V13Q-9 8 -19 11ZM19 -18Q8 -21 1 -16V13Q9 8 19 11Z', '#d9e6fa') + box(5, -14, 10, 9, 1, '#2f9fe0') + line('M-14 -12H-6M-14 -7H-6M-14 -2H-6M6 0H14M6 5H14', '#9fb8dc', 2)
};
