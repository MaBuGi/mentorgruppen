// Illustrationerne til koncepterne: små pseudo-isometriske SVG-figurer på et 64×64-gitter. Farven kommer fra CSS-
// variablen --c (feltets farve, sat af den, der viser ikonet); klasserne .l/.m/.d (lys/mellem/mørk flade) og .s/.k
// (lys/mørk streg) står i styles.css, så figurerne virker i både lyst og mørkt tema. Et ikon kan frit skiftes ud.
import type { ReactNode } from 'react';

const Svg = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 64 64" className="ikon h-full w-full overflow-visible" aria-hidden="true">{children}</svg>
);

// En flise set skråt ovenfra; børnene tegnes fladt i 0..40 × 0..40 og lægges ned på oversiden.
function Tile({ children, y = 0 }: { children?: ReactNode; y?: number }) {
  return (
    <g transform={`translate(0 ${y})`}>
      <polygon className="m" points="6,29 32,42 32,49 6,36" />
      <polygon className="d" points="32,42 58,29 58,36 32,49" />
      <polygon className="l" points="32,16 58,29 32,42 6,29" />
      <g transform="matrix(.65 .325 -.65 .325 32 16)">{children}</g>
    </g>
  );
}
function Box({ x, y, s, h, label }: { x: number; y: number; s: number; h: number; label?: string }) {
  const t = s / 2;
  return (
    <g>
      <polygon className="m" points={`${x - s},${y} ${x},${y + t} ${x},${y + t + h} ${x - s},${y + h}`} />
      <polygon className="d" points={`${x},${y + t} ${x + s},${y} ${x + s},${y + h} ${x},${y + t + h}`} />
      <polygon className="l" points={`${x},${y - t} ${x + s},${y} ${x},${y + t} ${x - s},${y}`} />
      {label && <text x={x - s / 2} y={y + t + h / 2 + 3} className="ikon-t" fontSize={Math.min(h, s) * 0.7} textAnchor="middle"
        transform={`skewY(26.5)`} style={{ transformOrigin: `${x - s / 2}px ${y + t + h / 2}px` }}>{label}</text>}
    </g>
  );
}
function Cyl({ x, y, rx, h, top }: { x: number; y: number; rx: number; h: number; top?: ReactNode }) {
  const ry = rx * 0.45;
  return (
    <g>
      <path className="d" d={`M${x - rx},${y} v${h} a${rx},${ry} 0 0 0 ${2 * rx},0 v${-h} z`} />
      <path className="m" d={`M${x - rx},${y} v${h} a${rx},${ry} 0 0 0 ${rx},${ry} v${-h} a${rx},${ry} 0 0 1 ${-rx},${-ry} z`} />
      <ellipse className="l" cx={x} cy={y} rx={rx} ry={ry} />
      {top}
    </g>
  );
}
function Ball({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g>
      <circle className="d" cx={x} cy={y} r={r} />
      <circle className="m" cx={x - r * 0.12} cy={y - r * 0.12} r={r * 0.82} />
      <circle className="l" cx={x - r * 0.35} cy={y - r * 0.38} r={r * 0.3} />
    </g>
  );
}
const T = ({ x, y, s, children, a = 'middle' }: { x: number; y: number; s: number; children: ReactNode; a?: 'middle' | 'start' }) => (
  <text x={x} y={y} fontSize={s} textAnchor={a} className="ikon-t">{children}</text>
);

