import { useEffect, useRef, useState, useCallback } from "react";
import { Engine } from "../game/Engine";
import { HUD } from "../game/HUD";
import { AudioManager } from "../game/AudioManager";
import type { PrimaryWeaponType } from "../game/Player";

// ── Types ────────────────────────────────────────────────────────────────────
type Screen = "menu" | "playing";

interface DamageNumber {
  id: number; amount: number; headshot: boolean; ox: number; oy: number; ts: number;
}
interface KillStreakNotif {
  id: number; label: string; color: string; ts: number;
}

// ── SVG Weapon Icons ─────────────────────────────────────────────────────────
function ARIcon({ size = 28, color = "white" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size * 0.5} viewBox="0 0 56 28" fill="none">
      <rect x="2" y="10" width="38" height="8" rx="2" fill={color} opacity="0.9"/>
      <rect x="38" y="12" width="14" height="4" rx="1.5" fill={color} opacity="0.8"/>
      <rect x="14" y="6"  width="16" height="4" rx="1" fill={color} opacity="0.7"/>
      <rect x="10" y="18" width="8"  height="6" rx="1" fill={color} opacity="0.7"/>
      <rect x="6"  y="14" width="4"  height="4" rx="0.5" fill={color} opacity="0.5"/>
    </svg>
  );
}
function SniperIcon({ size = 28, color = "white" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size * 0.5} viewBox="0 0 56 28" fill="none">
      <rect x="2" y="12" width="48" height="5" rx="1.5" fill={color} opacity="0.85"/>
      <rect x="16" y="7" width="20" height="7" rx="1" fill={color} opacity="0.7"/>
      <rect x="16" y="8" width="4"  height="5" rx="1" fill={color} opacity="0.5"/>
      <rect x="9"  y="17" width="7" height="7" rx="1" fill={color} opacity="0.6"/>
      <rect x="50" y="13" width="4" height="3" rx="1" fill={color} opacity="0.7"/>
    </svg>
  );
}
function SMGIcon({ size = 28, color = "white" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size * 0.5} viewBox="0 0 56 28" fill="none">
      <rect x="2"  y="11" width="30" height="7"  rx="2" fill={color} opacity="0.9"/>
      <rect x="30" y="12" width="22" height="4" rx="1.5" fill={color} opacity="0.8"/>
      <rect x="10" y="7"  width="14" height="4" rx="1"   fill={color} opacity="0.7"/>
      <rect x="8"  y="18" width="6"  height="7" rx="1"   fill={color} opacity="0.65"/>
    </svg>
  );
}
function ShotgunIcon({ size = 28, color = "white" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size * 0.5} viewBox="0 0 56 28" fill="none">
      <rect x="2" y="11" width="44" height="6"  rx="1.5" fill={color} opacity="0.85"/>
      <rect x="2" y="9"  width="42" height="4"  rx="1"   fill={color} opacity="0.7"/>
      <rect x="8" y="17" width="10" height="7"  rx="1.5" fill={color} opacity="0.65"/>
      <rect x="46" y="12" width="8" height="4"  rx="1"   fill={color} opacity="0.8"/>
    </svg>
  );
}
function PistolIcon({ size = 28, color = "white" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size * 0.5} viewBox="0 0 56 28" fill="none">
      <rect x="8"  y="10" width="22" height="7" rx="2" fill={color} opacity="0.9"/>
      <rect x="28" y="12" width="16" height="3" rx="1" fill={color} opacity="0.8"/>
      <rect x="8"  y="17" width="12" height="8" rx="1.5" fill={color} opacity="0.65"/>
      <rect x="6"  y="10" width="4"  height="4" rx="1"  fill={color} opacity="0.5"/>
    </svg>
  );
}
function KnifeIcon({ size = 28, color = "white" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size * 0.5} viewBox="0 0 56 28" fill="none">
      <polygon points="4,22 8,20 50,14 50,16" fill={color} opacity="0.85"/>
      <polygon points="8,20 50,14 50,16 8,22"  fill={color} opacity="0.55"/>
      <rect x="4" y="17" width="8" height="6" rx="1" fill={color} opacity="0.7"/>
    </svg>
  );
}

const WEAPON_ICONS: Record<string, (p: { size?: number; color?: string }) => React.ReactElement> = {
  ar:      ARIcon,
  sniper:  SniperIcon,
  smg:     SMGIcon,
  shotgun: ShotgunIcon,
  pistol:  PistolIcon,
  knife:   KnifeIcon,
};

const WEAPON_INFO: Record<string, { label: string; dmg: string; rpm: string; mag: string; desc: string }> = {
  ar:      { label: "AK-47",   dmg: "25/55",   rpm: "600",  mag: "30", desc: "Full-auto · Balanced" },
  sniper:  { label: "SNIPER",  dmg: "85/250",  rpm: "35",   mag: "5",  desc: "Bolt-action · Scope" },
  smg:     { label: "MP7",     dmg: "12/22",   rpm: "857",  mag: "35", desc: "Full-auto · Fast" },
  shotgun: { label: "SPAS-12", dmg: "12×6",    rpm: "75",   mag: "6",  desc: "Pump · 6 pellets" },
  pistol:  { label: "M1911",   dmg: "40/80",   rpm: "250",  mag: "12", desc: "Semi-auto · Sidearm" },
  knife:   { label: "KNIFE",   dmg: "50/120",  rpm: "—",    mag: "∞",  desc: "Silent · Instant" },
};

