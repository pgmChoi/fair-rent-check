// 여러 화면에서 같이 쓰는 작은 부품 (디자인 v2)
import { useEffect, useState } from "react";

export const SIG = {   // 신호색: 저렴=남색, 적정=초록, 비쌈=빨강 (항상 글자와 함께)
  저렴: { fg: "#3d4f91", soft: "#eef0f7", glow: "rgba(61,79,145,.16)" },
  적정: { fg: "#0f9d63", soft: "#e8f7ef", glow: "rgba(15,157,99,.16)" },
  비쌈: { fg: "#e5484d", soft: "#fdeeee", glow: "rgba(229,72,77,.16)" },
};

export function Logo({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round" style={{ flex: "none" }} aria-hidden="true">
      <path d="M2.8 11 12 3.4l9.2 7.6" stroke="#111318" strokeWidth="2" />
      <path d="M5.4 9.4V20.2h13.2V9.4" stroke="#111318" strokeWidth="2" />
      <path d="m8.6 14.4 2.4 2.4 4.5-4.8" stroke="#3d4f91" strokeWidth="2.3" />
    </svg>
  );
}

export function Notice({ kind = "info", children }) {
  if (kind === "amber") return <div className="notice amber"><span className="mark">!</span><div>{children}</div></div>;
  return <div className={`notice ${kind === "warn" ? "warn" : ""}`}>{children}</div>;
}

export function Badge({ signal, prefix = "", small = false }) {
  return <span className={`badge ${signal} ${small ? "sm" : ""}`}><i />{prefix}{signal}</span>;
}

export function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      <span className="hint">{hint}</span>
    </label>
  );
}

export function Chips({ items, value, onPick, multi = false }) {
  return (
    <div className="chips">
      {items.map((x) => {
        const on = multi ? value.includes(x) : value === x;
        return <button type="button" key={x} className={`chip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => onPick(x)}>{x}</button>;
      })}
    </div>
  );
}

// 숫자가 0에서 목표값까지 올라가는 효과 (동작 줄이기 설정이면 바로 표시)
export function useCountUp(target, ms = 1100) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (target == null || Number.isNaN(target)) return undefined;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setV(target); return undefined; }
    let raf; const t0 = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / ms);
      setV(target * (1 - Math.pow(1 - t, 4)));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

// 처음 그려질 때 0 → 실제 값으로 늘어나게 (막대 애니메이션용)
export function useGrow() {
  const [on, setOn] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOn(true), 60); return () => clearTimeout(t); }, []);
  return on;
}

// 비슷한 실제 계약의 월세 분포 (2만 원 간격 막대)
export function Histogram({ rents, rent, lo, hi, signal, step = 2 }) {
  const grow = useGrow();
  if (!rents.length) return null;
  const min = Math.floor(Math.min(...rents, rent) / step) * step;
  const max = Math.ceil((Math.max(...rents, rent) + 1) / step) * step;
  const bins = [];
  for (let b = min; b < max; b += step) bins.push({ b, n: rents.filter((r) => r >= b && r < b + step).length });
  const top = Math.max(...bins.map((x) => x.n));
  const fg = SIG[signal]?.fg || "#111318";
  return (
    <>
      <div className="hist" role="img" aria-label="비슷한 계약 월세 분포">
        {bins.map(({ b, n }, i) => {
          const me = rent >= b && rent < b + step;
          const inside = b + step > lo && b <= hi;
          return <div key={b} className={!me && inside ? "in" : ""} title={`${b}~${b + step}만 원: ${n}건`}
            style={{ height: grow ? `${(n / top) * 100}%` : "2px", transitionDelay: `${i * 30}ms`, ...(me ? { background: fg } : {}) }} />;
        })}
      </div>
      <div className="hist-axis">
        <span>{min}만</span>
        <span className="key"><span><i style={{ background: "#a9b2d3" }} />AI 범위</span><span><i style={{ background: fg }} />내 월세</span></span>
        <span>{max}만</span>
      </div>
    </>
  );
}

const CHECKS = [
  ["방이 지금도 있나요?", "등록번호로 중개사무소에 묻고 직접 볼 수 있는지 확인해요. 계약 끝난 방을 계속 올려 두는 경우가 있어요."],
  ["전용면적이 맞나요?", "정부24 건축물대장 면적과 광고 면적을 비교해요."],
  ["옵션이 실제로 있나요?", "광고에 적힌 에어컨·세탁기를 방에서 직접 봐요."],
  ["관리비는 얼마인가요?", "금액과 포함 항목(수도·인터넷)을 물어봐요. 진단엔 반영되지 않아요."],
];

export function Checklist() {
  const [on, setOn] = useState([false, false, false, false]);
  const done = on.filter(Boolean).length;
  return (
    <section className="card" style={{ marginTop: 16 }}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span className="card-title">계약 전 꼭 확인할 것</span>
        <span className="check-prog"><span className="meter"><div style={{ width: `${(done / 4) * 100}%` }} /></span>{done}/4</span>
      </div>
      <div className="checks">
        {CHECKS.map(([t, d], i) => (
          <button type="button" key={t} className={`check ${on[i] ? "on" : ""}`} aria-pressed={on[i]}
            onClick={() => setOn(on.map((x, j) => (j === i ? !x : x)))}>
            <span className="box">{on[i] ? "✓" : ""}</span>
            <span><b>{t}</b><span className="d">{d}</span></span>
          </button>
        ))}
      </div>
      <p className="small" style={{ margin: "14px 0 0" }}>근거: 국토교통부 청년 밀집 대학가 부동산 광고 모니터링(2025.10) — 적발 321건 중 부당표시 52%, 명시의무 위반 48%</p>
    </section>
  );
}

export function positionText(pct) {
  if (pct === null || pct === undefined) return "—";
  if (pct >= 99) return "가장 비싼 편";
  if (pct <= 1) return "가장 싼 편";
  return pct <= 50 ? `하위 ${Math.round(pct)}%` : `상위 ${Math.round(100 - pct)}%`;
}
