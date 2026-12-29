// The settings menus of the TV, without what is on the screen behind them. Names and addresses are examples.
import { at, box, circle, clip, gear, line, mark, middle, path, shade, text } from './kit.js';

const white = '#f3f5fa';
const grey = '#777c88';
const panel = ([top, bottom], art) => ({
    size: [720, 950], clear: true,
    art: clip(box(2, 2, 716, 946, 44, '#000'), shade([top, bottom], 'down', paint => box(0, 0, 720, 950, 0, paint)), art) + box(2, 2, 716, 946, 44, 'none', 'stroke="#6d7483" stroke-width="3"')
});
const title = (words, width, y = 80) => line(`M52 ${y - 32}L36 ${y - 14}L52 ${y + 4}`, '#c9cedb', 4) + text(98, y, words, 42, { fill: white, width });
const group = (y, height) => box(34, y, 648, height, 22, '#20232f');
const divider = (y, colour = '#5b606e') => box(46, y, 626, 1.6, 0, colour);
const row = (y, words, width, fill = white) => text(77, y, words, 38, { fill, width });
const small = (y, words, width, fill = '#d5d9e3') => text(78, y, words, 28, { fill, weight: 500, width });
const chosen = (y, height) => box(32, y, 656, height, 22, '#dfe3f5', 'stroke="#fff" stroke-width="3"');
const toggle = y => box(572, y - 19, 67, 38, 19, '#0a7cf5') + circle(619, y, 15.5, '#f4f7ff');
const wifi = (size, colour) => at(0, 0, size / 30, line('M-27 -10Q0 -34 27 -10M-18 0Q0 -16 18 0M-9 10Q0 2 9 10', colour, 6), circle(0, 18, 4.500, colour));

export const settings = () => {
    const item = (y, colour, words, width, ...icon) => circle(118, y, 36, colour) + at(118, y, 1, ...icon) + text(178, y + 14, words, 38, { fill: white, width });
    return panel(['#0c0e16', '#05060f'],
        box(45, 44, 630, 151, 24, '#1a1c25') + text(77, 107, 'Your name', 38, { fill: white }) + text(78, 164, 'Samsung Account', 34, { fill: '#c3c7d1', weight: 500, width: 277 })
        + circle(593, 121, 50, '#cdd5ee') + circle(593, 106, 8.500, '#eef1fb') + path('M574 140Q574 123 593 123T612 140Q593 147 574 140Z', '#eef1fb')
        + circle(84, 262, 38, '#1d1f28') + circle(81, 259, 11, 'none', `stroke="${white}" stroke-width="3"`) + line('M89 267L97 275', white, 3)
        + box(135, 225, 242, 75, 37.500, '#eef2f8') + middle(256, 273, 'Language', 34, { fill: '#30343e', width: 152 }) + clip(box(380, 215, 295, 95, 0, '#000'), box(389, 225, 340, 75, 37.500, 'none', 'stroke="#3a3e4a" stroke-width="2"')) + text(435, 273, 'Network Status', 34, { fill: '#e3e6ee', weight: 500, width: 236 })
        + box(34, 325, 652, 1.6, 0, '#4a4e5b')
        + item(397, '#f0308c', 'Picture', 126, box(-17, -13, 34, 26, 7, white), path('M-13 9L-4 -2L3 5L8 1L13 9Z', '#f0308c'), circle(7, -5, 3, '#f0308c'))
        + item(537, '#5257e0', 'Sound', 112, path('M-18 -6H-10L1 -14V14L-10 6H-18Z', white), line('M7 -6Q11 0 7 6M12 -11Q20 0 12 11', white, 3))
        + item(679, '#0a72f5', 'Connections', 224, wifi(23, white))
        + item(823, '#f0b92c', 'Advanced Features', 346, gear(18, white, 0), line('M-6 0H6M0 -6V6', '#f0b92c', 3.4))
        + circle(116, 966, 36, '#3dbb1e')
        + mark(62, 628, 428, 730));
};
export const connections = () => panel(['#0f121b', '#151824'],
    title('Connections', 256) + chosen(130, 115) + text(65, 202, 'Network', 38, { fill: '#2c303b', width: 160 })
    + group(267, 226) + row(334, 'Bluetooth', 173) + divider(379) + row(453, 'Auto-Con. BT', 237) + toggle(440)
    + group(516, 271) + row(577, 'Multi Control', 230) + small(627, 'Off') + divider(672) + row(745, 'Storage Share', 254) + toggle(733)
    + group(809, 109) + row(878, 'Device Connection Manager', 503) + group(940, 60)
    + mark(20, 118, 700, 257, 28));