// ---------------------------------------------------------------- Regneteknik
const broeker = (
  <Svg>
    <Cyl x={30} y={34} rx={22} h={8} />
    <path className="m" d="M30,34 L52,34 A22,10 0 0 0 30,24.1 Z" transform="translate(6 -9)" />
    <path className="d" d="M36,25 v8 L58,33 v-8 z" />
    <path className="l" d="M36,25 L58,25 A22,10 0 0 0 36,15.1 Z" />
    <path className="k" d="M30,34 L8,34 M30,34 L30,43.9" strokeWidth="1.5" />
  </Svg>
);
const potenser = (
  <Svg>
    <Box x={16} y={44} s={8} h={8} />
    <Box x={32} y={38} s={8} h={14} />
    <Box x={48} y={26} s={8} h={26} />
    <T x={48} y={14} s={11}>2ⁿ</T>
  </Svg>
);
const kvadratrod = (
  <Svg>
    <Tile y={6}><rect x="8" y="8" width="24" height="24" className="m" /><rect x="8" y="8" width="12" height="12" className="d" /></Tile>
    <T x={32} y={22} s={20}>√</T>
  </Svg>
);
const procent = (
  <Svg>
    <Ball x={20} y={20} r={9} />
    <Ball x={44} y={44} r={9} />
    <path d="M48,12 L16,52" className="k" strokeWidth="6" strokeLinecap="round" />
    <path d="M48,12 L16,52" className="s" strokeWidth="2.5" strokeLinecap="round" />
  </Svg>
);
const regnsmart = (
  <Svg>
    <Box x={32} y={22} s={20} h={22} />
    <polygon className="w" points="35,4 24,24 31,24 27,38 40,18 33,18 37,4" transform="translate(0 -2)" />
  </Svg>
);

// ---------------------------------------------------------------- Algebra
const ligninger = (
  <Svg>
    <rect x="30" y="16" width="4" height="34" className="d" />
    <Cyl x={32} y={50} rx={12} h={4} />
    <path d="M8,20 L56,16" className="k" strokeWidth="3" strokeLinecap="round" />
    <path d="M8,20 l-6,14 h12 z M56,16 l-6,14 h12 z" className="m" />
    <Box x={8} y={26} s={5} h={5} />
    <Ball x={56} y={25} r={4.5} />
  </Svg>
);
const fortaelling = (
  <Svg>
    <path d="M10,6 h38 a5,5 0 0 1 5,5 v17 a5,5 0 0 1 -5,5 h-20 l-10,9 v-9 h-8 a5,5 0 0 1 -5,-5 v-17 a5,5 0 0 1 5,-5 z" className="d" transform="translate(3 4)" />
    <path d="M10,6 h38 a5,5 0 0 1 5,5 v17 a5,5 0 0 1 -5,5 h-20 l-10,9 v-9 h-8 a5,5 0 0 1 -5,-5 v-17 a5,5 0 0 1 5,-5 z" className="l" />
    <path d="M13,15 h32 M13,23 h20" className="k" fill="none" strokeWidth="3" strokeLinecap="round" />
    <T x={43} y={59} s={16}>x =</T>
  </Svg>
);
const ligningssystemer = (
  <Svg>
    <Tile><path d="M2,34 L38,4" className="s" strokeWidth="3" /><path d="M2,8 L38,32" className="k" strokeWidth="3" /><circle cx="21" cy="19" r="3.5" className="w" /></Tile>
  </Svg>
);
const andengrad = (
  <Svg>
    <Tile><path d="M4,4 Q20,64 36,4" className="k" fill="none" strokeWidth="3" /></Tile>
    <Ball x={32} y={22} r={5} />
  </Svg>
);
const foelger = (
  <Svg>
    <Box x={12} y={46} s={7} h={6} />
    <Box x={24} y={40} s={7} h={12} />
    <Box x={36} y={32} s={7} h={20} />
    <Box x={48} y={22} s={7} h={30} />
    <circle cx="56" cy="10" r="2" className="m" /><circle cx="60" cy="6" r="1.5" className="m" />
  </Svg>
);
const uligheder = (
  <Svg>
    <rect x="30" y="18" width="4" height="32" className="d" />
    <Cyl x={32} y={50} rx={12} h={4} />
    <path d="M8,12 L56,26" className="k" strokeWidth="3" strokeLinecap="round" />
    <path d="M8,12 l-6,14 h12 z M56,26 l-6,14 h12 z" className="m" />
    <Ball x={56} y={33} r={6} />
    <T x={14} y={44} s={14}>≤</T>
  </Svg>
);
const polynomier = (
  <Svg>
    <Tile><path d="M2,30 C10,-6 16,40 22,18 S34,-2 38,10" className="k" fill="none" strokeWidth="3" /></Tile>
    <T x={32} y={14} s={11}>x³</T>
  </Svg>
);
const teleskop = (
  <Svg>
    <g transform="rotate(-28 32 32)">
      <rect x="6" y="27" width="16" height="10" rx="2" className="d" />
      <rect x="20" y="25" width="16" height="14" rx="2" className="m" />
      <rect x="34" y="22" width="22" height="20" rx="3" className="l" />
    </g>
    <path d="M30,40 L22,58 M34,40 L42,58" className="k" strokeWidth="3" strokeLinecap="round" />
  </Svg>
);
const funktional = (
  <Svg>
    <Box x={32} y={26} s={22} h={20} />
    <T x={32} y={22} s={13}>f(f(x))</T>
  </Svg>
);

