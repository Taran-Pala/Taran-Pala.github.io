import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF, OrthographicCamera, useTexture, Float, Loader, Html, Text3D, Center } from "@react-three/drei";
import{useEffect, useRef, useMemo, useState} from "react";
import {useControls, folder, Leva, monitor} from "leva";
import * as THREE from "three";
import { Perf } from 'r3f-perf'
import { lazy, Suspense } from "react";
import "./App.css";

const FONT = "assets/fonts/helvetiker_bold.typeface.json";

const GLASS = { color: "#d6fbff", transmission: 5, thickness: 0.5, roughness: 0, ior: 1.3 };

const HINT_TEXT = "Pop me!";
const HINT_MS = 3000;            // how long the bubble stays up
const HINT_GAP = [1000, 20000];  // random wait before each hint, in ms

const WORD_SETS = [
  [
    { text: "HAND",  anchor: [-0.75, 0.6], size: 0.5 },
    { text: "CODED", anchor: [0.7, 0.6],   size: 0.5 },
  ],
  [
    { text: "TWINNAMON", anchor: [-0.5, 0.6],  size: 0.5 },
    { text: "ROLL", anchor: [0.7, 0.5],   size: 0.5 },
  ],
  [
    { text: "HAMON", anchor: [-0.6, 0.6], size: 0.5 },
    { text: "OVERDRIVE", anchor: [0.4, 0.6],  size: 0.5 },
  ],
  [
    { text: "CLANNAD", anchor: [-0.5, 0.6], size: 0.5 },
    { text: "AFTERSTORY", anchor: [0.4, 0.6],  size: 0.5 },
  ],
  [
    { text: "CLANNAD", anchor: [-0.5, 0.6], size: 0.5 },
    { text: "AFTERSTORY", anchor: [0.4, 0.6],  size: 0.5 },
  ],
];

function PopOrb({ from, to, z, r, sp, fi }) {
  const g = useRef();
  useFrame((_, dt) => {
    const o = g.current;
    if (!o) return;
    o.position.x = THREE.MathUtils.damp(o.position.x, to[0], 5, dt);
    o.position.y = THREE.MathUtils.damp(o.position.y, to[1], 5, dt);
    o.scale.setScalar(THREE.MathUtils.damp(o.scale.x, 1, 7, dt));
  });
  return (
    <Float speed={sp} floatIntensity={fi} rotationIntensity={0.4}>
      <group ref={g} position={[from[0], from[1], z]} scale={0.01}>
        <mesh>
          <sphereGeometry args={[r, 40, 40]} />
          <meshPhysicalMaterial {...GLASS} />
        </mesh>
      </group>
    </Float>
  );
}

function FloatWord({ text, position, s, k, speed }) {
  const { width, height } = useThree((st) => st.viewport);
  const spin = useRef();
  const textW = useRef(s * text.length * 0.8);
  const [hover, setHover] = useState(false);
  const [popped, setPopped] = useState(false);
  const [orbs, setOrbs] = useState([]);
  const [hint, setHint] = useState(false);

  // every so often: show the bubble, hide it after HINT_MS, wait a random gap, repeat
  useEffect(() => {
    if (popped) { setHint(false); return; }
    let showT, hideT;
    const wait = () => HINT_GAP[0] + Math.random() * (HINT_GAP[1] - HINT_GAP[0]);
    const schedule = () => {
      showT = setTimeout(() => {
        setHint(true);
        hideT = setTimeout(() => { setHint(false); schedule(); }, HINT_MS);
      }, wait());
    };
    schedule();
    return () => { clearTimeout(showT); clearTimeout(hideT); };
  }, [popped]);

  useFrame((_, dt) => {
    const g = spin.current;
    if (!g || !g.visible) return;
    const target = popped ? 0 : hover ? 1.08 : 1;
    const v = THREE.MathUtils.damp(g.scale.x, target, popped ? 16 : 8, dt);
    g.scale.setScalar(v);
    if (popped && v < 0.02) g.visible = false;
  });

  const pop = (e) => {
    e.stopPropagation();
    if (popped) return;
    setPopped(true);
    document.body.style.cursor = "auto";

    const c = new THREE.Vector3();
    spin.current.getWorldPosition(c);
    const n = Math.max(3, text.replace(/\s/g, "").length);
    const w = textW.current;
    const clampX = (x) => Math.min(Math.max(x, -width * 0.48), width * 0.48);
    const clampY = (y) => Math.min(Math.max(y, -height * 0.46), height * 0.46);

    setOrbs(
      Array.from({ length: n }, () => ({
        from: [c.x, c.y],
        to: [
          clampX(c.x + (Math.random() - 0.5) * w * 1.6),
          clampY(c.y + (Math.random() - 0.5) * s * 3),
        ],
        z: -0.5 + Math.random(),
        r: s * (0.18 + Math.random() * 0.22),
        sp: 0.6 + Math.random() * 1.4,
        fi: (3 + Math.random() * 6) * k,
      }))
    );
  };

  return (
    <>
      <Float speed={speed} floatIntensity={2 * k} rotationIntensity={1.5}>
        <group position={position}>
          <group
            ref={spin}
            onClick={pop}
            onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = "pointer"; }}
            onPointerOut={() => { setHover(false); document.body.style.cursor = "auto"; }}
          >
            <Center onCentered={({ width: w }) => { textW.current = w; }}>
              <Text3D
                font={FONT}
                size={s}
                height={s * 0.35}
                curveSegments={12}
                bevelEnabled
                bevelSize={s * 0.02}
                bevelThickness={s * 0.04}
                bevelSegments={4}
              >
                {text}
                <meshPhysicalMaterial {...GLASS} />
              </Text3D>
            </Center>
              {/* invisible, fattened copy used only for hit-testing */}
              {!popped && (
                <Center>
                  <Text3D
                    font={FONT}
                    size={s}
                    height={s * 0.35}
                    curveSegments={6}
                    bevelEnabled
                    bevelSize={s * 0.06}      // <- how much fatter the hitbox is
                    bevelThickness={s * 0.04}
                    bevelSegments={1}
                    visible={false}
                  >
                    {text}
                    <meshBasicMaterial />
                  </Text3D>
                </Center>
              )}
          </group>

          {/* the hint bubble rides along with the floating word */}
          {!popped && (
            <Html position={[0, s * 0.75, 0]} zIndexRange={[3, 0]} style={{ pointerEvents: "none" }}>
              <div className={"tip" + (hint ? " show" : "")}>{HINT_TEXT}</div>
            </Html>
          )}
        </group>
      </Float>
      {orbs.map((o, i) => <PopOrb key={i} {...o} />)}
    </>
  );
}