// ── Kill streak notifs ────────────────────────────────────────────────────────
let _notifId = 0;
function getStreakNotif(kills: number): { label: string; color: string } | null {
  if (kills === 3)  return { label: "TRIPLE KILL",    color: "#ffcc00" };
  if (kills === 5)  return { label: "KILLING SPREE",  color: "#ff8800" };
  if (kills === 10) return { label: "RAMPAGE",        color: "#ff3300" };
  if (kills === 15) return { label: "UNSTOPPABLE",    color: "#cc00ff" };
  if (kills > 10 && kills % 5 === 0) return { label: "LEGENDARY", color: "#ff00cc" };
  return null;
}

// ── Minimap ──────────────────────────────────────────────────────────────────
function Minimap({ engineRef, visible }: { engineRef: React.RefObject<Engine | null>; visible: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef    = useRef(0);
  const SIZE      = 160;
  const RANGE     = 75;

  useEffect(() => {
    if (!visible) return;
    const draw = () => {
      rafRef.current = requestAnimationFrame(draw);
      const engine = engineRef.current;
      const canvas = canvasRef.current;
      if (!engine || !canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const data = engine.getMinimapData();
      const cx = SIZE / 2, cy = SIZE / 2;
      const scale = SIZE / (RANGE * 2);

      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.fillStyle = "rgba(6,10,6,0.88)";
      ctx.beginPath(); ctx.arc(cx, cy, SIZE / 2, 0, Math.PI * 2); ctx.fill();

      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, SIZE / 2 - 1, 0, Math.PI * 2); ctx.clip();

      const toMap = (wx: number, wz: number) => {
        const dx = wx - data.px, dz = wz - data.pz;
        const cos = Math.cos(data.pyaw), sin = Math.sin(data.pyaw);
        return { x: cx + (dx * cos - dz * sin) * scale, y: cy + (dx * sin + dz * cos) * scale };
      };

      ctx.fillStyle = "rgba(90,110,70,0.6)";
      ctx.strokeStyle = "rgba(120,140,90,0.4)";
      ctx.lineWidth = 0.5;
      for (const wall of data.walls) {
        const hw = wall.w / 2, hd = wall.d / 2;
        const pts = [
          toMap(wall.x - hw, wall.z - hd), toMap(wall.x + hw, wall.z - hd),
          toMap(wall.x + hw, wall.z + hd), toMap(wall.x - hw, wall.z + hd),
        ];
        ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }

      // Grid
      ctx.strokeStyle = "rgba(0,255,85,0.05)";
      ctx.lineWidth = 0.6;
      for (let g = -4; g <= 4; g++) {
        const gx = cx + g * SIZE / 8, gy = cy + g * SIZE / 8;
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, SIZE); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(SIZE, gy); ctx.stroke();
      }

      // Enemies
      for (const e of data.enemies) {
        const mp = toMap(e.x, e.z);
        if (Math.hypot(mp.x - cx, mp.y - cy) > SIZE / 2) continue;
        ctx.fillStyle = "#ff3300"; ctx.shadowColor = "#ff3300"; ctx.shadowBlur = 5;
        ctx.beginPath(); ctx.arc(mp.x, mp.y, 3.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.restore();

      // Player arrow
      ctx.save(); ctx.translate(cx, cy);
      ctx.fillStyle = "#00ff55"; ctx.shadowColor = "#00ff55"; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(-4.5, 5.5); ctx.lineTo(0, 3); ctx.lineTo(4.5, 5.5);
      ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0; ctx.restore();

      // Ring
      ctx.strokeStyle = "rgba(0,255,85,0.35)";
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(cx, cy, SIZE / 2 - 1, 0, Math.PI * 2); ctx.stroke();

      // Compass
      const yaw = data.pyaw, RL = SIZE / 2 - 9;
      ctx.font = "bold 8px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      for (const [label, ang, north] of [["N",-Math.PI,true],["S",0,false],["E",-Math.PI/2,false],["W",Math.PI/2,false]] as [string,number,boolean][]) {
        const a = ang;
        const lx = cx - Math.sin(yaw + a) * RL;
        const ly = cy - Math.cos(yaw + a) * RL;
        ctx.fillStyle = north ? "#ff4444" : "rgba(0,255,85,0.75)";
        ctx.shadowColor = north ? "#ff0000" : "#00ff55"; ctx.shadowBlur = 3;
        ctx.fillText(label, lx, ly);
      }
      ctx.shadowBlur = 0;
    };
    draw();
    return () => cancelAnimationFrame(rafRef.current);
  }, [visible, engineRef]);

  if (!visible) return null;
  return (
    <canvas ref={canvasRef} width={SIZE} height={SIZE}
      className="absolute pointer-events-none"
      style={{ bottom: "7rem", left: "1.5rem", zIndex: 50, borderRadius: "50%" }} />
  );
}

// ── Weapon HUD (bottom-right with SVG icons) ─────────────────────────────────
function WeaponSelector({
  engineRef, visible, primaryType,
}: {
  engineRef: React.RefObject<Engine | null>;
  visible: boolean;
  primaryType: PrimaryWeaponType;
}) {
  const [activeWeapon, setActiveWeapon] = useState<string>(primaryType);
  const rafRef = useRef(0);

  useEffect(() => {
    if (!visible) return;
    const poll = () => {
      rafRef.current = requestAnimationFrame(poll);
      const w = engineRef.current?.getWeaponType();
      if (w) setActiveWeapon(w);
    };
    poll();
    return () => cancelAnimationFrame(rafRef.current);
  }, [visible, engineRef]);

  if (!visible) return null;

  const weapons = [
    { key: "1", type: primaryType },
    { key: "2", type: "pistol" as const },
    { key: "3", type: "knife" as const },
  ];

  return (
    <div
      className="absolute flex gap-2 pointer-events-none font-mono"
      style={{ bottom: "1.25rem", right: "1.5rem", zIndex: 50 }}
    >
      {weapons.map((w) => {
        const active = activeWeapon === w.type;
        const Icon   = WEAPON_ICONS[w.type];
        return (
          <div key={w.type}
            className="flex flex-col items-center justify-between px-2 pt-1.5 pb-1 rounded-xl"
            style={{
              background: active ? "rgba(0,180,60,0.20)" : "rgba(0,0,0,0.55)",
              border: `1px solid ${active ? "rgba(0,255,85,0.6)" : "rgba(255,255,255,0.10)"}`,
              boxShadow: active ? "0 0 16px rgba(0,255,85,0.22), inset 0 1px 0 rgba(255,255,255,0.06)" : "none",
              minWidth: "3.4rem",
              transition: "all 0.12s ease",
            }}>
            <span className="text-[8px] font-bold mb-0.5" style={{ color: "rgba(255,255,255,0.3)" }}>
              [{w.key}]
            </span>
            <span style={{ color: active ? "#00ff55" : "rgba(255,255,255,0.4)", filter: active ? "drop-shadow(0 0 4px #00ff55)" : "none" }}>
              {Icon && <Icon size={26} color={active ? "#00ff55" : "rgba(255,255,255,0.45)"} />}
            </span>
            <span className="text-[8px] font-bold mt-0.5 tracking-wider uppercase"
              style={{ color: active ? "#00ff55" : "rgba(255,255,255,0.3)", textShadow: active ? "0 0 6px rgba(0,255,85,0.6)" : "none" }}>
              {WEAPON_INFO[w.type]?.label.split(" ")[0].slice(0, 6)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ── Pre-match weapon selector ─────────────────────────────────────────────────
function PreMatchWeaponSelector({ selected, onSelect }: { selected: PrimaryWeaponType; onSelect: (t: PrimaryWeaponType) => void }) {
  const types: PrimaryWeaponType[] = ["ar", "sniper", "smg", "shotgun"];
  return (
    <div className="mb-4">
      <div className="text-[10px] font-mono tracking-widest uppercase mb-2" style={{ color: "rgba(0,255,85,0.5)" }}>
        Primary Weapon
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {types.map((t) => {
          const info = WEAPON_INFO[t];
          const active = selected === t;
          const Icon = WEAPON_ICONS[t];
          return (
            <button key={t} onClick={() => onSelect(t)}
              className="flex flex-col items-center p-2 rounded-xl"
              style={{
                background: active ? "rgba(0,180,60,0.20)" : "rgba(0,0,0,0.35)",
                border: `1px solid ${active ? "rgba(0,255,85,0.55)" : "rgba(255,255,255,0.08)"}`,
                boxShadow: active ? "0 0 16px rgba(0,255,85,0.16)" : "none",
                cursor: "pointer", transition: "all 0.12s",
              }}
              onMouseEnter={e => { if (!active) e.currentTarget.style.borderColor = "rgba(255,255,255,0.22)"; }}
              onMouseLeave={e => { if (!active) e.currentTarget.style.borderColor = "rgba(255,255,255,0.08)"; }}>
              <span style={{ color: active ? "#00ff55" : "rgba(255,255,255,0.45)", marginBottom: 4 }}>
                {Icon && <Icon size={30} color={active ? "#00ff55" : "rgba(255,255,255,0.45)"} />}
              </span>
              <div className="text-[9px] font-black font-mono tracking-wider" style={{ color: active ? "#00ff55" : "rgba(255,255,255,0.45)" }}>
                {info.label}
              </div>
              <div className="text-[8px] font-mono mt-0.5" style={{ color: "rgba(255,200,0,0.65)" }}>
                {info.dmg}
              </div>
              <div className="text-[7px] font-mono" style={{ color: "rgba(255,255,255,0.25)" }}>
                {info.rpm}rpm
              </div>
            </button>
          );
        })}
      </div>
      <div className="text-[8px] font-mono mt-1.5 text-center" style={{ color: "rgba(255,255,255,0.18)" }}>
        {info(selected).desc} · Pistol & Knife always available
      </div>
    </div>
  );
}
function info(t: string) { return WEAPON_INFO[t] ?? WEAPON_INFO["ar"]; }

// ── Pause menu ────────────────────────────────────────────────────────────────
function PauseMenu({ show, onResume, onSettings, onMenu }: {
  show: boolean; onResume: () => void; onSettings: () => void; onMenu: () => void;
}) {
  const [isFS, setIsFS] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const h = () => setIsFS(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);
  if (!show) return null;
  return (
    <div className="absolute inset-0 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.85)", backdropFilter: "blur(5px)", zIndex: 200 }}>
      <div className="flex flex-col items-center gap-3 p-9 rounded-2xl font-mono"
        style={{ background: "rgba(0,12,4,0.92)", border: "1px solid rgba(0,255,85,0.18)", minWidth: "18rem", boxShadow: "0 0 60px rgba(0,255,85,0.08)" }}>
        <div className="text-2xl font-black mb-1" style={{ color: "#00ff55", letterSpacing: "0.18em", textShadow: "0 0 22px rgba(0,255,85,0.7)" }}>PAUSED</div>
        {([["▶ Resume", onResume, true], ["⚙ Settings", onSettings, false], ["⬅ Main Menu", onMenu, false]] as [string,()=>void,boolean][]).map(([label, action, green]) => (
          <button key={label} onClick={action}
            className="w-full py-3 rounded-xl font-bold text-xs tracking-widest uppercase"
            style={{ background: green ? "linear-gradient(135deg,#00cc40,#007a25)" : "rgba(255,255,255,0.055)",
              color: green ? "white" : "#aaa", border: `1px solid ${green ? "rgba(0,255,85,0.35)" : "rgba(255,255,255,0.1)"}`, cursor: "pointer" }}
            onMouseEnter={e => { e.currentTarget.style.filter = "brightness(1.2)"; }}
            onMouseLeave={e => { e.currentTarget.style.filter = "brightness(1)"; }}>
            {label}
          </button>
        ))}
        <button onClick={() => { if (!document.fullscreenElement) { document.documentElement.requestFullscreen().catch(()=>{}); } else { document.exitFullscreen().catch(()=>{}); } }}
          className="w-full py-3 rounded-xl font-bold text-xs tracking-widest uppercase"
          style={{ background: "rgba(255,255,255,0.055)", color: "#aaa", border: "1px solid rgba(255,255,255,0.1)", cursor: "pointer" }}
          onMouseEnter={e => { e.currentTarget.style.filter = "brightness(1.2)"; }}
          onMouseLeave={e => { e.currentTarget.style.filter = "brightness(1)"; }}>
          {isFS ? "⛶ Exit Fullscreen" : "⛶ Fullscreen"}
        </button>
        <div className="text-[10px] mt-1" style={{ color: "rgba(255,255,255,0.18)" }}>Press ESC to resume</div>
      </div>
    </div>
  );
}

// ── Settings ──────────────────────────────────────────────────────────────────
function SettingsPanel({ show, onClose, sensitivity, onSensitivity, volume, onVolume }: {
  show: boolean; onClose: () => void; sensitivity: number; onSensitivity: (v: number) => void; volume: number; onVolume: (v: number) => void;
}) {
  if (!show) return null;
  return (
    <div className="absolute inset-0 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.9)", backdropFilter: "blur(6px)", zIndex: 210 }}>
      <div className="p-8 rounded-2xl font-mono" style={{ background: "rgba(0,12,4,0.96)", border: "1px solid rgba(0,255,85,0.18)", minWidth: "22rem" }}>
        <div className="text-lg font-black mb-6" style={{ color: "#00ff55", letterSpacing: "0.14em" }}>⚙ SETTINGS</div>
        {[
          { label: "Mouse Sensitivity", min: 3, max: 50, val: Math.round(sensitivity * 10000), display: (sensitivity * 10000).toFixed(1), cb: (v: number) => onSensitivity(v / 10000), lo: "Slow", hi: "Fast" },
          { label: "Master Volume",     min: 0, max: 100, val: Math.round(volume * 100), display: `${Math.round(volume * 100)}%`, cb: (v: number) => onVolume(v / 100), lo: "Off", hi: "Max" },
        ].map(({ label, min, max, val, display, cb, lo, hi }) => (
          <div key={label} className="mb-6">
            <div className="flex justify-between mb-2">
              <span className="text-[10px] tracking-widest uppercase" style={{ color: "rgba(0,255,85,0.65)" }}>{label}</span>
              <span className="text-[10px] font-bold text-white">{display}</span>
            </div>
            <input type="range" min={min} max={max} step={1} value={val}
              onChange={e => cb(Number(e.target.value))} className="w-full" style={{ accentColor: "#00ff55" }} />
            <div className="flex justify-between text-[9px] mt-1" style={{ color: "rgba(255,255,255,0.2)" }}>
              <span>{lo}</span><span>{hi}</span>
            </div>
          </div>
        ))}
        <button onClick={onClose} className="w-full py-3 rounded-xl font-bold text-xs tracking-widest uppercase"
          style={{ background: "linear-gradient(135deg,#00cc40,#007a25)", color: "white", border: "1px solid rgba(0,255,85,0.35)", cursor: "pointer" }}>
          ← Back
        </button>
      </div>
    </div>
  );
}

// ── Death screen ──────────────────────────────────────────────────────────────
function DeathScreen({ dead, killCount, onMenu }: { dead: boolean; killCount: number; onMenu: () => void }) {
  if (!dead) return null;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center" style={{ background: "rgba(80,0,0,0.55)", backdropFilter: "blur(3px)", zIndex: 150 }}>
      <div style={{ textAlign: "center" }}>
        <div className="font-black tracking-widest mb-2" style={{ fontSize: "3.5rem", color: "#ff2222", textShadow: "0 0 40px rgba(255,0,0,0.8)" }}>
          YOU DIED
        </div>
        <div className="font-mono text-sm mb-6" style={{ color: "rgba(255,255,255,0.5)" }}>
          {killCount} kill{killCount !== 1 ? "s" : ""} this run
        </div>
        <button onClick={onMenu}
          className="px-10 py-3 rounded-xl font-bold text-xs tracking-widest uppercase font-mono"
          style={{ background: "linear-gradient(135deg,#cc1111,#7a0808)", color: "white", border: "1px solid rgba(255,50,50,0.4)", cursor: "pointer" }}
          onMouseEnter={e => { e.currentTarget.style.filter = "brightness(1.2)"; }}
          onMouseLeave={e => { e.currentTarget.style.filter = "brightness(1)"; }}>
          Main Menu
        </button>
      </div>
    </div>
  );
}

// ── Main game component ───────────────────────────────────────────────────────
export default function Game() {
  const canvasRef  = useRef<HTMLCanvasElement>(null);
  const engineRef  = useRef<Engine | null>(null);
  const audioRef   = useRef<AudioManager | null>(null);

  const [screen,         setScreen]         = useState<Screen>("menu");
  const [dead,           setDead]           = useState(false);
  const [locked,         setLocked]         = useState(false);
  const [paused,         setPaused]         = useState(false);
  const [showSettings,   setShowSettings]   = useState(false);
  const [killCount,      setKillCount]      = useState(0);
  const [killStreaks,    setKillStreaks]    = useState<KillStreakNotif[]>([]);
  const [damageNumbers,  setDamageNumbers]  = useState<DamageNumber[]>([]);
  const [fpsDisplay,     setFpsDisplay]     = useState(0);
  const [wave,           setWave]           = useState(1);
  const [enemyCount,     setEnemyCount]     = useState(0);
  const [playerName,     setPlayerName]     = useState(() => localStorage.getItem("wz_callsign") || "");
  const [nameInput,      setNameInput]      = useState(() => localStorage.getItem("wz_callsign") || "");
  const [sensitivity,    setSensitivity]    = useState(() => Number(localStorage.getItem("wz_sens") || "0.0015"));
  const [volume,         setVolume]         = useState(() => Number(localStorage.getItem("wz_vol") || "0.7"));
  const [selectedPrimary, setSelectedPrimary] = useState<PrimaryWeaponType>(() => {
    return (localStorage.getItem("wz_primary") as PrimaryWeaponType) || "ar";
  });

  let _dmgId = 0;

  // HUD DOM refs
  const healthRef     = useRef<HTMLDivElement>(null);
  const healthBarRef  = useRef<HTMLDivElement>(null);
  const ammoRef       = useRef<HTMLDivElement>(null);
  const totalAmmoRef  = useRef<HTMLDivElement>(null);
  const reloadRef     = useRef<HTMLDivElement>(null);
  const crosshairRef  = useRef<HTMLDivElement>(null);
  const killsRef      = useRef<HTMLDivElement>(null);
  const waveRef       = useRef<HTMLDivElement>(null);
  const enemyCountRef = useRef<HTMLDivElement>(null);
  const hitMarkerRef  = useRef<HTMLDivElement>(null);
  const damageRef     = useRef<HTMLDivElement>(null);

  const statsIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const addKillStreak = useCallback((kills: number) => {
    const notif = getStreakNotif(kills);
    if (!notif) return;
    const id = ++_notifId;
    setKillStreaks(prev => [...prev, { id, ...notif, ts: Date.now() }]);
    setTimeout(() => setKillStreaks(prev => prev.filter(n => n.id !== id)), 3200);
  }, []);

  const stopGame = useCallback(() => {
    if (statsIntervalRef.current) { clearInterval(statsIntervalRef.current); statsIntervalRef.current = null; }
    engineRef.current?.stop();
    engineRef.current = null;
    audioRef.current  = null;
  }, []);

  const launchEngine = useCallback((primary: PrimaryWeaponType) => {
    if (!canvasRef.current) return;
    const audio = new AudioManager();
    audio.setVolume(volume);
    audioRef.current = audio;

    const hud = new HUD(
      healthRef.current, healthBarRef.current,
      ammoRef.current, totalAmmoRef.current,
      reloadRef.current, crosshairRef.current,
      killsRef.current, waveRef.current,
      enemyCountRef.current, hitMarkerRef.current, damageRef.current,
    );

    const engine = new Engine(canvasRef.current, hud, audio);
    engine.setSensitivity(sensitivity);
    engineRef.current = engine;
    engine.setPrimaryWeapon(primary);

    engine.onPauseRequested = () => {
      setPaused(p => { const next = !p; if (next) document.exitPointerLock(); return next; });
    };

    engine.onKill = (totalKills) => {
      setKillCount(totalKills);
      addKillStreak(totalKills);
    };

    engine.onHitConfirm = (amount, headshot) => {
      const id = ++_dmgId;
      const ox = (Math.random() - 0.5) * 80;
      const oy = (Math.random() - 0.5) * 40 - 20;
      setDamageNumbers(prev => [...prev.slice(-12), { id, amount, headshot, ox, oy, ts: Date.now() }]);
      setTimeout(() => setDamageNumbers(prev => prev.filter(d => d.id !== id)), 850);
    };

    engine.onLocalPlayerDied = () => {
      const kills = engineRef.current?.player.kills ?? 0;
      setKillCount(kills);
      setDead(true);
    };

    statsIntervalRef.current = setInterval(() => {
      if (engineRef.current) {
        setFpsDisplay(engineRef.current.getFPS());
        setWave(engineRef.current.getWave());
        setEnemyCount(engineRef.current.getAliveEnemies());
      }
    }, 400);

    engine.start();

    const onLock = () => setLocked(document.pointerLockElement === canvasRef.current);
    document.addEventListener("pointerlockchange", onLock);
    return () => document.removeEventListener("pointerlockchange", onLock);
  }, [addKillStreak, sensitivity, volume]);

  const handlePlay = useCallback(() => {
    const name = nameInput.trim() || "Operator";
    setPlayerName(name);
    localStorage.setItem("wz_callsign", name);
    setDead(false); setPaused(false); setKillCount(0); setKillStreaks([]);
    setScreen("playing");
    setTimeout(() => launchEngine(selectedPrimary), 0);
  }, [nameInput, launchEngine, selectedPrimary]);

  const handleBackToMenu = useCallback(() => {
    stopGame();
    setDead(false); setPaused(false); setShowSettings(false);
    setScreen("menu"); setKillStreaks([]);
  }, [stopGame]);

  const handleResume = useCallback(() => {
    setPaused(false);
    setTimeout(() => {
      const canvas = canvasRef.current; if (!canvas) return;
      try { (canvas.requestPointerLock as any)({ unadjustedMovement: true }); } catch { canvas.requestPointerLock(); }
    }, 100);
  }, []);

  const handleSensitivity = useCallback((v: number) => {
    setSensitivity(v); localStorage.setItem("wz_sens", String(v));
    engineRef.current?.setSensitivity(v);
  }, []);

  const handleVolume = useCallback((v: number) => {
    setVolume(v); localStorage.setItem("wz_vol", String(v));
    engineRef.current?.setVolume(v); audioRef.current?.setVolume(v);
  }, []);

  const handlePrimary = useCallback((t: PrimaryWeaponType) => {
    setSelectedPrimary(t); localStorage.setItem("wz_primary", t);
  }, []);

  useEffect(() => () => stopGame(), [stopGame]);

  // ── MENU ────────────────────────────────────────────────────────────────────
  if (screen === "menu") {
    return (
      <div className="relative w-full h-screen overflow-hidden select-none bg-black font-mono">
        {/* Animated bg canvas */}
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" style={{ opacity: 0 }} />

        {/* Deep scanline overlay */}
        <div className="absolute inset-0 pointer-events-none" style={{
          backgroundImage: "repeating-linear-gradient(0deg,transparent,transparent 2px,rgba(0,0,0,0.08) 2px,rgba(0,0,0,0.08) 4px)",
          zIndex: 2,
        }} />

        {/* Cinematic background layers */}
        <div className="absolute inset-0" style={{
          background: "radial-gradient(ellipse 80% 60% at 50% 0%, rgba(0,60,20,0.45) 0%, transparent 70%)",
          zIndex: 1,
        }} />
        <div className="absolute inset-0" style={{
          background: "radial-gradient(ellipse 100% 80% at 50% 100%, rgba(0,0,0,0.85) 0%, transparent 60%)",
          zIndex: 1,
        }} />

        {/* Vignette */}
        <div className="absolute inset-0 pointer-events-none" style={{
          background: "radial-gradient(ellipse 100% 100% at 50% 50%, transparent 30%, rgba(0,0,0,0.7) 100%)",
          zIndex: 3,
        }} />

        {/* Content */}
        <div className="absolute inset-0 flex flex-col items-center justify-center" style={{ zIndex: 10 }}>
          <div className="w-full max-w-lg px-5">

            {/* Title block */}
            <div className="text-center mb-8">
              <div style={{
                fontSize: "clamp(2.8rem,9vw,5.5rem)",
                fontWeight: 900, letterSpacing: "-0.03em", lineHeight: 1,
                color: "#00ff55",
                textShadow: "0 0 40px rgba(0,255,85,0.8), 0 0 100px rgba(0,255,85,0.25), 0 4px 0 rgba(0,0,0,0.5)",
              }}>
                WAR ZONE
              </div>
              <div style={{
                fontSize: "0.62rem", letterSpacing: "0.5em", marginTop: "0.4rem",
                color: "rgba(0,255,85,0.45)", textTransform: "uppercase",
              }}>
                ── SOLO MISSION MODE ──
              </div>
              {playerName && (
                <div style={{ fontSize: "0.7rem", letterSpacing: "0.25em", marginTop: "0.6rem", color: "rgba(255,255,255,0.3)" }}>
                  WELCOME BACK, <span style={{ color: "#00ff55" }}>{playerName.toUpperCase()}</span>
                </div>
              )}
            </div>

            {/* Main card */}
            <div className="rounded-2xl px-6 py-6 mb-4" style={{
              background: "rgba(0,18,8,0.82)", backdropFilter: "blur(18px)",
              border: "1px solid rgba(0,255,85,0.13)",
              boxShadow: "0 0 80px rgba(0,0,0,0.7), inset 0 1px 0 rgba(255,255,255,0.04)",
            }}>

              {/* Weapon selector */}
              <PreMatchWeaponSelector selected={selectedPrimary} onSelect={handlePrimary} />

              {/* Callsign */}
              <label className="block text-[10px] tracking-widest uppercase mb-1.5" style={{ color: "rgba(0,255,85,0.5)" }}>
                Callsign
              </label>
              <input
                type="text"
                placeholder="Enter your callsign…"
                maxLength={18}
                value={nameInput}
                onChange={e => setNameInput(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") handlePlay(); }}
                className="w-full px-4 py-2.5 rounded-xl text-sm text-white outline-none mb-4"
                style={{
                  background: "rgba(255,255,255,0.055)",
                  border: "1px solid rgba(0,255,85,0.22)",
                  fontFamily: "monospace", letterSpacing: "0.08em",
                }}
                onFocus={e => e.target.style.borderColor = "rgba(0,255,85,0.65)"}
                onBlur={e  => e.target.style.borderColor = "rgba(0,255,85,0.22)"}
              />

              {/* Controls reference */}
              <div style={{ borderTop: "1px solid rgba(0,255,85,0.08)", paddingTop: "1rem", marginTop: "0.25rem" }}>
                <div className="text-[9px] tracking-widest uppercase mb-2" style={{ color: "rgba(0,255,85,0.4)" }}>Controls</div>
                <div className="grid grid-cols-3 gap-x-4 gap-y-1">
                  {[["WASD","Move"],["SHIFT","Sprint"],["SPACE","Jump"],["C","Crouch"],["LMB","Shoot"],["RMB","Aim"],["R","Reload"],["1/2/3","Weapons"],["ESC","Pause"]].map(([k, a]) => (
                    <div key={k} className="flex items-center gap-1.5">
                      <span className="text-[8px] font-bold px-1.5 py-0.5 rounded" style={{ background: "rgba(0,255,85,0.1)", border: "1px solid rgba(0,255,85,0.22)", color: "#00ff55", minWidth: "2.6rem", textAlign: "center" }}>
                        {k}
                      </span>
                      <span className="text-[9px]" style={{ color: "rgba(255,255,255,0.38)" }}>{a}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Play button */}
            <button onClick={handlePlay}
              className="w-full py-4 rounded-xl font-black text-sm tracking-[0.2em] uppercase"
              style={{
                background: "linear-gradient(135deg, #00e84a, #007a28)",
                color: "white", cursor: "pointer",
                border: "1px solid rgba(0,255,85,0.5)",
                boxShadow: "0 0 30px rgba(0,255,85,0.25), 0 2px 0 rgba(0,0,0,0.4)",
                textShadow: "0 1px 0 rgba(0,0,0,0.5)",
              }}
              onMouseEnter={e => { e.currentTarget.style.filter = "brightness(1.15)"; e.currentTarget.style.transform = "translateY(-1px)"; }}
              onMouseLeave={e => { e.currentTarget.style.filter = "brightness(1)";    e.currentTarget.style.transform = "translateY(0)"; }}>
              ▶ DEPLOY
            </button>

            <div className="text-center mt-3 text-[9px] tracking-widest" style={{ color: "rgba(255,255,255,0.15)" }}>
              CLICK CANVAS TO LOCK MOUSE · SHIFT+C TO SLIDE
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── PLAYING ─────────────────────────────────────────────────────────────────
  return (
    <div className="relative w-full h-screen bg-black overflow-hidden select-none">
      <canvas ref={canvasRef} className="w-full h-full block"
        style={{ cursor: locked ? "none" : "default" }} />

      {/* Damage vignette overlay */}
      <div ref={damageRef} className="absolute inset-0 pointer-events-none" style={{
        background: "radial-gradient(ellipse 100% 100% at 50% 50%, transparent 55%, rgba(220,0,0,0.65) 100%)",
        opacity: 0, transition: "opacity 0.1s", zIndex: 40,
      }} />

      {/* Crosshair */}
      <div ref={crosshairRef} className="absolute pointer-events-none" style={{
        top: "50%", left: "50%", transform: "translate(-50%,-50%)", zIndex: 45,
      }}>
        <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
          <line x1="11" y1="2" x2="11" y2="8"  stroke="white" strokeWidth="1.5" strokeOpacity="0.85"/>
          <line x1="11" y1="14" x2="11" y2="20" stroke="white" strokeWidth="1.5" strokeOpacity="0.85"/>
          <line x1="2" y1="11" x2="8"  y2="11" stroke="white" strokeWidth="1.5" strokeOpacity="0.85"/>
          <line x1="14" y1="11" x2="20" y2="11" stroke="white" strokeWidth="1.5" strokeOpacity="0.85"/>
          <circle cx="11" cy="11" r="1.2" fill="white" fillOpacity="0.9"/>
        </svg>
      </div>

      {/* Hit marker */}
      <div ref={hitMarkerRef} className="absolute pointer-events-none" style={{
        top: "50%", left: "50%", transform: "translate(-50%,-50%)", opacity: 0, zIndex: 46,
      }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <line x1="5" y1="5"   x2="8"  y2="8"  stroke="#ff4444" strokeWidth="2" strokeLinecap="round"/>
          <line x1="19" y1="5"  x2="16" y2="8"  stroke="#ff4444" strokeWidth="2" strokeLinecap="round"/>
          <line x1="5" y1="19"  x2="8"  y2="16" stroke="#ff4444" strokeWidth="2" strokeLinecap="round"/>
          <line x1="19" y1="19" x2="16" y2="16" stroke="#ff4444" strokeWidth="2" strokeLinecap="round"/>
        </svg>
      </div>

      {/* Floating damage numbers */}
      <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 60 }}>
        {damageNumbers.map(d => (
          <div key={d.id} style={{
            position: "absolute",
            top: `calc(50% + ${d.oy}px)`, left: `calc(50% + ${d.ox}px)`,
            transform: "translate(-50%,-50%)",
            fontFamily: "monospace", fontWeight: 900,
            fontSize: d.headshot ? "1.2rem" : "0.95rem",
            color: d.headshot ? "#ff2222" : "#ffcc00",
            textShadow: `0 0 12px ${d.headshot ? "#ff0000" : "#ffaa00"}`,
            animation: "floatUp 0.85s ease-out forwards",
            whiteSpace: "nowrap",
          }}>
            {d.headshot ? `💀 ${d.amount}` : d.amount}
          </div>
        ))}
      </div>

      {/* Kill streak notifs */}
      <div className="absolute pointer-events-none" style={{ top: "38%", left: "50%", transform: "translateX(-50%)", zIndex: 60, display: "flex", flexDirection: "column", alignItems: "center", gap: "0.5rem" }}>
        {killStreaks.map(n => (
          <div key={n.id} style={{
            fontFamily: "monospace", fontWeight: 900, fontSize: "1.5rem",
            color: n.color, textShadow: `0 0 24px ${n.color}`,
            letterSpacing: "0.15em", textTransform: "uppercase",
            animation: "streakIn 0.3s ease-out",
          }}>
            {n.label}
          </div>
        ))}
      </div>

      {/* Top HUD bar */}
      <div className="absolute top-3 left-4 right-4 flex items-center justify-between pointer-events-none" style={{ zIndex: 50 }}>
        {/* Left: health */}
        <div className="flex flex-col gap-1" style={{ minWidth: "8rem" }}>
          <div className="flex items-center gap-2">
            <span className="text-[10px] tracking-widest uppercase" style={{ color: "rgba(0,255,85,0.5)" }}>HP</span>
            <div ref={healthRef} className="text-xl font-black" style={{ color: "#00ff88", fontFamily: "monospace", textShadow: "0 0 12px rgba(0,255,136,0.6)" }}>100</div>
          </div>
          <div className="h-1.5 rounded-full overflow-hidden" style={{ width: "7.5rem", background: "rgba(255,255,255,0.1)" }}>
            <div ref={healthBarRef} className="h-full rounded-full" style={{ width: "100%", background: "#00ff55", transition: "width 0.15s, background 0.3s" }} />
          </div>
        </div>

        {/* Center: wave / enemy info */}
        <div className="flex gap-4 items-center">
          <div className="text-center px-3 py-1 rounded-xl" style={{ background: "rgba(0,0,0,0.5)", border: "1px solid rgba(0,255,85,0.12)" }}>
            <div className="text-[8px] tracking-widest uppercase" style={{ color: "rgba(0,255,85,0.4)" }}>WAVE</div>
            <div ref={waveRef} className="text-lg font-black" style={{ color: "#00ff55", fontFamily: "monospace", lineHeight: 1.1 }}>{wave}</div>
          </div>
          <div className="text-center px-3 py-1 rounded-xl" style={{ background: "rgba(0,0,0,0.5)", border: "1px solid rgba(255,60,60,0.12)" }}>
            <div className="text-[8px] tracking-widest uppercase" style={{ color: "rgba(255,60,60,0.5)" }}>ENEMIES</div>
            <div ref={enemyCountRef} className="text-lg font-black" style={{ color: "#ff4444", fontFamily: "monospace", lineHeight: 1.1 }}>{enemyCount}</div>
          </div>
          <div className="text-center px-3 py-1 rounded-xl" style={{ background: "rgba(0,0,0,0.5)", border: "1px solid rgba(255,204,0,0.12)" }}>
            <div className="text-[8px] tracking-widest uppercase" style={{ color: "rgba(255,204,0,0.5)" }}>KILLS</div>
            <div ref={killsRef} className="text-lg font-black" style={{ color: "#ffcc00", fontFamily: "monospace", lineHeight: 1.1 }}>{killCount}</div>
          </div>
        </div>

        {/* Right: callsign + FPS */}
        <div className="flex flex-col items-end gap-1" style={{ minWidth: "7rem" }}>
          <div className="text-[10px] font-bold tracking-widest" style={{ color: "rgba(0,255,85,0.55)", letterSpacing: "0.12em" }}>
            {playerName.toUpperCase() || "OPERATOR"}
          </div>
          <div className="text-[9px]" style={{ color: `rgba(${fpsDisplay > 50 ? "0,255,85" : fpsDisplay > 30 ? "255,180,0" : "255,50,50"},0.55)`, fontFamily: "monospace" }}>
            {fpsDisplay} FPS
          </div>
        </div>
      </div>

      {/* Bottom ammo (bottom-center) */}
      <div className="absolute pointer-events-none font-mono" style={{ bottom: "1.2rem", left: "50%", transform: "translateX(-50%)", zIndex: 50 }}>
        <div className="flex items-baseline gap-1 px-4 py-2 rounded-xl" style={{ background: "rgba(0,0,0,0.55)", border: "1px solid rgba(255,255,255,0.08)" }}>
          <div ref={ammoRef} className="font-black" style={{ fontSize: "2rem", color: "white", fontFamily: "monospace", lineHeight: 1 }}>30</div>
          <div ref={totalAmmoRef} className="text-sm" style={{ color: "rgba(255,255,255,0.4)", fontFamily: "monospace" }}></div>
        </div>
        <div ref={reloadRef} className="text-center mt-1 text-[10px] tracking-widest uppercase font-bold" style={{ color: "#ffcc00", opacity: 0, textShadow: "0 0 10px #ffcc00" }}>
          ⟳ RELOADING
        </div>
      </div>

      {/* Minimap - bottom-left */}
      <Minimap engineRef={engineRef} visible={screen === "playing" && !dead && !paused} />

      {/* Weapon selector - bottom-right */}
      <WeaponSelector engineRef={engineRef} visible={screen === "playing" && !dead} primaryType={selectedPrimary} />

      {/* Overlays */}
      <PauseMenu show={paused && !showSettings} onResume={handleResume}
        onSettings={() => setShowSettings(true)} onMenu={handleBackToMenu} />
      <SettingsPanel show={showSettings} onClose={() => setShowSettings(false)}
        sensitivity={sensitivity} onSensitivity={handleSensitivity}
        volume={volume} onVolume={handleVolume} />
      <DeathScreen dead={dead} killCount={killCount} onMenu={handleBackToMenu} />

      {/* Click to play overlay */}
      {!locked && !dead && !paused && (
        <div className="absolute inset-0 flex items-end justify-center pb-16 pointer-events-none" style={{ zIndex: 30 }}>
          <div className="px-6 py-2 rounded-xl font-mono text-xs tracking-widest uppercase" style={{
            background: "rgba(0,0,0,0.65)", border: "1px solid rgba(255,255,255,0.12)",
            color: "rgba(255,255,255,0.5)",
          }}>
            Click to capture mouse
          </div>
        </div>
      )}
    </div>
  );
}