// ---------------------------------------------------------------- Talteori
const kvadratsaetninger = (
  <Svg>
    <Tile>
      <rect x="2" y="2" width="22" height="22" className="m" /><rect x="24" y="24" width="14" height="14" className="d" />
      <rect x="24" y="2" width="14" height="22" className="w" opacity=".55" /><rect x="2" y="24" width="22" height="14" className="w" opacity=".55" />
    </Tile>
    <T x={32} y={12} s={9}>(a+b)²</T>
  </Svg>
);
const primtal = (
  <Svg>
    <path d="M32,12 L18,32 M32,12 L46,32 M46,32 L38,50 M46,32 L56,50" className="k" strokeWidth="2.5" />
    <Ball x={32} y={12} r={8} />
    <Ball x={18} y={32} r={6} />
    <Ball x={46} y={32} r={7} />
    <Ball x={38} y={50} r={5} />
    <Ball x={56} y={50} r={5} />
  </Svg>
);
const modulaer = (
  <Svg>
    <Cyl x={32} y={30} rx={26} h={8} top={
      <g transform="matrix(1 0 0 .45 0 16.5)">
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * 2 * Math.PI;
          return <circle key={i} cx={32 + 20 * Math.sin(a)} cy={30 - 20 * Math.cos(a)} r={i % 3 ? 1.4 : 2.4} className="k" />;
        })}
        <path d="M32,30 L32,16 M32,30 L43,36" className="k" strokeWidth="3" strokeLinecap="round" />
      </g>} />
  </Svg>
);
const delelighed = (
  <Svg>
    {[0, 1, 2].map((r) => [0, 1, 2].map((c) => <Box key={`${r}${c}`} x={20 + c * 12 - r * 0} y={22 + r * 12} s={5} h={5} />))}
    <path d="M10,18 L54,18 M10,30 L54,30 M10,42 L54,42" className="k" strokeWidth="1" opacity=".0" />
    <T x={50} y={14} s={12}>÷</T>
  </Svg>
);
const bjergtop = (
  <Svg>
    <path d="M8,52 L26,24 L34,35 L42,20 L58,52 Z" className="k" fill="none" strokeWidth="3" strokeLinejoin="round" />
    <path d="M42,20 L42,6 L53,10 L42,14" className="k" fill="none" strokeWidth="2.5" strokeLinejoin="round" />
  </Svg>
);
const faktorisering = (
  <Svg>
    <Box x={32} y={12} s={13} h={8} />
    <path d="M24,28 L18,35 M40,28 L46,35" className="k" strokeWidth="2.5" strokeLinecap="round" />
    <Box x={16} y={42} s={11} h={9} />
    <Box x={48} y={42} s={11} h={9} />
    <T x={32} y={50} s={14}>·</T>
  </Svg>
);
const sfd = (
  <Svg>
    <Tile>
      <circle cx="15" cy="20" r="13" className="m" opacity=".9" />
      <circle cx="25" cy="20" r="13" className="d" opacity=".75" />
    </Tile>
    <T x={32} y={14} s={10}>gcd</T>
  </Svg>
);
const sidsteciffer = (
  <Svg>
    <Box x={20} y={30} s={10} h={14} />
    <Box x={34} y={30} s={10} h={14} />
    <Box x={50} y={24} s={11} h={20} />
    <T x={50} y={20} s={14}>7</T>
  </Svg>
);
const diofantisk = (
  <Svg>
    <Tile>
      {[0, 1, 2, 3, 4].map((i) => [0, 1, 2, 3, 4].map((j) => <circle key={`${i}${j}`} cx={4 + i * 8} cy={4 + j * 8} r="1.6" className="k" />))}
      <path d="M0,36 L40,6" className="s" strokeWidth="2.5" />
      <circle cx="12" cy="27" r="3" className="w" /><circle cx="28" cy="15" r="3" className="w" />
    </Tile>
  </Svg>
);

