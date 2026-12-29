// The pictures of the guide, one per page of the TV, drawn after the photos of a real one.
import { at, blur, box, circle, clip, gear, glow, house, leaf, line, mark, middle, path, shade, squircle, starOfDots, text, turnArrow } from './kit.js';
import { cardIcons, disney, homeApps, netflix, prime, tiles } from './apps.js';

const sidebar = (colour, accent) => circle(46, 153, 20.5, '#b9c3f2') + circle(46, 148, 5, '#8f9ddd') + path('M37 163Q37 155 46 155T55 163Z', '#8f9ddd')
    + circle(44, 217, 9.5, 'none', `stroke="${colour}" stroke-width="3"`) + line('M51 225L58 232', colour, 3.4)
    + at(46, 287, 1, line('M-8 6H-13V-10H13V6H9M0 -1L-6 9M3 9L9 1M3 9V4M3 9H8', colour, 2.6))
    + at(46, 353, 1, line('M-13 -11H13Q16 -11 16 -8V9Q13 13 8 8L5 5H-5L-8 8Q-13 13 -16 9V-8Q-16 -11 -13 -11Z', colour, 2.6), circle(-7, -2, 3, 'none', `stroke="${colour}" stroke-width="2.200"`), [[7, -6], [7, 2], [3, -2], [11, -2]].map(([x, y]) => circle(x, y, 1.7, colour)).join(''))
    + at(46, 420, 1, line('M-14 -4L0 -15L14 -4V14H-14Z', accent, 5), path('M-5 14V3H5V14Z', '#e6f4ff'))
    + at(46, 737, 1, gear(13.5, '#7db7dd', 5, '#04102c'))
    + path('M38 790L46 787L54 790V800Q53 805 46 808Q39 805 38 800Z', '#7db7dd') + circle(46, 795, 2.6, '#04102c') + path('M41 802Q41 798.500 46 798.500T51 802Z', '#04102c')
    + shade([[accent, 0, 0.1], [accent, 0.35], [accent, 0.6], [accent, 1, 0]], 'down', paint => box(94, 228, 2.4, 450, 0, paint));

