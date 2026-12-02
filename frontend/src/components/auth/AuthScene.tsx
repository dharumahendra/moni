import { PIN, PLANE_BODY, PLANE_COCKPIT, PLANE_WINDOWS } from "./sceneShapes";

/**
 * Latar halaman Masuk/Daftar (moni-design.pen, "Login Screen"): foto langit, jalur putus-putus yang meliuk di
 * belakang kartu dari pesawat (kiri bawah) ke pin tujuan (kanan atas). Animasi (jalur mengalir, pesawat melayang,
 * cincin pin berdenyut) ada di globals.css dan mati saat prefers-reduced-motion.
 */

// Jalur dimulai tepat di depan hidung pesawat dan searah dengan pesawat (rotate 62° = arah -28°), supaya garisnya
// terlihat keluar dari pesawat. Hidung desktop ≈ (235, 701), mobile ≈ (92.6, 761).

type Contrail = { d: string; from: [number, number]; to: [number, number] };

type Scene = {
  id: string;
  viewBox: string;
  route: string;
  routeWidth: number;
  dash: string;
  contrails: { glow: Contrail; left: Contrail; right: Contrail };
  contrailWidth: number;
  glowWidth: number;
  glowBlur: number;
  plane: { x: number; y: number; scale: number };
  shadow: { x: number; y: number; blur: number };
  pin: { x: number; y: number; size: number };
  ring: { cx: number; cy: number; rx: number; ry: number; stroke: number };
  glow: { cx: number; cy: number; rx: number; ry: number };
  core: { cx: number; cy: number; r: number };
};

/** Ekor contrail: arah garis sama untuk semua, hanya titik awal yang berbeda. */
function contrail(x: number, y: number, dx: number, dy: number, d: string): Contrail {
  return { d, from: [x + dx, y + dy], to: [x, y] };
}

const desktop: Scene = {
  id: "d",
  viewBox: "0 0 1440 900",
  route: "M240 698c53-28 0-98 140-138 140-40 220 80 340-40 120-120 260-50 340-180 60-100 130-110 192-156",
  routeWidth: 2.5,
  dash: "10 10",
  contrails: {
    glow: contrail(161, 742, -155, 76, "M161 742c-41 20-91 44-155 76"),
    left: contrail(159, 738, -155, 76, "M159 738c-41 20-91 44-155 76"),
    right: contrail(163, 747, -155, 76, "M163 747c-41 20-91 44-155 76"),
  },
  contrailWidth: 2.5,
  glowWidth: 14,
  glowBlur: 4,
  plane: { x: 216.859, y: 636.881, scale: 1 },
  shadow: { x: 252.859, y: 694.881, blur: 4 },
  pin: { x: 1213, y: 114, size: 78 },
  ring: { cx: 1252, cy: 186, rx: 42, ry: 14, stroke: 1.5 },
  glow: { cx: 1252, cy: 186, rx: 55, ry: 20 },
  core: { cx: 1252, cy: 147, r: 10 },
};

const mobileTail: [number, number] = [-83.88, 49.6];

const mobile: Scene = {
  id: "m",
  viewBox: "0 0 390 844",
  route: "M92.396 761.155c35-19 27.604-60 57.604-121.155 70-80-30-210 80-290 90-70 70-160 108-223",
  routeWidth: 1.6,
  dash: "6 6",
  contrails: {
    glow: contrail(59.286, 778.76, ...mobileTail, "M59.286 778.76c-26.488 15.084-52.977 31.168-83.88 49.6"),
    left: contrail(57.886, 776.16, ...mobileTail, "M57.886 776.16c-26.488 15.084-52.977 31.168-83.88 49.6"),
    right: contrail(60.686, 781.36, ...mobileTail, "M60.686 781.36c-26.488 15.084-52.977 31.168-83.88 49.6"),
  },
  contrailWidth: 1.6,
  glowWidth: 9,
  glowBlur: 2.5,
  plane: { x: 82.614, y: 725.711, scale: 0.55 },
  shadow: { x: 102.614, y: 757.711, blur: 2.5 },
  pin: { x: 316.5, y: 90, size: 43 },
  ring: { cx: 337.9, cy: 129.6, rx: 23, ry: 7.7, stroke: 1 },
  glow: { cx: 337.95, cy: 129.6, rx: 30.25, ry: 11 },
  core: { cx: 338, cy: 108.2, r: 5.5 },
};

function Plane({ withWindows }: { withWindows?: boolean }) {
  return (
    <>
      <path d={PLANE_BODY} />
      {withWindows && (
        <g fill="#22324a">
          <path d={PLANE_COCKPIT} />
          {PLANE_WINDOWS.map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={0.87} />
          ))}
        </g>
      )}
    </>
  );
}