function FloaterText({ sets = WORD_SETS }) {
  const { width, height } = useThree((s) => s.viewport);
  const [setIndex] = useState(() => Math.floor(Math.random() * sets.length));
  const words = sets[setIndex];

  const raw = Math.hypot(width, height) / Math.hypot(19.2, 10.8);
  const k = Math.min(FLOATER_MAX, Math.max(FLOATER_MIN, raw)) * FLOATER_MULT;

  return (
    <group>
      {words.map((w, i) => (
        <FloatWord
          key={`${setIndex}-${i}`}
          text={w.text}
          k={k}
          speed={1 + i * 0.3}
          s={Math.min(w.size * k, (width * 0.9) / (w.text.length * 0.8))}
          position={[(w.anchor[0] * width) / 2, (w.anchor[1] * height) / 2, 0]}
        />
      ))}
    </group>
  );
}

const Chat = import.meta.env.DEV
  ? lazy(() => import("./Chat.jsx"))
  : null;
const PAGES = ["Home", "About", "Projects", "Contact"];

// Pages sit on a ring around a pivot that lives off-screen to the left, like chambers in a revolver.
const ARC_RF = 1.5;            // pivot distance from screen centre, in screen widths (wide screens)
const MAX_ARC = (80 * Math.PI) / 180; // never turn more than this per page, or the ring wraps onto itself
function arcParams(vw, vh) {
  // tall/narrow windows (phones, docked devtools) need a bigger ring to keep each step small
  const alphaMax = MAX_ARC / 4.16;
  const R = Math.max(ARC_RF * vw, vw / 2 + vh / 2 / Math.tan(alphaMax));
  const alpha = Math.atan2(vh / 2, R - vw / 2); // half-angle the screen needs on its left edge
  const WB = alpha;                              // width of the soft blend between scenes
  return {
    vw, vh, R, WB, rf: R / vw,
    r0: R - vw / 2 - 0.02,
    r1: Math.hypot(R + vw / 2, vh / 2) + 0.05,
    D: 2 * (alpha + WB) * 1.04,                  // angle between neighbouring pages
  };
}

const EASE = "cubic-bezier(.22,1,.36,1)"; // smooth, soft landing