// ---------------------------------------------------------------- Geometri
const arealer = (
  <Svg>
    <Tile><polygon points="4,36 36,36 14,6" className="m" /><polygon points="14,6 36,36 36,6" className="d" opacity=".5" /></Tile>
    <T x={32} y={14} s={10}>½gh</T>
  </Svg>
);
const trigonometri = (
  <Svg>
    <Tile>
      <circle cx="20" cy="20" r="16" fill="none" className="k" strokeWidth="2" />
      <path d="M20,20 L36,20 M20,20 L31,8.5" className="k" strokeWidth="2.5" />
      <path d="M31,8.5 L31,20" className="s" strokeWidth="2.5" />
      <path d="M26,20 A6,6 0 0 0 24.2,15.7" className="s" fill="none" strokeWidth="2" />
    </Tile>
    <T x={32} y={14} s={11}>sin</T>
  </Svg>
);
const vinkeljagt = (
  <Svg>
    <Tile>
      <polygon points="4,34 36,30 16,4" className="m" />
      <path d="M10,33.3 A6,6 0 0 0 7.6,29" className="k" fill="none" strokeWidth="2.5" />
      <path d="M30,30.8 A6,6 0 0 0 32,25" className="w" fill="none" strokeWidth="2.5" />
      <path d="M13,8.5 A5,5 0 0 0 19.5,8.4" className="k" fill="none" strokeWidth="2.5" />
    </Tile>
    <T x={32} y={14} s={11}>α+β+γ</T>
  </Svg>
);
const inversion = (
  <Svg>
    <Tile>
      <circle cx="20" cy="20" r="12" fill="none" className="k" strokeWidth="2.5" />
      <path d="M20,20 L38,20" className="k" strokeWidth="1.5" strokeDasharray="2 2" />
      <circle cx="20" cy="20" r="2" className="k" />
      <circle cx="27" cy="20" r="2.6" className="w" /><circle cx="37" cy="20" r="2.6" className="d" />
    </Tile>
  </Svg>
);
const pythagoras = (
  <Svg>
    <Tile>
      <polygon points="14,26 26,26 14,14" className="w" />
      <rect x="14" y="26" width="12" height="12" className="m" />
      <rect x="2" y="14" width="12" height="12" className="m" />
      <polygon points="14,14 26,26 38,14 26,2" className="d" />
    </Tile>
  </Svg>
);
const ligedannet = (
  <Svg>
    <Tile><polygon points="2,36 16,36 6,24" className="m" /><polygon points="18,36 38,36 24,8" className="d" /></Tile>
    <T x={32} y={14} s={12}>∼</T>
  </Svg>
);
const cirkel = (
  <Svg>
    <Tile>
      <circle cx="20" cy="20" r="17" className="m" />
      <path d="M5,28 L20,3 L36,24" className="k" fill="none" strokeWidth="2" />
      <path d="M5,28 L20,20 L36,24" className="w" fill="none" strokeWidth="2" />
    </Tile>
  </Svg>
);
const centre = (
  <Svg>
    <Tile>
      <polygon points="2,36 38,36 14,4" className="m" />
      <path d="M2,36 L26,20 M38,36 L8,20 M14,4 L20,36" className="k" fill="none" strokeWidth="1.8" />
      <circle cx="18" cy="25.3" r="2.8" className="w" />
    </Tile>
  </Svg>
);
const indskrivelig = (
  <Svg>
    <Tile>
      <circle cx="20" cy="20" r="17" className="m" />
      <polygon points="6,10 31,6 36,26 12,35" className="d" />
      <path d="M6,10 L36,26 M31,6 L12,35" className="k" strokeWidth="1.5" />
    </Tile>
  </Svg>
);
const homoteti = (
  <Svg>
    <Tile>
      <path d="M0,40 L24,0 M0,40 L40,26.7 M0,40 L33,0" className="k" strokeWidth="1.2" strokeDasharray="2 2" />
      <polygon points="8.1,26.5 16.2,34.6 14.9,22" className="w" />
      <polygon points="18,10 36,28 33,0" className="d" />
      <circle cx="0" cy="40" r="2.4" className="k" />
    </Tile>
  </Svg>
);
const punktspotens = (
  <Svg>
    <Tile>
      <circle cx="22" cy="22" r="14" className="m" />
      <path d="M0,4 L40,30 M0,4 L32,40" className="k" strokeWidth="2" />
      <circle cx="0" cy="4" r="2.6" className="w" />
    </Tile>
  </Svg>
);