function SceneSvg({ s, className, preserve }: { s: Scene; className: string; preserve: string }) {
  const id = (name: string) => `auth-${s.id}-${name}`;
  const trails = [
    { key: "glow", c: s.contrails.glow, width: s.glowWidth, alpha: 0.35, blur: s.glowBlur },
    { key: "left", c: s.contrails.left, width: s.contrailWidth, alpha: 0.95, blur: 0.3 },
    { key: "right", c: s.contrails.right, width: s.contrailWidth, alpha: 0.95, blur: 0.3 },
  ];

  return (
    <svg aria-hidden className={className} viewBox={s.viewBox} preserveAspectRatio={preserve} fill="none">
      <defs>
        {trails.map(({ key, c, alpha }) => (
          <linearGradient
            key={key}
            id={id(`trail-${key}`)}
            gradientUnits="userSpaceOnUse"
            x1={c.from[0]}
            y1={c.from[1]}
            x2={c.to[0]}
            y2={c.to[1]}
          >
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#fff" stopOpacity={alpha} />
          </linearGradient>
        ))}
        {trails.map(({ key, blur }) => (
          <filter key={key} id={id(`blur-${key}`)} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation={blur} />
          </filter>
        ))}
        <filter id={id("shadow")} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={s.shadow.blur} />
        </filter>
        <filter id={id("pin")} x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="0" dy={(10 * s.pin.size) / 78} stdDeviation={(6 * s.pin.size) / 78} floodColor="#1f4e8c" floodOpacity="0.35" />
        </filter>
        <radialGradient id={id("glow")}>
          <stop offset="0" stopColor="#fff" stopOpacity="0.8" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>

      <path
        className="auth-route"
        d={s.route}
        stroke="#fff"
        strokeOpacity="0.9"
        strokeWidth={s.routeWidth}
        strokeLinecap="round"
        strokeDasharray={s.dash}
      />

      <g className="auth-plane">
        {trails.map(({ key, c, width }) => (
          <path
            key={key}
            d={c.d}
            stroke={`url(#${id(`trail-${key}`)})`}
            strokeWidth={width}
            strokeLinecap="round"
            filter={`url(#${id(`blur-${key}`)})`}
          />
        ))}
        <g
          fill="#1f4e8c"
          fillOpacity="0.25"
          filter={`url(#${id("shadow")})`}
          transform={`translate(${s.shadow.x} ${s.shadow.y}) rotate(62) scale(${s.plane.scale})`}
        >
          <Plane />
        </g>
        <g fill="#fff" transform={`translate(${s.plane.x} ${s.plane.y}) rotate(62) scale(${s.plane.scale})`}>
          <Plane withWindows />
        </g>
      </g>

      <ellipse cx={s.glow.cx} cy={s.glow.cy} rx={s.glow.rx} ry={s.glow.ry} fill={`url(#${id("glow")})`} />
      <ellipse
        className="auth-pin-ring"
        cx={s.ring.cx}
        cy={s.ring.cy}
        rx={s.ring.rx}
        ry={s.ring.ry}
        stroke="#fff"
        strokeOpacity="0.55"
        strokeWidth={s.ring.stroke}
      />
      <circle cx={s.core.cx} cy={s.core.cy} r={s.core.r} fill="var(--color-lime)" />
      <path
        d={PIN}
        fill="#fff"
        fillRule="evenodd"
        filter={`url(#${id("pin")})`}
        transform={`translate(${s.pin.x} ${s.pin.y}) scale(${s.pin.size / 78})`}
      />
    </svg>
  );
}

export function AuthScene() {
  return (
    <div aria-hidden className="fixed inset-0 -z-10 overflow-hidden bg-linear-to-b from-[#86bfea] via-[#c4e0f5] to-[#eef6fc]">
      {/* eslint-disable-next-line @next/next/no-img-element -- latar dekoratif, ukuran tetap; tidak perlu optimasi next/image */}
      <img src="/auth-sky.webp" alt="" className="absolute inset-0 size-full object-cover" />
      <div className="absolute inset-0 bg-linear-to-b from-[#6faee3d9] via-[#9ccaee80] via-35% to-[#bfddf400] to-62%" />
      <SceneSvg s={desktop} preserve="xMidYMid meet" className="absolute inset-0 hidden size-full md:block" />
      <SceneSvg s={mobile} preserve="xMidYMid slice" className="absolute inset-0 size-full md:hidden" />
    </div>
  );
}
