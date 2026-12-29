// The small set of shapes the drawings of the guide are made of. Everything here returns SVG as text.
const FONT = "'Segoe UI Variable Display','Segoe UI','SamsungOne',Arial,sans-serif";
export const CONDENSED = "'Bahnschrift Condensed','Bahnschrift','Arial Narrow',sans-serif";

let count = 0;
export const id = () => `d${++count}`;

export const text = (x, y, words, size, { fill = '#e8eefb', weight = 600, anchor = 'start', width, font = FONT, more = '' } = {}) =>
    `<text x="${x}" y="${y}" font-family="${font}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${width ? ` textLength="${width}" lengthAdjust="spacingAndGlyphs"` : ''} ${more}>${words.replace(/&/g, '&amp;')}</text>`;
export const middle = (x, y, words, size, options = {}) => text(x, y, words, size, { anchor: 'middle', ...options });

export const box = (x, y, w, h, r, fill, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${more}/>`;
export const circle = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
export const path = (d, fill = 'none', more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
export const line = (d, stroke, width, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
export const at = (x, y, scale, ...parts) => `<g transform="translate(${x} ${y}) scale(${scale})">${parts.join('')}</g>`;
export const clip = (shape, ...parts) => { const name = id(); return `<clipPath id="${name}">${shape}</clipPath><g clip-path="url(#${name})">${parts.join('')}</g>`; };

const stops = colours => colours.map((colour, index) => {
    const [value, place, opacity] = [].concat(colour);
    return `<stop offset="${place === undefined ? index / (colours.length - 1) : place}" stop-color="${value}"${opacity === undefined ? '' : ` stop-opacity="${opacity}"`}/>`;
}).join('');
// A gradient and what is painted with it: shade([colours], 'down' | 'right' | 'slant', paint => shape)
export const shade = (colours, direction, draw) => {
    const name = id();
    const [x2, y2] = { down: [0, 1], right: [1, 0], slant: [1, 1] }[direction];
    return `<linearGradient id="${name}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops(colours)}</linearGradient>${draw(`url(#${name})`)}`;
};
export const glow = (colours, draw) => { const name = id(); return `<radialGradient id="${name}">${stops(colours)}</radialGradient>${draw(`url(#${name})`)}`; };
export const blur = (amount, ...parts) => { const name = id(); return `<filter id="${name}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${amount}"/></filter><g filter="url(#${name})">${parts.join('')}</g>`; };

// The red frame around what has to be pressed.
export const mark = (x1, y1, x2, y2, r = 16, width = 6) => box(x1, y1, x2 - x1, y2 - y1, r, 'none', `stroke="#ff3b3b" stroke-width="${width}"`);

// The soft square of the app icons on the Home screen, around 0,0.
export const squircle = (half, fill, more = '') => {
    const k = half * 0.77;
    return path(`M0 ${-half}C${k} ${-half} ${half} ${-k} ${half} 0S${k} ${half} 0 ${half}S${-half} ${k} ${-half} 0S${-k} ${-half} 0 ${-half}Z`, fill, more);
};
export const gear = (r, fill, hole, holeFill = 'none', teeth = 6, more = '') => {
    const points = [];
    for (let tooth = 0; tooth < teeth; tooth++) {
        for (const [turn, size] of [[-0.32, 0.76], [-0.19, 1], [0.19, 1], [0.32, 0.76]]) {
            const angle = (tooth + turn) / teeth * 2 * Math.PI - Math.PI / 2;
            points.push(`${(Math.cos(angle) * r * size).toFixed(2)} ${(Math.sin(angle) * r * size).toFixed(2)}`);
        }
    }
    return path(`M${points.join('L')}Z`, fill, `stroke-linejoin="round" ${more}`) + circle(0, 0, hole, holeFill, more);
};
export const turnArrow = (r, colour, width) => line(`M${-r * 0.35} ${-r * 0.94}A${r} ${r} 0 1 0 ${r * 0.72} ${-r * 0.7}`, colour, width)
    + line(`M${-r * 0.35} ${-r * 0.94}H${r * 0.35}M${-r * 0.02} ${-r * 1.42}L${r * 0.42} ${-r * 0.94}L${-r * 0.02} ${-r * 0.46}`, colour, width);
export const house = (colour, width, door = 'none') => line('M-15 -5L0 -18L15 -5V17H-15Z', colour, width, 'stroke-linejoin="miter"') + line('M-5 17V3H5V17', colour, width * 0.85, `stroke-linejoin="miter" style="fill:${door}"`);
export const starOfDots = (r, colour, width) => {
    const ends = [0, 1, 2, 3, 4].map(turn => [Math.sin(turn * 2 * Math.PI / 5) * r, -Math.cos(turn * 2 * Math.PI / 5) * r]);
    const dot = r * 0.27;
    return ends.map(([x, y]) => line(`M${x * 0.32} ${y * 0.32}L${x * 0.72} ${y * 0.72}`, colour, width) + circle(x, y, dot, 'none', `stroke="${colour}" stroke-width="${width}"`)).join('') + circle(0, 0, dot, 'none', `stroke="${colour}" stroke-width="${width}"`);
};
// A leaf from its stalk to its tip, as wide as asked.
export const leaf = (x1, y1, x2, y2, width, fill, more = '') => {
    const [dx, dy] = [x2 - x1, y2 - y1];
    const long = Math.hypot(dx, dy);
    const [nx, ny] = [-dy / long * width, dx / long * width];
    const point = (along, side) => `${(x1 + dx * along + nx * side).toFixed(1)} ${(y1 + dy * along + ny * side).toFixed(1)}`;
    return path(`M${x1} ${y1}C${point(0.2, 0.75)} ${point(0.62, 0.72)} ${x2} ${y2}C${point(0.7, -0.55)} ${point(0.24, -0.72)} ${x1} ${y1}Z`, fill, more);
};