// ---------------------------------------------------------------- Kombinatorik
const taeldet = (
  <Svg>
    {[[12, 46], [24, 46], [36, 46], [48, 46], [18, 36], [30, 36], [42, 36], [24, 26], [36, 26], [30, 16]].map(([x, y], i) => (
      <Ball key={i} x={x} y={y} r={5.5} />
    ))}
  </Svg>
);
const skuffe = (
  <Svg>
    <Box x={18} y={30} s={12} h={16} />
    <Box x={44} y={30} s={12} h={16} />
    <Ball x={14} y={26} r={5} /><Ball x={22} y={22} r={5} /><Ball x={46} y={26} r={5} />
  </Svg>
);
// (a+b)ⁿ på en flise, med to små kasser for a og b.
const binomial = (
  <Svg>
    <Tile y={6} />
    <Box x={22} y={28} s={7} h={9} label="a" />
    <Box x={42} y={28} s={7} h={9} label="b" />
    <T x={32} y={17} s={13}>(a+b)ⁿ</T>
  </Svg>
);
const pascal = (
  <Svg>
    {[[32, 10], [24, 22], [40, 22], [16, 34], [32, 34], [48, 34], [8, 46], [24, 46], [40, 46], [56, 46]].map(([x, y], i) => (
      <Box key={i} x={x} y={y} s={6} h={5} />
    ))}
  </Svg>
);
const graf = (
  <Svg>
    <path d="M14,18 L46,12 L52,40 L22,50 Z M14,18 L52,40 M46,12 L22,50" className="k" strokeWidth="2.5" fill="none" />
    <Ball x={14} y={18} r={6} /><Ball x={46} y={12} r={6} /><Ball x={52} y={40} r={6} /><Ball x={22} y={50} r={6} />
  </Svg>
);
const rekursion = (
  <Svg>
    <Box x={32} y={30} s={24} h={4} />
    <Box x={32} y={24} s={17} h={4} />
    <Box x={32} y={18} s={11} h={4} />
    <Box x={32} y={12} s={6} h={4} />
  </Svg>
);
const invarianter = (
  <Svg>
    <path d="M14,32 A18,18 0 0 1 46,18" className="k" fill="none" strokeWidth="3" />
    <path d="M50,32 A18,18 0 0 1 18,46" className="k" fill="none" strokeWidth="3" />
    <polygon points="46,12 52,22 42,22" className="k" /><polygon points="18,52 12,42 22,42" className="k" />
    <polygon points="32,20 42,30 32,44 22,30" className="m" />
    <polygon points="32,20 42,30 32,30 22,30" className="l" />
  </Svg>
);
const farve = (
  <Svg>
    <Tile>{[0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => (i + j) % 2 ? <rect key={`${i}${j}`} x={i * 10} y={j * 10} width="10" height="10" className="d" /> : null))}</Tile>
  </Svg>
);
const spil = (
  <Svg>
    <Cyl x={32} y={48} rx={14} h={5} />
    <path d="M24,48 Q26,34 28,30 L36,30 Q38,34 40,48 Z" className="m" />
    <path d="M24,48 Q26,34 28,30 L32,30 L32,48 Z" className="l" opacity=".5" />
    <rect x="25" y="25" width="14" height="5" rx="2" className="d" />
    <Ball x={32} y={18} r={8} />
  </Svg>
);

