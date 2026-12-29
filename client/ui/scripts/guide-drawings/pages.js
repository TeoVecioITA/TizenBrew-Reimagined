// The pages the browser of the computer shows while the certificate is made: Samsung's sign-in, then black, then done.
import { at, box, circle, clip, line, mark, middle, path, text } from './kit.js';

const browser = (width, height, scale, address, page) => ({
    size: [width, height], clear: true,
    art: clip(box(1, 1, width - 2, height - 2, 16, '#000'), box(0, 0, width, height, 0, page), box(0, 0, width, 46 * scale, 0, '#2b3242'), ['#ff6b6b', '#fbbf3c', '#34d17c'].map((colour, index) => circle((24 + index * 22) * scale, 23 * scale, 6.5 * scale, colour)).join(''),
        box(104 * scale, 9 * scale, width - 128 * scale, 28 * scale, 14 * scale, '#171c28'), text(120 * scale, 28.5 * scale, address, 15 * scale, { fill: '#c3cbdb', weight: 500 })) + box(1, 1, width - 2, height - 2, 16, 'none', 'stroke="#566076" stroke-width="2"')
});
const add = (picture, art) => ({ ...picture, art: picture.art + art });

const google = at(0, 0, 1, line('M6.6 -4.700A8 8 0 0 0 -7 -3.800', '#ea4335', 3.6, 'style="stroke-linecap:butt"'), line('M-7 -3.800A8 8 0 0 0 -7 3.800', '#fbbc05', 3.6, 'style="stroke-linecap:butt"'), line('M-7 3.800A8 8 0 0 0 5.400 5.900', '#34a853', 3.6, 'style="stroke-linecap:butt"'), path('M0 -1.700H9.700Q10.300 4 6.600 7.300L4 5.200Q5.700 3.900 6 1.900H0Z', '#4285f4'));
const code = [[-7, -7], [2, -7], [-7, 2]].map(([x, y]) => box(x, y, 5, 5, 1, 'none', 'stroke="#111" stroke-width="1.800"')).join('') + [[2, 2], [6, 2], [4, 5], [2, 7], [7, 7], [-1, -1], [-1, 5]].map(([x, y]) => box(x, y, 2, 2, 0, '#111')).join('');

export const signIn = () => {
    const other = (y, icon, words, width) => box(459, y, 282, 34, 17, '#5e5e5e') + circle(476.500, y + 17, 14, '#fff') + at(476.500, y + 17, 1, icon) + middle(610, y + 22, words, 14, { fill: '#fff', weight: 700, width });
    return add(browser(860, 740, 1, 'account.samsung.com', '#000'), at(0, 46, 1, box(1, 0, 858, 62, 0, '#171717'), text(40, 38, 'Samsung Account', 20, { fill: '#fff', weight: 700, width: 160 })) + at(-170, 46, 1,
        box(350, 88, 500, 576, 20, '#171717')
        + middle(600, 160, 'One account. Any device.', 23, { fill: '#fff', weight: 600, width: 230 }) + middle(600, 188, 'Just for you.', 23, { fill: '#fff', weight: 600, width: 111 }) + middle(600, 215, 'Sign in to get started', 15, { fill: '#dcdcdc', weight: 400, width: 130 })
        + text(459, 317, 'Email address', 15.5, { fill: '#8e8e8e', weight: 400, width: 87 }) + box(459, 327, 282, 1.4, 0, '#bdbdbd') + circle(472, 341, 7.500, 'none', 'stroke="#9a9a9a" stroke-width="1.200"') + text(487, 346, 'Remember my ID', 13.5, { fill: '#fff', weight: 600, width: 94 })
        + box(459, 382, 282, 34, 17, '#24427c') + middle(600, 404, 'Next', 14, { fill: '#8d93a0', weight: 700, width: 27 })
        + text(459, 449, 'Find ID', 13.5, { fill: '#b9b9b9', width: 39, more: 'text-decoration="underline"' }) + text(459, 481, 'Create account', 13.5, { fill: '#b9b9b9', width: 83, more: 'text-decoration="underline"' })
        + other(506, google, 'Sign in with Google', 114) + other(553, code, 'Sign in with QR code', 120)
        + mark(440, 292, 760, 427, 16, 5)));
};
export const blackPage = () => browser(720, 320, 1.35, 'account.samsung.com', '#000');
export const finished = () => add(browser(720, 320, 1.35, 'localhost:4794', '#fff'),
    text(16, 104, 'Certificate creation was successful. You can', 32, { fill: '#000', weight: 400, font: "'Times New Roman',serif" }) + text(16, 142, 'now close this window.', 32, { fill: '#000', weight: 400, font: "'Times New Roman',serif" }));