const scenery = () => {
    const left = '#0f5273';
    const right = '#12788f';
    const leaves = (items, colour) => items.map(([x1, y1, x2, y2, w]) => leaf(x1, y1, x2, y2, w, colour)).join('');
    return at(0, 0, 0.8,
        // Branch on the left
        shade([['#2a78e0', 0, 0.9], ['#0d3a8c', 1, 0.8]], 'slant', paint => circle(125, 480, 143, paint)), line('M118 418Q190 478 262 440', '#041238', 10),
        line('M95 15C190 85 290 145 350 202C400 250 448 300 478 350M120 25C180 62 240 90 292 88L355 70M292 88L390 118M352 204L410 208M217 95V120M290 145L294 200M355 205L362 260M425 275L450 285', left, 7),
        leaves([[348, 73, 473, 12, 32], [205, 40, 340, -8, 36], [378, 117, 541, 182, 42], [122, 48, 148, 205, -36], [55, -20, 72, 130, -36], [217, 108, 243, 305, -48], [292, 180, 300, 362, 42], [403, 207, 527, 250, 34], [360, 250, 395, 425, -48], [440, 280, 603, 396, 42], [472, 342, 533, 505, -48]], left),
        // Dancer, flower and shapes on the right
        circle(1957, 0, 100, '#1a4f8c'),
        path('M1366 12Q1372 0 1390 0H1412Q1420 20 1405 42L1408 52L1498 62L1600 28L1640 -5H1700Q1680 40 1600 72L1500 97L1496 115H1466L1461 285L1572 316L1505 400L1445 505L1404 505L1436 394Q1385 370 1374 312L1370 180L1346 110H1318L1347 78V48L1376 50Q1366 34 1366 12Z', '#0d4a8b'),
        path('M1300 245L1326 298L1345 312L1349 382Q1346 394 1326 395L1290 388V378L1313 372V336L1290 292Z', '#184b80'),
        at(1290, 188, 1, [[-126, '#cfd08c', 112], [-80, '#cfd08c', 114], [32, '#cfd08c', 84], [150, '#cfd08c', 92], [-34, '#2d6e62', 98], [86, '#2d6e62', 104]].map(([turn, colour, long]) => `<g transform="rotate(${turn})">${path(`M12 0C${long * 0.35} -34 ${long * 0.9} -34 ${long} -4C${long * 0.96} 26 ${long * 0.4} 30 12 0Z`, colour)}</g>`).join(''), path('M28 -78L58 -70L-24 30L-46 -2Z', '#2d6e62', 'opacity=".9"'), circle(0, 0, 32, '#0f86a4'), path('M4 -6L26 -24A32 32 0 0 1 16 27Z', '#0a2c56')),
        line('M1497 404L1540 310L1600 200L1665 108L1720 45L1755 0', right, 7),
        leaves([[1533, 297, 1482, 247, -24], [1553, 258, 1516, 180, -26], [1582, 207, 1543, 115, -28], [1601, 152, 1560, 32, -32], [1625, 112, 1642, -4, -32], [1662, 90, 1692, -6, -28], [1665, 110, 1790, 85, -30], [1636, 157, 1755, 150, -28], [1608, 210, 1722, 188, -26], [1575, 272, 1665, 250, -24], [1510, 355, 1457, 303, -26], [1718, 38, 1825, -8, -28]], right),
        '<ellipse cx="1653" cy="393" rx="110" ry="127" fill="#0bb2ca"/>', path('M1540 318L1568 325L1663 422L1688 522H1612L1618 440L1542 420Z', '#0b2c58'),
        '<ellipse cx="1755" cy="285" rx="110" ry="129" fill="#1d5ba0" opacity=".82"/>',
        path('M1820 232L1868 276L1945 262L1972 268L2002 246V362H1974L1944 334L1926 296L1902 350L1862 372L1826 372Z', '#0f3058'),
        '<ellipse cx="1935" cy="392" rx="100" ry="82" fill="#12386a"/>',
        path('M1868 276L1945 264L1972 270L2002 246V362H1974Q1946 350 1940 306L1926 296Q1912 366 1826 374Z', '#10b3c4'), circle(1883, 316, 14, '#0c2c50'), circle(1965, 322, 14, '#0c2c50'),
        path('M1840 505C1860 440 1890 420 1930 390L1968 362L1962 384L1930 404C1900 430 1880 460 1866 505Z', '#061a3a'));
};
const onHome = (name, x, y) => at(x, y, 1, homeApps[name]);
const card = (x, w, icon, words) => box(x, 687, w, 92, 16, '#22355a') + at(x + 41, 736, 1, cardIcons[icon]) + text(x + (icon === 'info' ? 78 : 80), 743, words, 20.5, { fill: '#dde6f8', weight: 700 });
const label = (x, y, words, size = 21) => text(x, y, words, size, { fill: '#c5d1e8' });

export const home = () => ({
    size: [1600, 900],
    art: shade(['#04254f', '#052a5a', ['#03133a', 0.5], '#020b2c'], 'down', paint => box(0, 0, 1600, 900, 0, paint)) + glow([['#0b4384', 0, 0.55], ['#0b4384', 1, 0]], paint => `<ellipse cx="760" cy="170" rx="620" ry="260" fill="${paint}"/>`)
        + clip(box(0, 0, 1600, 440, 0, '#000'), scenery())
        + shade([['#03113a', 0, 0], ['#030f36', 0.75], ['#030f36', 1, 0]], 'down', paint => box(0, 320, 1600, 150, 0, paint)) + shade([['#020a26', 0], ['#020a26', 0.45, 0.8], ['#020a26', 1, 0]], 'right', paint => box(0, 0, 240, 900, 0, paint))
        + sidebar('#d6def2', '#1ea4ea')
        + box(614, 353, 473, 52, 26, '#14305f', 'fill-opacity=".75" stroke="#8fb4e2" stroke-width="1.600"') + box(931, 356, 153, 46, 23, '#d5dffa')
        + middle(692, 387, 'For You', 23, { weight: 700, width: 80 }) + middle(849, 387, 'Live', 23, { weight: 700, width: 44 }) + middle(1008, 387, 'Apps', 23, { fill: '#3a465f', weight: 500, width: 54 })
        + label(156, 489, 'Recommended') + label(1099, 485, 'Provided by Samsung')
        + blur(16, at(205, 552, 1, squircle(54, '#7f9cff', 'opacity=".45"')))
        + onHome('netflix', 205, 552) + onHome('prime', 314, 551) + onHome('disney', 421, 551) + onHome('now', 528, 550) + onHome('appleTv', 634, 549) + onHome('youtube', 739, 549) + onHome('bixby', 844, 548) + onHome('qvc', 949, 548)
        + box(1046, 502, 1.6, 90, 0, '#4d6288') + onHome('smartThings', 1146, 547) + onHome('browser', 1252, 546) + onHome('promotion', 1359, 546) + onHome('gallery', 1466, 546)
        + label(156, 675, 'Find more Apps') + card(156, 230, 'video', 'Video') + card(408, 226, 'sport', 'Sport') + card(654, 224, 'games', 'Giochi') + card(898, 224, 'lifestyle', 'Lifestyle') + card(1142, 226, 'info', 'Informazioni') + card(1388, 230, 'education', 'Istruzione')
        + label(156, 863, 'My Apps')
        + ['#dfe6fb', '#5fb6ea', '#363c5e', '#2a0c7a', '#2c1e8c', '#5fb0e6', '#dfe6fb', '#04060f', '#0a6cf5', '#1a2446', '#14086a', '#dfe6fb', '#18c98a', '#c64bd8'].map((colour, index) => at(203 + index * 106.6, 920, 1, squircle(47, colour))).join('')
        + circle(420, 912, 24, '#7f93bc') + line('M420 900V888M410 904L402 892M430 904L438 892', '#363c5e', 2.4) + circle(523, 920, 34, 'none', 'stroke="#38b6ff" stroke-width="4"') + circle(629, 918, 34, '#5a3cf8') + line('M288 897Q292 884 306 886Q316 884 320 896L334 882V900', '#1e4274', 4) + line('M745 900V878Q734 882 736 900', '#4a2440', 3)
        + mark(922, 342, 1096, 412)
});