// Each page is a few rows of glass tiles. Hover a tile and it grows to show `more`.
// grow = how wide the tile is compared to its row neighbours. href turns a tile into a link.
// more can be: a string, a list of bullet strings, or a list of { head, items } groups.
// orbHref makes only the numbered orb a link (with a "Click me" bubble while the tile is hovered).
const PAGE_CONTENT = {
  Home: { title: "Taran Pala", body: "Hover the menu to explore." },
  About: {
    title: "About",
    rows: [
      [
        { icon: "01", title: "Hello", blurb: "\"Tell me about yourself\"",
          more: [
            "Computer Engineering student at Queen's",
            "I make games, AI tools and web apps",
          ], grow: 1.3 },
        { icon: "02", title: "Education", blurb: "Queen's University",
          more: [
            "BASc, Computer Engineering and Innovation",
            "2024 to 2029 (expected)",
          ] },
        { icon: "03", title: "Certified", blurb: "Claude certifications",
          orbHref: "certs.html",
          orbLabel: "Open my certification archive",
          more: [
            "Architect: Foundations and Professional",
            "Developer: Foundations",
            "Developer Professional: in progress",
          ] },
      ],
      [
        { icon: "04", title: "Experience", blurb: "Two roles so far", tall: true,
          more: [
            { head: "TCS · Software Developer Intern",
              items: [
                "Acting Scrum Master for a 10+ person team",
                "Automated 20+ reports with PL/SQL",
                "Migration for application from Classic ASP to ASP.NET",
              ] },
            { head: "Essence Tech Labs · AI/ML Intern",
              items: [
                "Built an agentic platform on Anthropic's MCP",
                "Built neural networks in PyTorch",
              ] },
          ], grow: 1.5 },
        { icon: "05", title: "Leadership", blurb: "Teams and clubs",
          more: [
            "Raised $20,000+ for Aerospace Design Team",
            "Business team, Knights Robotics",
            "Founded my school's archery team",
          ] },
        { icon: "06", title: "Skills", blurb: "What I work with",
          more: [
            "Languages: C++, C#, Python, SQL",
            "Web: ASP.NET, .NET, Node.js, HTML/CSS",
            "Other: PyTorch, Git, Unity, Arduino",
          ] },
      ],
    ],
  },
  Projects: {
    title: "Projects",
    rows: [
      [
        { icon: "01", title: "Game Launcher", blurb: "Home for my Frutiger games",
          orbHref: "https://github.com/Taran-Pala/frutiger-launcher-releases",
          orbLabel: "Open the Frutiger launcher releases on GitHub",
          more: [
            "Sign in, then download games",
            "Updates games and itself automatically",
            "Runs on Render with a Neon Postgres database",
          ], grow: 1.3 },
        { icon: "02", title: "Agentic Platform", blurb: "AI that can use tools",
          more: [
            "Built on Anthropic's MCP",
            "Also built neural nets in PyTorch",
          ] },
        { icon: "03", title: "Image Classifiers", blurb: "Neural Networks that recognize pictures",
          more: [
            "KMNIST: reads handwritten Japanese characters",
            "FashionMNIST: tells clothing types apart",
          ] },
      ],
      [
        { icon: "04", title: "Game-Playing Agent", blurb: "An AI that plays my game",
          more: [
            "Looks at the screen frame by frame",
            "Presses keys using Arduino servos",
            "Runs fully on my own computer",
          ], grow: 1.3 },
        { icon: "05", title: "AI Self-Clone", blurb: "An AI version of me",
          more: [
            "Talks in my voice",
            "Has my personality",
            "Animated avatar, runs locally",
          ] },
        { icon: "06", title: "This Website", blurb: "Interactive 3D portfolio",
          more: [
            "React Three Fiber",
            "Frutiger Aero look",
            "\"Happy accidents\" - Bob Ross"
          ] },
      ],
    ],
  },
  Contact: {
    title: "Contact",
    rows: [
      [
        { icon: "@", title: "Email", blurb: "taran110506@gmail.com", more: "Click to write me an email.", href: "mailto:taran110506@gmail.com", grow: 1.3 },
        { icon: "in", title: "LinkedIn", blurb: "Taran Pala", more: "Let's connect on LinkedIn.", href: "https://www.linkedin.com/in/taran-pala-ab4b5432a/" },
      ],
      [
        { icon: "GH", title: "GitHub", blurb: "github.com/Taran-Pala", more: "Code and the repositories behind my projects.", href: "https://github.com/Taran-Pala", grow: 1.3 },
        { icon: "VG", title: "In video games", blurb: [
            "Fortnite - THUNDER44567777",
            "Deadlock - Tolhaiken",
            "Supercell - Click me"
          ], more: "High in ranked btw", href: "https://link.brawlstars.com/?supercell_id&p=98-f5ceca75-2c1d-4fae-9dfa-7d5269b7ea14" },
      ],
    ],
  },
};

function Tile({ t }) {
  const link = t.href ? { href: t.href, ...(t.href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {}) } : {};
  const Tag = t.href ? "a" : "div";
  const moreClass = "more" + (t.tall ? " tall" : "");
  const grouped = Array.isArray(t.more) && typeof t.more[0] === "object";

  let more;
  if (grouped) {
    more = (
      <div className={moreClass}>
        {t.more.map((g) => (
          <div className="grp" key={g.head}>
            <h4>{g.head}</h4>
            <ul>{g.items.map((m) => <li key={m}>{m}</li>)}</ul>
          </div>
        ))}
      </div>
    );
  } else if (Array.isArray(t.more)) {
    more = <ul className={moreClass}>{t.more.map((m) => <li key={m}>{m}</li>)}</ul>;
  } else {
    more = <p className={moreClass}>{t.more}</p>;
  }

  return (
    <Tag className="tile" style={{ "--g": t.grow ?? 1 }} {...link}>
      {t.orbHref ? (
        <>
          {/* the bubble must come right after the orb so CSS can hide it while the orb is hovered */}
          <a
            className="tile-orb orb-link"
            href={t.orbHref}
            target="_blank"
            rel="noreferrer"
            aria-label={t.orbLabel ?? "Open link"}
          >
            {t.icon}
          </a>
          <span className="orb-hint" aria-hidden="true">Click me</span>
        </>
      ) : (
        <span className="tile-orb">{t.icon}</span>
      )}
      <h3>{t.title}</h3>
      {Array.isArray(t.blurb)
  ? t.blurb.map((b) => <p key={b}>{b}</p>)
  : <p>{t.blurb}</p>}
      {more}
    </Tag>
  );
}

function PageBody({ page }) {
  const c = PAGE_CONTENT[page];
  if (page === "Home") {
    return (
      <div className="hero">
        <h1>{c.title}</h1>
        <p>{c.body}</p>
      </div>
    );
  }
  return (
    <section className="deck">
      <h2 className="deck-title">{c.title}</h2>
      <div className="deck-grid">
        {c.rows.map((row, i) => (
          <div className="deck-row" key={i}>
            {row.map((t) => <Tile key={t.title} t={t} />)}
          </div>
        ))}
      </div>
    </section>
  );
}