const bevis = (
  <Svg>
    <Box x={32} y={22} s={20} h={22} />
    <path d="M18,24 L28,29 M18,30 L28,35 M36,29 L46,24 M36,35 L42,32" className="k" strokeWidth="2" />
    <rect x="40" y="34" width="8" height="8" className="d" transform="skewY(-26.5)" style={{ transformOrigin: '44px 38px' }} />
  </Svg>
);
// Modstrid: to pile, der støder sammen.
const modstrid = (
  <Svg>
    <Tile y={6} />
    <path d="M6,26 H26 M58,26 H38" className="k" strokeWidth="5" strokeLinecap="round" />
    <path d="M20,18 L28,26 L20,34 M44,18 L36,26 L44,34" className="k" fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M32,4 V12 M23,7 L26,13 M41,7 L38,13" className="s" strokeWidth="2.5" strokeLinecap="round" />
  </Svg>
);
// Kontraposition: p => q vendes om til ikke q => ikke p.
const kontraposition = (
  <Svg>
    <Box x={16} y={36} s={12} h={14} label="p" />
    <Box x={48} y={36} s={12} h={14} label="q" />
    <path d="M18,22 Q32,8 46,20" className="k" fill="none" strokeWidth="3" strokeLinecap="round" />
    <polygon points="50,24 40,21 47,14" className="k" />
    <path d="M46,60 H20" className="k" strokeWidth="3" strokeLinecap="round" />
    <polygon points="14,60 22,55 22,65" className="k" />
  </Svg>
);
// Induktion: dominobrikker, der vælter hinanden.
const induktion = (
  <Svg>
    <ellipse cx="32" cy="54" rx="28" ry="7" className="d" />
    <g transform="rotate(48 14 52)"><rect x="10" y="22" width="8" height="30" rx="1.5" className="l" /><rect x="15" y="22" width="3" height="30" className="d" /></g>
    <g transform="rotate(26 28 52)"><rect x="24" y="22" width="8" height="30" rx="1.5" className="l" /><rect x="29" y="22" width="3" height="30" className="d" /></g>
    <g><rect x="42" y="22" width="8" height="30" rx="1.5" className="l" /><rect x="47" y="22" width="3" height="30" className="d" /></g>
    <path d="M10,14 Q22,4 34,12" className="k" fill="none" strokeWidth="2.5" strokeLinecap="round" />
    <polygon points="38,16 29,14 35,8" className="k" />
  </Svg>
);
// Antag uden tab af generalitet: a <= b <= c.
const utag = (
  <Svg>
    <Box x={13} y={42} s={9} h={8} label="a" />
    <Box x={32} y={32} s={9} h={18} label="b" />
    <Box x={51} y={20} s={9} h={30} label="c" />
  </Svg>
);
const forgrening = (
  <Svg>
    <path d="M32,54 L32,36 M32,36 L16,22 M32,36 L48,22 M32,36 L32,18" className="k" fill="none" strokeWidth="3" />
    <Ball x={16} y={18} r={6} /><Ball x={32} y={14} r={6} /><Ball x={48} y={18} r={6} />
  </Svg>
);
const traek = (
  <Svg>
    <Box x={14} y={38} s={8} h={8} /><Box x={32} y={30} s={8} h={14} /><Box x={50} y={22} s={8} h={20} />
    <path d="M20,30 Q24,20 28,22 M38,22 Q42,12 46,14" className="k" fill="none" strokeWidth="2.5" />
    <polygon points="28,18 30,24 25,23" className="k" /><polygon points="46,10 48,16 43,15" className="k" />
  </Svg>
);

