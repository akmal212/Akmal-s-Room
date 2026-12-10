// Ikon cuaca beranimasi (markup SVG), sama seperti versi HTML.
export function wxIcon(kind: string, night: boolean, s = 56) {                 // ikon cuaca beranimasi; stroke ikut warna teks
  const sun = `<circle class="glow" cx="20" cy="20" r="13" fill="#FFC933" opacity=".35"/><g class="rays"><path d="M20 3v4M20 33v4M3 20h4M33 20h4M8 8l2.8 2.8M29.2 29.2 32 32M8 32l2.8-2.8M29.2 10.8 32 8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></g><circle cx="20" cy="20" r="8.5" fill="#FFC933" stroke="currentColor" stroke-width="2.2"/>`;
  const moon = `<path d="M31 24.5A12 12 0 0 1 15.5 9a12 12 0 1 0 15.5 15.5Z" fill="#FFE07A" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path class="star" d="M32 8v5M29.5 10.5h5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`;
  const cl = (x: number, y: number) => `<g class="cloud"><path d="M${x + 6} ${y + 13}a6.5 6.5 0 0 1 .6-12.9 9 9 0 0 1 17.2 2.2A5.4 5.4 0 0 1 ${x + 23.4} ${y + 13}Z" fill="#fff" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" style="color:#101410"/></g>`;
  const orb = night ? moon : sun;
  const body = kind === 'sun' ? orb : kind === 'cs' ? `<g transform="translate(-5 -5) scale(.8)" style="transform-origin:20px 20px">${orb}</g>${cl(14, 24)}`
    : kind === 'cloud' ? cl(8, 14).replace('class="cloud"', 'class="cloud" transform="scale(1.05)"')
    : `${cl(8, 8)}<path class="drop" d="M16 30l-1.6 4" stroke="#3E8FE0" stroke-width="2.2" stroke-linecap="round"/><path class="drop" d="M22 30l-1.6 4" stroke="#3E8FE0" stroke-width="2.2" stroke-linecap="round"/><path class="drop" d="M28 30l-1.6 4" stroke="#3E8FE0" stroke-width="2.2" stroke-linecap="round"/>${kind === 'storm' ? '<path class="bolt" d="M22 26l-4 6h4l-2 5 6-8h-4l2-3Z" fill="#FFC933" stroke="#101410" stroke-width="1.2" stroke-linejoin="round"/>' : ''}`;
  return `<svg class="wxi" width="${s}" height="${s}" viewBox="0 0 40 40" aria-hidden="true">${body}</svg>`;
}