const themeCard = (x, w, title, words, long, look) => clip(box(x, 202, w, 153, 16, '#000'), look === 'bars'
    ? shade(['#12b0a8', '#18a58e'], 'slant', paint => box(x, 202, w, 153, 0, paint)) + [[5, 84], [22, 62], [44, 44], [64, 30], [80, 18], [98, 46], [116, 52], [134, 36], [152, 22], [170, 40]].map(([at_, h]) => box(x + at_, 202, 12, h, 0, '#3cc9c4', 'opacity=".55"')).join('') + [[120, 30], [142, 50], [166, 72], [188, 56], [212, 92], [234, 110], [254, 148], [274, 120], [296, 80], [318, 60], [340, 40]].map(([at_, h]) => box(x + at_, 355 - h, 12, h, 0, '#2dbdb0', 'opacity=".5"')).join('')
    : box(x, 202, w, 153, 0, '#0c78b8') + line(`M${x + 20} 240L${x + 160} 330L${x + 100} 202M${x + 160} 330L${x + 340} 290L${x + 250} 202M${x + 160} 330L${x - 10} 340M${x + 20} 240L${x + 330} 360M${x + 340} 290L${x + 280} 360M${x + 20} 240L${x + 110} 196`, '#19a3bd', 9) + [[14, 232, 52], [160, 350, 48], [346, 288, 42], [0, 352, 42]].map(([cx, cy, r]) => circle(x + cx, cy, r + 9, '#1390bb') + circle(x + cx, cy, r, '#16acb8')).join(''))
    + middle(x + w / 2, 275, title, 27, { fill: '#e9f8fb', weight: 700 }) + middle(x + w / 2, 308, words, 15, { fill: '#dff3f6', weight: 600, width: long });