// ---------------------------------------------------------------- Felternes ikoner
const felt_regne = (
  <Svg>
    <Box x={32} y={20} s={22} h={26} />
    {[0, 1, 2].map((r) => [0, 1, 2].map((c) => (
      <ellipse key={`${r}${c}`} cx={20 + c * 12 - r * 0} cy={14 + c * 6 + r * 6 - 6} rx="3.6" ry="1.8" className="w" opacity=".9" transform={`translate(${r * -0} 0)`} />
    )))}
  </Svg>
);

export const KONCEPT_IKON: Record<string, ReactNode> = {
  broeker, potenser, kvadratrod, procent, regnsmart,
  ligninger, fortaelling, ligningssystemer, andengrad, foelger, uligheder, polynomier, teleskop, funktional,
  kvadratsaetninger, primtal, faktorisering, modulaer, delelighed, bjergtop, sfd, sidsteciffer, diofantisk,
  arealer, trigonometri, vinkeljagt, inversion, pythagoras, ligedannet, cirkel, punktspotens, centre, indskrivelig, homoteti,
  taeldet, skuffe, pascal, binomial, graf, rekursion, invarianter, farve, spil,
  bevis, modstrid, kontraposition, induktion, utag, forgrening, traek,
  felt_regne,
};

// ---------------------------------------------------------------- Små streg-ikoner til menu og knapper (24×24)
const Line = ({ children, className = 'h-5 w-5' }: { children: ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
export const IkonTrae = (p: { className?: string }) => <Line {...p}><path d="M12 22v-8M12 14l-4-3M12 12l4-3" /><circle cx="12" cy="7" r="4" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="11" r="3" /></Line>;
export const IkonVideoer = (p: { className?: string }) => <Line {...p}><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M10 9l5 3-5 3z" fill="currentColor" /></Line>;
export const IkonRunde2 = (p: { className?: string }) => <Line {...p}><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13 7l4 4" /></Line>;
export const IkonStrategi = (p: { className?: string }) => <Line {...p}><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-3.5 10.9c.4.3.5.7.5 1.1h6c0-.4.1-.8.5-1.1A6 6 0 0 0 12 3z" /></Line>;
export const IkonTegn = (p: { className?: string }) => <Line {...p}><circle cx="11" cy="13" r="7" /><path d="M4 20 20 4" /><circle cx="11" cy="13" r="1" /></Line>;
export const IkonMig = (p: { className?: string }) => <Line {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></Line>;
export const IkonAdmin = (p: { className?: string }) => <Line {...p}><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M9 12l2 2 4-4" /></Line>;
export const IkonLydTil = (p: { className?: string }) => <Line {...p}><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M16 9a3 3 0 0 1 0 6M18.5 6.5a7 7 0 0 1 0 11" /></Line>;
export const IkonLydFra = (p: { className?: string }) => <Line {...p}><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M17 10l4 4M21 10l-4 4" /></Line>;
export const IkonLaas = (p: { className?: string }) => <Line {...p}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></Line>;
export const IkonLaasOp = (p: { className?: string }) => <Line {...p}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 7.5-2" /></Line>;
export const IkonKlokke = (p: { className?: string }) => <Line {...p}><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" /></Line>;
export const IkonHint = IkonStrategi;
export const IkonPlay = (p: { className?: string }) => <Line {...p}><path d="M7 4l13 8-13 8z" fill="currentColor" /></Line>;
export const IkonKryds = (p: { className?: string }) => <Line {...p}><path d="M6 6l12 12M18 6L6 18" /></Line>;
export const IkonKamera = (p: { className?: string }) => <Line {...p}><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></Line>;
export const IkonPlan = (p: { className?: string }) => <Line {...p}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /><circle cx="19" cy="6" r="2.5" /></Line>;