function useArc() {
  const calc = () => {
    const p = arcParams(window.innerWidth / window.innerHeight, 1);
    return { deg: (p.D * 180) / Math.PI, rf: p.rf };
  };
  const [arc, setArc] = useState(calc);
  useEffect(() => {
    const f = () => setArc(calc());
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  return arc;
}

// Old page rolls out while the new one rolls in. Direction follows menu order.
function Pages({ page }) {
  const arc = useArc();
  const [layers, setLayers] = useState(() => [{ id: 0, page, out: false, dir: 0 }]);
  const last = useRef(page);
  const nextId = useRef(1);

  useEffect(() => {
    if (last.current === page) return;
    const dir = PAGES.indexOf(page) > PAGES.indexOf(last.current) ? 1 : -1;
    last.current = page;
    const id = nextId.current++;
    setLayers((l) => [
      ...l.map((x) => (x.out ? x : { ...x, out: true, dir })),
      { id, page, out: false, dir },
    ]);
  }, [page]);

  return (
    <>
      {layers.map((l) => (
        <div
          key={l.id}
          className={"page-layer " + (l.out ? "out" : "in")}
          style={{ "--dir": l.dir, "--arc": arc.deg + "deg", "--rf": arc.rf }}
          onAnimationEnd={(e) => {
            if (l.out && e.target === e.currentTarget)
              setLayers((all) => all.filter((x) => x.id !== l.id));
          }}
        >
          <PageBody page={l.page} />
        </div>
      ))}
    </>
  );
}

// glossy diagonal wipe that crosses the screen on every page change
function Sweep({ page }) {
  const [n, setN] = useState(0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setN((x) => x + 1);
  }, [page]);
  return n ? <div key={n} className="sweep" /> : null;
}

function Menu({ active, onGo }) {
  const t = useRef();
  return (
    <nav className="menu" onMouseLeave={() => clearTimeout(t.current)}>
      {PAGES.map((p) => (
        <button
          key={p}
          className={"menu-item" + (active === p ? " on" : "")}
          style={{ "--i": PAGES.indexOf(p) }}
          // tiny intent delay so sweeping the mouse past a button doesn't trigger it
          onMouseEnter={() => { clearTimeout(t.current); t.current = setTimeout(() => onGo(p), 90); }}
          onFocus={() => onGo(p)}
          onClick={() => onGo(p)}
        >
          {p}
        </button>
      ))}
    </nav>
  );
}

function pageFromHash() {
  const k = location.hash.replace(/^#\/?/, "").toLowerCase();
  return PAGES.find((p) => p.toLowerCase() === k) ?? "Home";
}

// ---------- WORLD: one tall strip of scenes, the view glides between them ----------
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// paints an aero-style backdrop (sky / water / bokeh) so each page has its own scene
function paintAero(kind) {
  const W = 1280, H = 720;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  const r = rng(kind.length * 97 + kind.charCodeAt(0));
  const lin = (stops, x0, y0, x1, y1) => {
    const q = g.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([o, col]) => q.addColorStop(o, col));
    return q;
  };
  const glow = (x, y, rad, rgb, a) => {
    const q = g.createRadialGradient(x, y, 0, x, y, rad);
    q.addColorStop(0, `rgba(${rgb},${a})`);
    q.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = q;
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  };
  if (kind === "about") {
    g.fillStyle = lin([[0, "#1e90ff"], [0.55, "#8fd8ff"], [1, "#eafcff"]], 0, 0, 0, H);
    g.fillRect(0, 0, W, H);
    glow(W * 0.8, H * 0.15, 320, "255,255,255", 0.8);
    for (let i = 0; i < 14; i++) {
      const cx = r() * W, cy = 60 + r() * 330;
      for (let k = 0; k < 5; k++) glow(cx + (k - 2) * 70, cy + r() * 30, 90 + r() * 110, "255,255,255", 0.5);
    }
    g.fillStyle = lin([[0, "#7dea55"], [1, "#1c9a3c"]], 0, H * 0.6, 0, H);
    g.beginPath(); g.moveTo(0, H * 0.78);
    g.bezierCurveTo(W * 0.3, H * 0.6, W * 0.65, H * 0.92, W, H * 0.7);
    g.lineTo(W, H); g.lineTo(0, H); g.fill();
    g.fillStyle = lin([[0, "#a6ff6a"], [1, "#27b24a"]], 0, H * 0.8, 0, H);
    g.beginPath(); g.moveTo(0, H * 0.92);
    g.bezierCurveTo(W * 0.4, H * 0.8, W * 0.7, H * 1.0, W, H * 0.86);
    g.lineTo(W, H); g.lineTo(0, H); g.fill();
  } else if (kind === "projects") {
    g.fillStyle = lin([[0, "#25e8ff"], [0.4, "#0a7ee0"], [1, "#03204f"]], 0, 0, 0, H);
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 8; i++) {
      const x = r() * W, w = 50 + r() * 110;
      g.fillStyle = lin([[0, "rgba(255,255,255,.32)"], [1, "rgba(255,255,255,0)"]], 0, 0, 0, H);
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w - 320, H); g.lineTo(x - 320 - w * 0.4, H); g.fill();
    }
  } else {
    g.fillStyle = lin([[0, "#9dffd8"], [0.5, "#22c7e6"], [1, "#2b6ff0"]], 0, 0, W, H);
    g.fillRect(0, 0, W, H);
    glow(W * 0.2, H * 0.2, 460, "255,255,255", 0.5);
    // soft diagonal light bands instead of circles
    for (let i = 0; i < 5; i++) {
      const x = r() * W * 1.2 - W * 0.1, w = 80 + r() * 160;
      g.fillStyle = lin([[0, "rgba(255,255,255,0)"], [0.5, "rgba(255,255,255,.22)"], [1, "rgba(255,255,255,0)"]], x, 0, x + w, 0);
      g.beginPath(); g.moveTo(x + 260, 0); g.lineTo(x + 260 + w, 0); g.lineTo(x + w - 260, H); g.lineTo(x - 260, H); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);

// A ring segment (arc-shaped page). The image is mapped as if flat on the screen-sized page,
// and mirrored past its edges, so the blend zone continues the picture instead of smearing.
function buildSector({ vw, vh, R, r0, r1 }, ia, a0, a1, segs, fade) {
  const pos = [], uv = [], col = [], idx = [];
  const pa = vw / vh;
  for (let k = 0; k <= segs; k++) {
    const t = k / segs, a = a0 + (a1 - a0) * t;
    const alpha = fade ? 1 - smoother(t) : 1;
    for (const r of [r0, r1]) {
      const x = r * Math.cos(a), y = r * Math.sin(a);
      let u = (x - R + vw / 2) / vw, v = (y + vh / 2) / vh;
      if (pa > ia) v = 0.5 + ((v - 0.5) * ia) / pa; else u = 0.5 + ((u - 0.5) * pa) / ia;
      pos.push(x, y, 0); uv.push(u, v); col.push(1, 1, 1, alpha);
    }
    if (k < segs) { const i = k * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  return g;
}

// One page: an opaque arc plus a soft see-through lip that melts into the page before it.
function Sector({ texture, p, index }) {
  const { D, WB } = p;
  const tex = useMemo(() => {
    const t = texture.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapT = THREE.MirroredRepeatWrapping;
    t.needsUpdate = true;
    return t;
  }, [texture]);
  const ia = texture.image.width / texture.image.height;
  const base = useMemo(() => buildSector(p, ia, -D / 2, D / 2, 48, false), [p, ia, D]);
  const lip = useMemo(
    () => (index > 0 ? buildSector(p, ia, D / 2, D / 2 + WB, 72, true) : null),
    [p, ia, D, WB, index]
  );
  return (
    <>
      <mesh geometry={base} position={[0, 0, -5]}>
        <meshBasicMaterial map={tex} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      {lip && (
        <mesh geometry={lip} position={[0, 0, -4.99]} renderOrder={index}>
          <meshBasicMaterial map={tex} toneMapped={false} vertexColors transparent depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      )}
    </>
  );
}

// new random layout for every visitor (and every page load)
// floater size tuning: copy the numbers you like from the dev panel back in here
const FLOATER_MULT = 2;    // overall size multiplier
const FLOATER_MIN = 0.55;  // smallest the screen-size scaling may go
const FLOATER_MAX = 2.2;   // largest the screen-size scaling may go
const VISITOR_SEED = Math.floor(Math.random() * 2147483647);

// glass orbs shared by every page, like the MSN mesh, spread over the whole screen
function Floaters({ seed, count = 9 }) {
  const { width, height } = useThree((s) => s.viewport);
  // size relative to a 1920x1080 screen: bigger screens get bigger orbs, small ones smaller
  const worldRef = useRef(""), pxRef = useRef(""), kRef = useRef("");
  const { multiplier, minScale, maxScale } = useControls("Floaters", {
    world: monitor(worldRef, { interval: 200 }),   // viewport the scene sees, in world units
    window: monitor(pxRef, { interval: 200 }),     // browser window in pixels
    scale: monitor(kRef, { interval: 200 }),       // raw ratio -> final size factor
    multiplier: { value: FLOATER_MULT, min: 0.1, max: 4, step: 0.01 },
    minScale: { value: FLOATER_MIN, min: 0.1, max: 2, step: 0.01 },
    maxScale: { value: FLOATER_MAX, min: 1, max: 6, step: 0.01 },
  });
  const raw = Math.hypot(width, height) / Math.hypot(19.2, 10.8);
  const k = Math.min(maxScale, Math.max(minScale, raw)) * multiplier;
  worldRef.current = `${width.toFixed(2)} x ${height.toFixed(2)}`;
  pxRef.current = `${window.innerWidth} x ${window.innerHeight}`;
  kRef.current = `${raw.toFixed(2)} -> ${k.toFixed(2)}`;
  const items = useMemo(() => {
    const r = rng(seed);
    const cols = Math.max(1, Math.round(Math.sqrt((count * width) / height)));
    const rows = Math.ceil(count / cols);
    const cells = Array.from({ length: cols * rows }, (_, i) => i);
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    return cells.slice(0, count).map((c) => {
      const cx = ((c % cols) + 0.5 + (r() - 0.5) * 0.8) / cols;
      const cy = (Math.floor(c / cols) + 0.5 + (r() - 0.5) * 0.8) / rows;
      return {
        x: (cx - 0.5) * width * 0.96, y: (cy - 0.5) * height * 0.92, z: -1.5 + r() * 2.5,
        s: (0.12 + r() * 0.4) * k, sp: 0.6 + r() * 1.4, fi: (3 + r() * 6) * k,
      };
    });
  }, [seed, count, width, height, k]);
  return (
    <group>
      {items.map((b, i) => (
        <Float key={i} speed={b.sp} floatIntensity={b.fi} rotationIntensity={0.4}>
          <mesh position={[b.x, b.y, b.z]}>
            <sphereGeometry args={[b.s, 48, 48]} />
            <meshPhysicalMaterial color="#d6fbff" transmission={5} thickness={0.5} roughness={0} ior={1.3} />
          </mesh>
        </Float>
      ))}
    </group>
  );
}

function World({ page }) {
  const pivot = useRef();
  const viewport = useThree((s) => s.viewport);
  const p = useMemo(() => arcParams(viewport.width, viewport.height), [viewport.width, viewport.height]);
  const idx = PAGES.indexOf(page);
  const anim = useRef({ cur: idx, from: idx, to: idx, t: 1 });
  const homeTex = useTexture("assets/frutiger.png");
  const aboutTex = useMemo(() => paintAero("about"), []);
  const projTex = useMemo(() => paintAero("projects"), []);
  const contactTex = useMemo(() => paintAero("contact"), []);
  const texs = [homeTex, aboutTex, projTex, contactTex];

  useEffect(() => {
    const a = anim.current;
    if (a.to === idx) return;
    a.from = a.cur; a.to = idx; a.t = 0;
  }, [idx]);

  useFrame((_, dt) => {
    const a = anim.current, g = pivot.current;
    if (!g) return;
    if (a.t < 1) {
      a.t = Math.min(1, a.t + dt / 0.95);   // same length as the page-layer roll
      const e = 1 - Math.pow(1 - a.t, 5);    // ease-out, matches the CSS curve
      a.cur = a.from + (a.to - a.from) * e;
    }
    g.rotation.z = a.cur * p.D;               // turn the whole ring about the pivot
  });

  return (
    <group ref={pivot} position={[-p.R, 0, 0]}>
      {texs.map((t, i) => (
        <group key={i} rotation={[0, 0, -i * p.D]}>
          <Sector texture={t} p={p} index={i} />
        </group>
      ))}
    </group>
  );
}


function Accessory({
  id,
  anchor = [0, 0],
  scale = 1,
  spin = true,
  idleDelay = 3,
  spinSpeed = 2.5,
  sideMargin = 0.5,
  floorMargin = 0.9,     // null = no lower limit
  ceilingMargin = 0.5,   // distance from the top of the screen (upper limit)
  depthFade = false,     // darken as it nears the upper limit
  maxDark = 0.75,        // 0..1, how dark it gets at the upper limit
  depthScale = 0,        // optional: shrink at the upper limit (0.3 = 30% smaller)
  fadeColor = "#0b3a66", // deep-water tint
  tip,                   // text of the little speech bubble (optional)
  resizable = false,     // ctrl + drag enlarges it
  maxZoom = 2.2,         // biggest it can get, relative to its starting size (it never goes below 1)
  children,
}) {
  const viewport = useThree((s) => s.viewport);
  const spinRef = useRef();
  const groupRef = useRef();
  const grab = useRef(null);
  const lastActive = useRef(performance.now());
  const [hovered, setHovered] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [everGrabbed, setEverGrabbed] = useState(false);
  const [intro, setIntro] = useState(false);
  const [tipY, setTipY] = useState(1.4);
  const zoom = useRef(
    (() => {
      try {
        const v = parseFloat(localStorage.getItem("acc-zoom-" + id));
        if (v >= 1 && v <= maxZoom) return v;
      } catch {}
      return 1;
    })()
  );
  const tint = useMemo(() => new THREE.Color(fadeColor), [fadeColor]);

  const [pos, setPos] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("acc-" + id));
      if (saved) return saved;
    } catch {}
    return [(anchor[0] * viewport.width) / 2, (anchor[1] * viewport.height) / 2];
  });

  useEffect(() => {
    if (!tip) return;
    const a = setTimeout(() => setIntro(true), 1200);
    const b = setTimeout(() => setIntro(false), 7500);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [tip]);

  useEffect(() => {
    if (!tip || !groupRef.current || !spinRef.current) return;
    const g = groupRef.current;
    g.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(spinRef.current);
    if (!box.isEmpty()) setTipY((box.max.y - g.position.y) / g.scale.x);
  }, [tip]);

  const showTip = !!tip && !dragging && (hovered || (intro && !everGrabbed));

  const bottomY = -viewport.height / 2;
  const ceilY = viewport.height / 2 - ceilingMargin;

  const clamp = (x, y) => {
    const halfW = viewport.width / 2 - sideMargin;
    const floor = floorMargin === null ? -Infinity : bottomY + floorMargin;
    return [
      Math.min(Math.max(x, -halfW), halfW),
      Math.min(Math.max(y, floor), ceilY),
    ];
  };

  const toWorld = (e) => [
    (e.pointer.x * viewport.width) / 2,
    (e.pointer.y * viewport.height) / 2,
  ];

  const [x, y] = clamp(pos[0], pos[1]);
  const poke = () => (lastActive.current = performance.now());

  // 0 at the bottom of the screen, 1 at the upper limit
  const depth = THREE.MathUtils.clamp((y - bottomY) / (ceilY - bottomY), 0, 1);

  useFrame((_, dt) => {
    const g = spinRef.current;
    if (!g) return;

    // ease toward the target scale instead of snapping on hover
    const target = scale * zoom.current * (1 - depth * depthScale) * (hovered ? 1.08 : 1);
    const cur = groupRef.current.scale.x;
    groupRef.current.scale.setScalar(THREE.MathUtils.damp(cur, target, 6, dt));

    if (depthFade) {
      g.traverse((o) => {
        if (!o.isMesh) return;
        const m = o.material;
        if (!m.userData.base) m.userData.base = m.color.clone();
        m.color.copy(m.userData.base).lerp(tint, depth * maxDark);
      });
    }

    if (!spin) return;
    const idle =
      !grab.current && !hovered &&
      (performance.now() - lastActive.current) / 1000 > idleDelay;

    if (idle) {
      g.rotation.y += dt * spinSpeed;
    } else {
      const turn = Math.PI * 2;
      const target = Math.round(g.rotation.y / turn) * turn;
      g.rotation.y = THREE.MathUtils.damp(g.rotation.y, target, 8, dt);
    }
  });

  return (
    <group
      ref={groupRef}
      position={[x, y, -y * 0.01]}
      scale={scale * zoom.current}
      onPointerOver={() => { setHovered(true); poke(); document.body.style.cursor = "grab"; }}
      onPointerOut={() => { setHovered(false); document.body.style.cursor = "auto"; }}
      onPointerDown={(e) => {
        e.stopPropagation();
        e.target.setPointerCapture(e.pointerId);
        if (resizable && e.nativeEvent.ctrlKey) {
          // ctrl + drag: drag up to grow, down to shrink (never below the starting size)
          grab.current = { zoom: true, y: e.nativeEvent.clientY, z: zoom.current };
          document.body.style.cursor = "ns-resize";
        } else {
          const [px, py] = toWorld(e);
          grab.current = { dx: x - px, dy: y - py };
          document.body.style.cursor = "grabbing";
        }
        setDragging(true);
        setEverGrabbed(true);
        poke();
      }}
      onPointerMove={(e) => {
        const gr = grab.current;
        if (!gr) return;
        if (gr.zoom) {
          const k = gr.z * Math.exp((gr.y - e.nativeEvent.clientY) * 0.004);
          zoom.current = Math.min(maxZoom, Math.max(1, k));
        } else {
          const [px, py] = toWorld(e);
          setPos(clamp(px + gr.dx, py + gr.dy));
        }
        poke();
      }}
      onPointerUp={(e) => {
        const gr = grab.current;
        if (!gr) return;
        grab.current = null;
        e.target.releasePointerCapture(e.pointerId);
        document.body.style.cursor = "grab";
        setDragging(false);
        poke();
        if (gr.zoom) localStorage.setItem("acc-zoom-" + id, String(zoom.current));
        else localStorage.setItem("acc-" + id, JSON.stringify([x, y]));
      }}
    >
      {tip && (
        <Html position={[0, tipY + 0.2, 0]} zIndexRange={[3, 0]} style={{ pointerEvents: "none" }}>
          <div className={"tip" + (showTip ? " show" : "")}>{tip}</div>
        </Html>
      )}
      <group ref={spinRef}>{children}</group>
    </group>
  );
}

