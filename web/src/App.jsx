// 적정월세 React 화면 (디자인 v2) — 탭 4개: 진단하기 / 북마크 비교 / 예산으로 찾기 / 예측 성적표
import { useEffect, useState } from "react";
import { api } from "./api.js";
import { useBookmarks } from "./bookmarks.js";
import Diagnose, { EMPTY } from "./Diagnose.jsx";
import Compare from "./Compare.jsx";
import Budget from "./Budget.jsx";
import Score from "./Score.jsx";
import { SchoolPicker } from "./geo.jsx";
import { Logo } from "./parts.jsx";

const TABS = [["dx", "진단하기"], ["cmp", "북마크 비교"], ["rec", "예산으로 찾기"], ["score", "예측 성적표"]];
const INTRO = "계약하기 전에,\n이 월세가 적당한지\nAI에게 먼저 물어보세요.";
const store = {
  get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* 저장 못 해도 동작 */ } },
};

export default function App() {
  const [meta, setMeta] = useState(null);
  const [score, setScore] = useState(null);       // 첫 화면 숫자(평균 오차 등)와 성적표 탭이 같이 씀
  const [err, setErr] = useState("");
  const [tab, setTab] = useState(() => (location.hash.slice(1) in Object.fromEntries(TABS) ? location.hash.slice(1) : "dx"));
  const [form, setForm] = useState(EMPTY);          // 탭을 옮겨도 입력값 유지
  const bookmarks = useBookmarks();
  const [geo, setGeo] = useState(null);
  const [school, setSchoolState] = useState(() => store.get("fair-rent-school", "inhatc"));
  const setSchool = (s) => { setSchoolState(s); store.set("fair-rent-school", s); };

  useEffect(() => { api.meta().then(setMeta).catch(() => setErr("서버에 연결하지 못했어요. 잠시 후 새로고침해 주세요.")); }, []);
  useEffect(() => { api.score().then(setScore).catch(() => {}); }, []);
  useEffect(() => { api.geoConfig().then(setGeo).catch(() => setGeo({ enabled: false, schools: [] })); }, []);

  // 카드 위 마우스 위치에 은은한 빛 (디자인 v2의 spotlight)
  useEffect(() => {
    const f = (e) => {
      const el = e.target.closest?.(".card, .bcard");
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    document.addEventListener("mousemove", f);
    return () => document.removeEventListener("mousemove", f);
  }, []);

  const go = (t) => { setTab(t); history.replaceState(null, "", `#${t}`); window.scrollTo(0, 0); };
  const tabIdx = TABS.findIndex(([k]) => k === tab);

  return (
    <>
      <Intro />
      <header className="head">
        <div className="head-in">
          <button className="logo" onClick={() => (tab === "dx" ? window.scrollTo({ top: 0, behavior: "smooth" }) : go("dx"))} aria-label="홈으로">
            <Logo size={28} />적정월세
          </button>
          <nav className="navpill" role="tablist">
            <span className="slider" style={{ transform: `translateX(${tabIdx * 100}%)` }} />
            {TABS.map(([k, label]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => go(k)}>
                {label}{k === "cmp" && bookmarks.items.length > 0 && <span className="count">{bookmarks.items.length}</span>}
              </button>
            ))}
          </nav>
          <div className="head-right">
            <SchoolPicker geo={geo} school={school} setSchool={setSchool} />
            {meta && <span className="live"><i />실거래 {meta.n.toLocaleString()}건 · ~{meta.date_to}</span>}
          </div>
        </div>
      </header>

      <div className="wrap" key={tab}>
        {err && <div className="loading">{err}</div>}
        {!err && !meta && <div className="loading">데이터를 불러오는 중...</div>}
        {meta && (
          <main className="reveal">
            {tab === "dx" && <Diagnose meta={meta} score={score} bookmarks={bookmarks} form={form} setForm={setForm} geo={geo} school={school} />}
            {tab === "cmp" && <Compare bookmarks={bookmarks} geo={geo} school={school} onOpen={(b) => {
              const s = (v) => (v === null || v === undefined ? "" : String(v));
              setForm({ dong: b.input.dong, kind: b.input.kind, area: s(b.input.area), deposit: s(b.input.deposit), rent: s(b.input.rent),
                floor: s(b.input.floor), build_year: s(b.input.build_year), jibun: s(b.addr?.jibun ?? b.input.jibun), extra: b.extra });
              go("dx");
            }} />}
            {tab === "rec" && <Budget meta={meta} />}
            {tab === "score" && <Score score={score} />}
          </main>
        )}
        <footer className="foot">
          <span>데이터: 국토교통부 전월세 실거래가 · 한국부동산원 전월세전환율 · 건축HUB 건축물대장 · 카카오맵</span>
          <span>AI캡스톤디자인 · 호갱방지위원회</span>
        </footer>
      </div>
    </>
  );
}

// 첫 방문 인트로: 글자가 한 자씩 나타나고, 아무 곳이나 누르면 시작 (브라우저 탭마다 한 번)
function Intro() {
  const [state, setState] = useState(() => {
    try { return sessionStorage.getItem("fair-rent-intro") ? "off" : "on"; } catch { return "off"; }
  });
  const [typed, setTyped] = useState(0);
  useEffect(() => {
    if (state !== "on") return undefined;
    document.body.style.overflow = "hidden";
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setTyped(INTRO.length); return undefined; }
    let i = 0, t;
    const step = () => {
      i += 1; setTyped(i);
      if (i < INTRO.length) t = setTimeout(step, INTRO[i - 1] === "\n" ? 260 : INTRO[i - 1] === "," ? 180 : 45);
    };
    t = setTimeout(step, 500);
    return () => clearTimeout(t);
  }, [state]);
  if (state === "off") return null;
  const enter = () => {
    if (state !== "on") return;
    try { sessionStorage.setItem("fair-rent-intro", "1"); } catch { /* 무시 */ }
    document.body.style.overflow = "";
    setTyped(INTRO.length); setState("out");
    setTimeout(() => setState("off"), 650);
  };
  const done = typed >= INTRO.length;
  return (
    <div className={`intro ${state === "out" ? "out" : ""}`} onClick={enter} role="button" aria-label="시작하기" tabIndex={0}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && enter()}>
      <div className="intro-inner">
        <div className="logo" style={{ marginBottom: 40, fontSize: 18 }}><Logo size={34} />적정월세</div>
        <div className="intro-title">{INTRO.slice(0, typed)}{!done && <span className="caret" />}</div>
        <div className={`intro-foot ${done ? "" : "hide"}`}>
          <p>인천 미추홀구 실거래 데이터를 공부한 AI가 원룸 월세의 적정 범위를 알려 드려요.</p>
          <span className="btn" style={{ display: "inline-flex", alignItems: "center", minHeight: 52, fontSize: 16, fontWeight: 700, borderRadius: 14 }}>시작하기 →</span>
        </div>
        <div className="intro-hint" style={{ opacity: done ? 1 : 0 }}>CLICK ANYWHERE TO START</div>
      </div>
    </div>
  );
}