export const appSettings = () => ({
    size: [1600, 780], view: '0 120 1600 780',
    art: shade(['#020811', '#020a16', '#040d28'], 'down', paint => box(0, 0, 1600, 900, 0, paint)) + sidebar('#e6e9ef', '#17c3dd')
        + text(154, 184, 'Explore by theme', 21, { fill: '#d5dae2', width: 166 })
        + themeCard(154, 361, 'Comedy & Fun', 'Comedy to lighten your mood', 185, 'bars') + themeCard(543, 353, 'Explore More', 'Hidden gems worth discovering', 192) + themeCard(921, 358, 'Soundtrack Your Day', 'Music for every moment', 150) + themeCard(1303, 353, 'Move & Mind', 'Active body, calm mind', 140, 'bars')
        + text(154, 416, 'Settings', 21, { weight: 700, width: 81 })
        + blur(10, circle(229, 481, 38, '#fff', 'opacity=".22"')) + circle(229, 481, 34, '#fbfbf7') + box(213, 464, 15, 15, 3.5, '#0b55f5') + circle(237.500, 471.500, 7.8, '#0b55f5') + circle(220.500, 489, 7.8, '#0b55f5') + at(237.500, 489, 1, gear(9, '#0b55f5', 2.8, '#fbfbf7'))
        + circle(400, 488, 27, '#1c2228') + at(400, 489, 1, turnArrow(13, '#f4f5f3', 3.2)) + circle(568, 488, 27, '#1c2228') + at(568, 484, 1, turnArrow(11, '#f4f5f3', 2.8)) + middle(568, 507, 'AUTO', 10, { weight: 800, width: 25 })
        + middle(229, 569, 'App Settings', 25, { fill: '#fbfbf7', weight: 700, width: 150 }) + middle(399, 561, 'Update All', 21, { width: 98 }) + middle(568, 560, 'Auto update', 21, { width: 114 }) + middle(568, 589, 'OFF', 17, { width: 32 })
        + circle(805, 694, 29, '#05080f', 'stroke="#3a414c" stroke-width="1.600"') + line('M792 685H818M792 704L805 691L818 704', '#eef0f2', 2.6) + text(1546, 856, 'Secured by Knox', 20, { fill: '#5b6372', anchor: 'end', weight: 500, width: 163 })
        + mark(140, 434, 318, 590)
});

const header = colours => shade(colours, 'right', paint => box(0, 0, 1600, 106, 0, paint)) + text(67, 70, 'Settings(DEVELOP MODE)', 47, { fill: '#e6eefc', weight: 700, width: 587 })
    + box(1200, 24, 340, 4, 2, '#7d93bd') + box(1200, 24, 241, 4, 2, '#2fc0ee') + text(1200, 55, 'Used', 17) + text(1540, 55, 'Available', 17, { fill: '#c2cfe8', weight: 500, anchor: 'end' }) + text(1200, 88, '2.76GB', 17, { weight: 700, width: 57 }) + text(1540, 88, '1.08GB(28%)', 17, { fill: '#c2cfe8', weight: 500, anchor: 'end', width: 102 });
const menu = colours => shade(colours, 'down', paint => box(74, 567, 303, 265, 12, paint)) + [657, 730, 803].map(y => box(118, y, 226, 1.2, 0, '#fff', 'opacity=".14"')).join('') + text(127, 629, 'Add to Home', 22.5, { width: 144 }) + text(127, 702, 'Delete', 22.5, { width: 72 }) + text(127, 774, 'Lock', 22.5, { width: 52 });
const settings = (logo, look) => shade(look.back, 'down', paint => box(0, 0, 1600, 900, 0, paint)) + header(look.header)
    + glow([['#6f8fe6', 0, look.glow], ['#6f8fe6', 1, 0]], paint => `<ellipse cx="400" cy="420" rx="430" ry="300" fill="${paint}"/>`)
    + box(68, 251, 307, 301, 16, look.focus, 'stroke="#f4f7ff" stroke-width="5"') + at(68, 251, 1.213, tiles.moonlight(true))
    + at(389, 276, 1, tiles.youtube) + at(656, 275, 1, tiles.tizenBrew) + at(919, 274, 1, tiles.vibelight) + at(1187, 272, 1, tiles.origin) + at(1453, 272, 1, tiles.brew(logo)) + menu(look.menu);

export const settingsPage = logo => ({ size: [1600, 900], art: settings(logo, { back: ['#03061a', '#050c2e'], header: ['#1f3c78', '#254a86'], menu: ['#1350bd', '#1758c4'], focus: '#191b2a', glow: 0.18 }) });