function Model2D({ color, metalness, roughness, transmission, thickness, ior, transparent, opacity }) {
  const { scene } = useGLTF("assets/msn16k.glb");
  const clonedScene = useMemo(() => scene.clone(), [scene]);
  const material = useMemo(() => new THREE.MeshPhysicalMaterial(), []);

  useEffect(() => {
    clonedScene.traverse((child) => {
      if (child.isMesh) child.material = material;
    });
    return () => material.dispose();
  }, [clonedScene, material]);

  useEffect(() => {
    material.color.set(color);
    Object.assign(material, { metalness, roughness, transmission, thickness, ior, transparent, opacity });
    material.needsUpdate = true;
  }, [material, color, metalness, roughness, transmission, thickness, ior, transparent, opacity]);

  return <primitive object={clonedScene} />;
}
function Shaders(){

  const boxRef =useRef();

  const [controls, set] = useControls(()=>({
        Controls: folder ({
          position:{ 
        x:0,
        y:0,
        z:0
        },
        color: {
          value: '#00bfff'
        },
        speed: {
          value: 0,
          min: 0.00,
          max: 0.02,
          step:0.001
        },
        metalness: {
          value: 0
        },
          roughness: {
          value: 0
        },
          transmission: {
          value: 5
        },
          thickness: {
          value: 0.5,
          min: 0.00,
          max: 1,
          step:0.001
        },
          ior: {
          value: 3,
          min: 1,
          max: 10,
          step:0.001
        },
          Transparency: folder({
              transparent: {
              value: false
            },
              opacity:  {
              value: 1,
              min: 0.00,
              max: 1,
              step:0.001
            }
          },
        {collapsed: true})
      }, {collapsed: true})
  }));
  

  useFrame(()=>{
    if (boxRef.current){
    boxRef.current.rotation.x += controls.speed;
    boxRef.current.rotation.y += controls.speed;
    boxRef.current.rotation.z += controls.speed;
    }
  });
    return (
      <Accessory id="msn" anchor={[-0.9, -0.85]} scale={0.5} sideMargin={0.3} floorMargin={0.3} tip="Drag to move me!" resizable maxZoom={2.2}>
        <group
          ref={boxRef}
          position={[controls.position.x, controls.position.y, controls.position.z]}
        >
          <Model2D
            color={controls.color}
            metalness={controls.metalness}
            roughness={controls.roughness}
            transmission={controls.transmission}
            thickness={controls.thickness}
            ior={controls.ior}
            transparent={controls.transparent}
            opacity={controls.opacity}
          />
        </group>
      </Accessory>
    );
}