export const network = () => panel(['#10131d', '#0d111d'],
    title('Network', 175) + chosen(130, 113) + text(65, 202, 'Network Status', 38, { fill: '#2c303b', width: 293 })
    + group(263, 227) + row(331, 'Network Settings', 311) + divider(376) + at(123, 432, 1, wifi(32, '#0a5cf0')) + text(180, 450, 'My Wi-Fi', 38, { fill: white }) + circle(618, 436, 19, '#19a8cc') + line('M609 436L616 443L628 429', white, 3)
    + group(512, 109) + row(580, 'Reset Network', 264) + group(643, 110) + row(711, 'Expert Settings', 279)
    + mark(20, 118, 700, 255, 28));
export const networkStatus = () => {
    const body = (y, words, width, fill = '#d3d9e6') => text(58, y, words, 34, { fill, weight: 500, width });
    const dots = x => [0, 22, 45].map((step, index) => circle(x + step, 219, 5.500, ['#1a3a9a', '#1c4cc8', '#2a62f0'][index])).join('');
    const button = (y, words, width) => box(139, y, 440, 77, 18, '#05070f', 'stroke="#262b38" stroke-width="2"') + middle(359, y + 48, words, 35, { fill: white, weight: 500, width });
    return panel(['#050817', '#040612'],
        title('Network Status', 312, 68)
        + clip(box(119, 190, 108, 60, 2, '#000'), shade(['#9fd0e4', '#cfe6ea'], 'down', paint => box(119, 190, 108, 60, 0, paint)), path('M119 212L140 204L160 232L186 218L206 204L227 216V240H119Z', '#2c7f9f'), path('M119 236Q172 228 227 236V250H119Z', '#1b5f80'), box(204, 231, 9, 7, 0, '#c8412f')) + box(119, 190, 108, 60, 2, 'none', 'stroke="#b9d9e6" stroke-width="1.500"')
        + dots(244) + dots(430) + at(357, 155, 1, wifi(18, '#1c50d8')) + box(367, 160, 11, 10, 2, '#1c50d8') + line('M369.500 160V157A3 3 0 0 1 375.500 157V160', '#1c50d8', 2)
        + line('M344 244L359 204L374 244M349 232L368 224M354 218L371 238M341 245H377', '#d6dde8', 3.4) + circle(359, 203, 6, '#d6dde8') + line('M348 192Q340 203 348 214M370 192Q378 203 370 214M339 186Q326 203 339 220M379 186Q392 203 379 220', '#1f66d8', 3)
        + circle(546, 218, 42, '#1462e8') + clip(circle(546, 218, 42, '#000'), path('M505 214Q508 190 530 180L552 178L556 190L544 198L548 208L532 214L528 224L516 224ZM564 188L590 194V226L576 222L570 208L560 204ZM528 236L548 234L564 246L552 262H536Z', '#7cc6f2'))
        + middle(359, 305, 'My Wi-Fi', 28, { fill: '#e3e7f0', weight: 500 })
        + body(388, 'Your TV is connected to the Internet.', 546, '#22c79a') + body(441, 'If you have any problems using online', 569) + body(494, 'services, please contact your Internet', 572) + body(547, 'service provider.', 253)
        + button(652, 'Retry', 80) + button(739, 'Disconnect', 171) + box(122, 825, 475, 83, 18, '#dbe4fb', 'stroke="#fff" stroke-width="2"') + middle(359, 877, 'IP Settings', 35, { fill: '#2c303b', weight: 500, width: 177 })
        + mark(108, 812, 611, 921, 26));
};
export const ipSettings = () => panel(['#0e1017', '#12141c'],
    title('IP Settings', 219) + clip(box(0, 0, 720, 926, 0, '#000'),
        group(144, 552) + row(194, 'IP setting', 147) + small(241, 'Get automatically', 215)
        + text(80, 475, 'Subnet Mask', 34, { fill: grey, width: 200 }) + small(521, '255.255.255.0', 186, grey) + divider(560, '#343843') + text(78, 616, 'Gateway', 34, { fill: grey, width: 135 }) + small(662, '192.168.1.1', 138, grey)
        + group(718, 260) + row(770, 'DNS setting', 179) + small(816, 'Get automatically', 215) + divider(855, '#343843') + text(77, 911, 'DNS Server', 34, { fill: grey, width: 179 }))
    + box(34, 283, 652, 123, 22, '#eceef2', 'stroke="#fff" stroke-width="3"') + text(67, 334, 'IP Address', 34, { fill: '#6b6f78', width: 173 }) + text(70, 383, '192.168.1.25', 28, { fill: '#6b6f78', weight: 600, width: 163 })
    + mark(20, 270, 700, 419, 28));