export const keypad = logo => ({
    size: [1600, 900],
    art: settings(logo, { back: ['#111c50', '#16286e'], header: ['#1a53b2', '#1e5cc0'], menu: ['#0a4fdb', '#0c55e2'], focus: '#2b2f4c', glow: 0.34 })
        + text(94, 695, '12345', 50, { fill: '#d3e6ff', width: 142 })
        + box(67, 712, 616, 87, 34, '#2b365f', 'fill-opacity=".97" stroke="#b9c5de" stroke-width="2"') + text(127, 774, 'Lock', 22.5, { width: 52, fill: '#46527c' })
        + middle(105, 757, 'TTX/', 13.5, { weight: 800, width: 28 }) + middle(105, 770, 'MIX', 13.5, { weight: 800, width: 24 }) + box(139.500, 736, 1.5, 48, 0, '#7785a8')
        + [...'1234567890'].map((digit, index) => middle(174 + index * 47, 766, digit, 31, { weight: 500, fill: '#f0f4ff' })).join('')
        + ['#f0506a', '#3fd07a', '#f3d34a', '#4a8cf5'].map((colour, index) => circle(631 + index * 6, 752, 2.6, colour)).join('') + line('M654 745L661 752L654 759', '#eef3ff', 2.4)
        + [94, 229, 296].map(x => circle(x, 840, 27, '#3a4668', 'stroke="#8f9cba" stroke-width="1.400"')).join('') + blur(4, circle(161, 840, 28, 'none', 'stroke="#38a0ff" stroke-width="7"')) + circle(161, 840, 27, '#101f6c', 'stroke="#a9d8ff" stroke-width="3"')
        + circle(94, 831, 5.4, '#f04a9a') + circle(85, 841, 5.4, '#2a9df4') + circle(103, 841, 5.4, '#2fd08a') + circle(94, 850, 5.4, '#f6cf2c')
        + middle(161, 843, '123', 16.5, { weight: 700, width: 25 }) + ['#f04a7a', '#3fd07a', '#f3d34a', '#4a8cf5'].map((colour, index) => circle(152 + index * 6, 850, 2.4, colour)).join('')
        + at(229, 840, 1, gear(13, '#eef3ff', 4.6, '#3a4668')) + at(296, 841, 1, starOfDots(11, '#eef3ff', 2.2)) + middle(164, 890, 'Number Pad', 21, { width: 115 })
        + box(552, 646, 138, 52, 13, '#dbe7fc') + line('M576 675L582 681L594 667', '#2b3a58', 2.6) + text(611, 680, 'Done', 22, { fill: '#2b3a58', width: 53 })
        + mark(150, 722, 388, 786) + mark(546, 638, 696, 706)
});

const developerMode = address => logo => {
    const field = (x, y, w, words) => box(x, y, w, 67, 11, '#04070f', 'stroke="#56627a" stroke-width="1.600"') + middle(x + w / 2, y + 43, words, 25, { weight: 700 });
    return {
        size: [1600, 900],
        art: shade(['#05060f', '#060b3a'], 'slant', paint => box(0, 0, 1600, 900, 0, paint)) + header(['#1a3160', '#203f74'])
            + at(67, 274, 1, tiles.moonlight()) + at(1134, 271, 1, tiles.origin) + at(1403, 271, 1, tiles.brew(logo)) + menu(['#12409c', '#1a4fae'])
            + box(275, 141, 1059, 612, 18, '#03050c', 'stroke="#99a3b4" stroke-width="2"') + shade(['#141b2b', '#2a354c'], 'slant', paint => box(307, 249, 994, 397, 12, paint))
            + text(320, 294, 'Developer mode: On', 28, { weight: 700, width: 252 }) + field(636, 251, 306, 'On') + field(953, 249, 335, 'Off') + text(320, 377, 'Host PC IP :', 28, { weight: 700, width: 147 })
            + [[321, 203], [550, 198], [774, 218], [1018, 269]].map(([x, w], index) => field(x, 395, w, address[index])).join('') + [536, 760, 1004].map(x => circle(x, 437, 2.8, '#e8eefb')).join('')
            + blur(16, box(594, 676, 213, 50, 12, '#9db4e8', 'opacity=".4"')) + box(594, 675, 213, 52, 11, '#e2e9fa') + middle(700, 709, 'OK', 23, { fill: '#4b566d', width: 32 }) + box(812, 676, 192, 47, 11, '#04070f', 'stroke="#56627a" stroke-width="1.600"') + middle(904, 707, 'Cancel', 22, { weight: 700, width: 66 })
            + mark(628, 240, 948, 326) + mark(310, 384, 1296, 472) + mark(586, 668, 814, 734)
    };
};

export const hostPc = developerMode(['192', '168', '1', '20']);
export const hostLocal = developerMode(['127', '0', '0', '1']);