function Y2KUnderlay() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const i = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(i);
  }, []);
  const stamp = now.toTimeString().slice(0, 8);

  return (
    <div className="y2k" aria-hidden="true">
      <div className="grid" />
      <span className="corner tl" /><span className="corner tr" />
      <span className="corner bl" /><span className="corner br" />

      {/* title, top left */}
      <div className="blk" style={{ top: 34, left: 40 }}>
        <div className="title">Portfolio</div>
        <div className="sub">Interactive environment &nbsp;/&nbsp; v2.008</div>
      </div>

      {/* status, top right */}
      <div className="blk" style={{ top: 38, right: 44, textAlign: "right" }}>
        <span className="tag"><i />Sys.online</span>
        <div style={{ marginTop: 8 }}>{stamp} &nbsp;/&nbsp; Session 01</div>
        <div className="bar" style={{ marginLeft: "auto" }}><b /></div>
        <div style={{ opacity: 0.7 }}>Render buffer 67%</div>
      </div>

      {/* readout, bottom centre */}
      <div className="blk" style={{ bottom: 36, left: "50%", transform: "translateX(-50%)", textAlign: "center" }}>
        <div className="hd" style={{ justifyContent: "center" }}>
          <span>Readout</span><i />
        </div>
        <p style={{ margin: "0 auto" }}>
          Depth field: this is your reality</p>
           <h3>made in r3f</h3>
          
          <h4>What is the next step of the operation?</h4>
        
      </div>

      <div className="blk vert" style={{ top: "36%", left: 22 }}>
        If you read this / you lose the game
      </div>

      {/* info blocks, bottom right */}
      <div className="blk" style={{ bottom: 40, right: 44, display: "flex", gap: 22, alignItems: "flex-end" }}>
        <div>
          <div className="hd"><i /><span>Interface</span></div>
          <p>01 Drag any object to move it.<br />02 Folk valley incident.<br />03 Inspired from Fishdom 2008</p>
          <div className="hd"><i /><span>Controls</span></div>
          <p>Control your body to go super saiyan<br />maybe even get a quirk</p>
        </div>
        <div>
          <span className="tag"><i />Rev.A</span>
          <div className="barcode" />
          <div style={{ opacity: 0.6, fontSize: 8, marginTop: 4 }}>0 08 2008 / 5516</div>
        </div>
      </div>

      {/* small registration marks */}
      <span className="cross" style={{ top: "22%", left: "28%" }}>+</span>
      <span className="cross" style={{ top: "58%", right: "30%" }}>+</span>
      <span className="cross" style={{ bottom: "26%", left: "46%" }}>+</span>
    </div>
  );
}

