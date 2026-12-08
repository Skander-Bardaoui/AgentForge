import { writeFile } from 'node:fs/promises';

const HEX = 'M32 5.5 L54.2 18.3 L54.2 45.7 L32 58.5 L9.8 45.7 L9.8 18.3 Z';
const A_LEG = 'M21.6 45 L32 18.5 L42.4 45';
const A_BAR = 'M25.4 37 H38.6';

const chips = [
  { label: 'Framework', width: 114 },
  { label: 'Environment', width: 130 },
  { label: 'Install', width: 84 },
  { label: 'Project', width: 88 },
  { label: 'AI agent', width: 98 },
];
const gap = 28;
const totalWidth = chips.reduce((sum, chip) => sum + chip.width, 0) + gap * (chips.length - 1);
let cursor = (1280 - totalWidth) / 2;

function render(palette) {
  const chipX = [];
  for (const chip of chips) {
    chipX.push({ ...chip, x: cursor });
    cursor += chip.width + gap;
  }
  cursor = (1280 - totalWidth) / 2;

  const chipMarkup = chipX
    .map((chip, index) => {
      const center = chip.x + chip.width / 2;
      const chevron =
        index < chipX.length - 1
          ? `<path d="M0 0 L4.5 4.5 L0 9" fill="none" stroke="${palette.muted}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" transform="translate(${chip.x + chip.width + 11.5} 311)" opacity="0.7"/>`
          : '';

      return `${chevron}
    <g class="rise" style="animation-delay:${(0.95 + index * 0.12).toFixed(2)}s">
      <rect class="chip" style="animation-delay:${(index * 0.4).toFixed(2)}s" x="${chip.x}" y="296" width="${chip.width}" height="40" rx="20" fill="${palette.chipBg}" stroke="${palette.chipBorder}" stroke-width="1"/>
      <text x="${center}" y="321" text-anchor="middle" font-family="Inter, 'Segoe UI', system-ui, -apple-system, sans-serif" font-size="14" font-weight="600" fill="${palette.chipText}">${chip.label}</text>
    </g>`;
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 380" width="1280" height="380" role="img" aria-labelledby="hero-title hero-desc">
  <title id="hero-title">AgentForge — configure stacks, verify toolchains, forge AI-ready projects</title>
  <desc id="hero-desc">Animated AgentForge banner: the hexagon monogram draws in above the product name and the five setup steps, Framework, Environment, Install, Project and AI agent, appear in sequence.</desc>
  <style>
    @keyframes rise { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
    @keyframes tileIn { from { opacity: 0; transform: scale(0.72); } to { opacity: 1; transform: scale(1); } }
    @keyframes draw { to { stroke-dashoffset: 0; } }
    @keyframes fillIn { to { opacity: 1; } }
    @keyframes ping { 0% { opacity: 0.5; transform: scale(1); } 70% { opacity: 0; transform: scale(1.4); } 100% { opacity: 0; transform: scale(1.4); } }
    @keyframes wave { 0%, 62%, 100% { fill: ${palette.chipBg}; } 12%, 34% { fill: ${palette.chipHl}; } }
    .rise { opacity: 0; animation: rise 0.7s cubic-bezier(0.2, 0.7, 0.2, 1) forwards; }
    .tile { opacity: 0; transform-box: fill-box; transform-origin: center; animation: tileIn 0.6s cubic-bezier(0.2, 0.7, 0.2, 1) 0.1s forwards; }
    .hex-stroke { stroke-dasharray: 210; stroke-dashoffset: 210; animation: draw 1.1s ease 0.5s forwards; }
    .hex-fill { opacity: 0; animation: fillIn 0.35s ease 0.72s forwards; }
    .a-draw { stroke-dasharray: 90; stroke-dashoffset: 90; animation: draw 0.8s ease 1.05s forwards; }
    .ring { opacity: 0; transform-box: fill-box; transform-origin: center; animation: ping 5.6s ease-out 1.8s infinite; }
    .ring.late { animation-delay: 4.6s; }
    .chip { animation: wave 9s ease-in-out infinite; }
    @media (prefers-reduced-motion: reduce) {
      .rise, .tile { opacity: 1; animation: none; }
      .hex-stroke, .a-draw { stroke-dashoffset: 0; animation: none; }
      .ring, .chip { animation: none; }
    }
  </style>
  <rect x="1" y="1" width="1278" height="378" rx="24" fill="${palette.bg}" stroke="${palette.border}" stroke-width="2"/>
  <rect x="2" y="2" width="1276" height="376" rx="23" fill="url(#dots)"/>
  <defs>
    <pattern id="dots" width="26" height="26" patternUnits="userSpaceOnUse">
      <circle cx="1.5" cy="1.5" r="1.2" fill="${palette.dot}"/>
    </pattern>
  </defs>

  <g class="ring"><rect x="576" y="56" width="128" height="128" rx="29" fill="none" stroke="${palette.accent}" stroke-width="1.5"/></g>
  <g class="ring late"><rect x="576" y="56" width="128" height="128" rx="29" fill="none" stroke="${palette.accent}" stroke-width="1.5"/></g>

  <g transform="translate(584 64) scale(1.75)">
    <rect class="tile" x="0" y="0" width="64" height="64" rx="14.4" fill="#1D4ED8"/>
    <path class="hex-stroke" d="${HEX}" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linejoin="round"/>
    <path class="hex-fill" d="${HEX}" fill="#FFFFFF"/>
    <path class="a-draw" d="${A_LEG}" fill="none" stroke="#1D4ED8" stroke-width="6.6" stroke-linejoin="miter" stroke-linecap="butt"/>
    <path class="a-draw" d="${A_BAR}" fill="none" stroke="#1D4ED8" stroke-width="6.6" stroke-linecap="butt"/>
  </g>

  <text class="rise" style="animation-delay:0.4s" x="640" y="238" text-anchor="middle" font-family="Inter, 'Segoe UI', system-ui, -apple-system, sans-serif" font-size="54" font-weight="700" letter-spacing="-1.4" fill="${palette.text}">AgentForge</text>
  <text class="rise" style="animation-delay:0.58s" x="640" y="274" text-anchor="middle" font-family="Inter, 'Segoe UI', system-ui, -apple-system, sans-serif" font-size="20" font-weight="400" fill="${palette.muted}">Configure the stack. Verify the tools. Forge AI-ready projects.</text>

${chipMarkup}
</svg>
`;
}

const light = {
  bg: '#F8FAFC',
  border: '#E2E8F0',
  dot: '#CBD5E1',
  text: '#0F172A',
  muted: '#64748B',
  accent: '#1D4ED8',
  chipBg: '#FFFFFF',
  chipBorder: '#E2E8F0',
  chipHl: '#EFF6FF',
  chipText: '#334155',
};

const dark = {
  bg: '#0F172A',
  border: '#1E293B',
  dot: '#334155',
  text: '#F8FAFC',
  muted: '#94A3B8',
  accent: '#3B82F6',
  chipBg: '#16213A',
  chipBorder: '#26344F',
  chipHl: '#1E3A6E',
  chipText: '#E2E8F0',
};

await writeFile('docs/assets/hero-light.svg', render(light));
await writeFile('docs/assets/hero-dark.svg', render(dark));
console.log('heroes written');