// The whole remote, 520 wide, its top in the middle at 0,0.
const remoteControl = () => {
    const ink = '#cfd6e2';
    const key = (x, y, ...parts) => shade(['#161a26', '#1d2231'], 'down', paint => circle(x, y, 56, paint, 'stroke="#2c3344" stroke-width="1.600"')) + at(x, y, 1, ...parts);
    return blur(16, path('M-300 -70H205Q240 -70 240 -30V1900H-300Z', '#7d7385', 'opacity=".6"'))
        + shade(['#0c0f1a', '#161a27', '#11141f', '#080a12'], 'right', paint => box(-260, 0, 520, 1975, 72, paint, 'stroke="#2a3040" stroke-width="2"')) + shade([['#2b3560', 0, 0.85], ['#151a2c', 1, 0]], 'down', paint => clip(box(-259, 1, 518, 400, 71, '#000'), box(-260, 0, 520, 70, 0, paint)))
        + box(-210, 80, 118, 76, 34, '#181c29', 'stroke="#2c3344" stroke-width="1.600"') + line('M-160 103A19 19 0 1 0 -142 103M-151 95V116', '#e0523c', 4)
        + key(-150, 258, at(0, -30, 1, gear(16, 'none', 5.5, 'none', 8, `stroke="${ink}" stroke-width="2.600"`)), middle(0, 21, '123', 37, { fill: ink, weight: 500, width: 58 }), [[-28, '#d8503c'], [-9, '#2f6f62'], [11, '#e6c93e'], [30, '#4460b4']].map(([x, colour]) => circle(x, 37, 6.6, colour)).join(''))
        + circle(0, 248, 7, '#020308') + key(155, 255, line('M-12 -18A12 12 0 0 1 12 -18V3A12 12 0 0 1 -12 3ZM-20 0Q-20 21 0 21T20 0M0 21V32', ink, 3.2))
        + shade(['#1b2030', '#0b0d15', '#171b28'], 'slant', paint => circle(0, 530, 201, paint, 'stroke="#3a4256" stroke-width="2"')) + blur(12, circle(0, 536, 122, '#05060b', 'opacity=".75"')) + shade(['#141826', '#1f2536'], 'slant', paint => circle(0, 530, 103, paint, 'stroke="#4a5268" stroke-width="2"'))
        + key(-148, 806, line('M-24 -10H8Q24 -10 24 4T8 19H-6M-13 -21L-24 -10L-13 1', ink, 3.4)) + key(0, 842, at(0, 3, 1.55, house(ink, 2.1))) + key(150, 798, line('M-27 -18V18L-2 0ZM5 -17H12V17H5ZM21 -17H28V17H21Z', ink, 3.2))
        + line('M-163 884V926M-184 905H-142M138 908L158 890L178 908M-184 1017H-142M138 1002L158 1020L178 1002', ink, 3.4)
        + shade(['#2b3142', '#0b0d15'], 'down', paint => box(-196, 942, 194, 38, 14, paint) + box(2, 942, 194, 38, 14, paint)) + line('M-184 978H-14M14 978H184', '#4a5268', 1.6)
        + key(0, 1080, middle(0, -4, 'Samsung', 21, { fill: ink, width: 94 }), middle(0, 17, 'TV Plus', 21, { fill: ink, width: 68 })) + key(-150, 1148, netflix(ink, 94)) + key(150, 1145, at(0, 0, 1.12, prime(ink))) + key(0, 1220, at(-6, 2, 1.45, disney(ink)));
};
const paper = (w, h) => shade(['#e9e0d6', '#ddd3c8'], 'slant', paint => box(0, 0, w, h, 0, paint));
export const remote = () => ({ size: [1200, 900], art: paper(1200, 900) + at(605, 42, 0.86, remoteControl()) + mark(415, 203, 537, 325, 61) });
export const power = () => ({ size: [1200, 674], art: paper(1200, 674) + at(590, 86, 1.158, remoteControl()) + mark(334, 164, 496, 280, 50, 7) });

// What the TV shows while it restarts: its logo, then the Home icon.
export const logo = () => ({
    size: [1600, 450],
    art: box(0, 0, 1600, 450, 0, '#45536e') + box(0, 0, 797, 450, 0, '#010103') + shade(['#02030f', '#060a2c'], 'slant', paint => box(803, 0, 797, 450, 0, paint))
        + middle(398, 216, 'QLED', 72, { fill: '#cdd2d8', weight: 400, width: 150 }) + middle(398, 256, 'Secured by Knox', 19, { fill: '#a9afb8', weight: 500, width: 138 }) + at(1202, 218, 1.75, house('#dfe3ec', 2.2))
});