useGLTF.preload("assets/msn16k.glb")

export default function App() {
  const [shown, setShown] = useState(pageFromHash);

  // hovering navigates; the URL follows without adding history entries
  const go = (p) => {
    setShown(p);
    history.replaceState(null, "", p === "Home" ? location.pathname + location.search : "#/" + p.toLowerCase());
  };
  useEffect(() => {
    const onHash = () => setShown(pageFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

const stageRef = useRef();
const lastShown = useRef(null);
const spinAnim = useRef(null);

useEffect(() => {
  if (lastShown.current === shown) return;
  lastShown.current = shown;
  spinAnim.current?.cancel();
  spinAnim.current = stageRef.current.animate(
    [
      { transform: "scale(1)" },
      { transform: "scale(1.015)", offset: 0.45 },
      { transform: "scale(1)" },
    ],
    { duration: 1100, easing: "cubic-bezier(.45,0,.2,1)" }
  );
}, [shown]);
  return (<div id="canvas-container" style={{ overflow: "hidden" }}>
    
    <Leva hidden={!import.meta.env.DEV} />
    <div ref={stageRef} style={{ position: "absolute", inset: 0 }}>
    <Canvas
        dpr={[1, 1.5]}
        onContextMenu={(e) => e.preventDefault()} /* ctrl+click must not open a menu */
        gl={{ powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          const ctx = gl.getContext();
          const info = ctx.getExtension("WEBGL_debug_renderer_info");
          console.log(ctx.getParameter(info.UNMASKED_RENDERER_WEBGL));
        }}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
          pointerEvents:"auto"
        }}>
          
        <OrthographicCamera
        makeDefault
        position={[0, 0, 10]}
        zoom={100}
        />
        <World page={shown} />
        <Shaders />
        <Floaters seed={VISITOR_SEED} />
        <FloaterText />
      <ambientLight intensity={0.5}/>
      <directionalLight intensity={1} position={[2,5,1]}></directionalLight>
      {import.meta.env.DEV && <Perf position="top-left" />}
    </Canvas>
    <Loader
      containerStyles={{ justifyContent: "flex-start", paddingLeft: "90px" }}
    />
    <Y2KUnderlay />
    </div>
    <Pages page={shown} />
    <Sweep page={shown} />
    <Menu active={shown} onGo={go} />
    
    {Chat && (
    <Suspense fallback={null}>
      <Chat />
    </Suspense>
    )}
    </div>
  );
}