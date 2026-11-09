// 탭 1. 진단하기 (디자인 v2) — 01 붙여넣기 → 02 매물 정보 확인 → 분석 단계 → 03 결과
import { useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import { Badge, Checklist, Chips, Field, Histogram, Notice, SIG, positionText, useCountUp, useGrow } from "./parts.jsx";
import { SchoolSection } from "./geo.jsx";

const LABEL = { 동: "동", 유형: "주택 유형", 면적: "전용면적", 보증금: "보증금", 월세: "월세", 층: "층", 건축년도: "준공", 지번: "지번" };
const UNIT = { 면적: "㎡", 보증금: "만 원", 월세: "만 원", 층: "층", 건축년도: "년" };
const EMPTY = { dong: "용현동", kind: "단독다가구", area: "", deposit: "", rent: "", floor: "", build_year: "", jibun: "" };
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default function Diagnose({ meta, score, bookmarks, form, setForm, geo, school }) {
  const [paste, setPaste] = useState("");
  const [parsed, setParsed] = useState(null);
  const [flash, setFlash] = useState(false);
  const [result, setResult] = useState(null);     // { input, addr, extra, r }
  const [error, setError] = useState("");
  const [phase, setPhase] = useState("idle");     // idle | run | done
  const [step, setStep] = useState(0);
  const resultRef = useRef(null);

  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); setError(""); };
  const ours = score?.rows?.find((r) => r.방법 === "LightGBM (건축년도 앎)");

  async function readPaste() {
    setError("");
    try {
      const p = await api.parse(paste);
      const v = p.values;
      setParsed(p);
      setForm({
        ...EMPTY, dong: form.dong,
        ...(meta.dongs.includes(v.동) && { dong: v.동 }),
        ...(v.유형 && { kind: v.유형 }),
        ...(v.면적 !== undefined && { area: String(v.면적) }),
        ...(v.보증금 !== undefined && { deposit: String(v.보증금) }),
        ...(v.월세 !== undefined && { rent: String(v.월세) }),
        ...(v.층 !== undefined && { floor: String(v.층) }),
        ...(v.건축년도 !== undefined && { build_year: String(v.건축년도) }),
        ...(v.지번 && { jibun: v.지번 }),   // 지번: 지도·학교 도보 시간(모든 유형) + 건축물대장(연립다세대만)
        extra: p.extra,
      });
      setFlash(true); setTimeout(() => setFlash(false), 900);
    } catch (e) {
      setError(e.message);
    }
  }

  async function run(e) {
    e.preventDefault();
    setError("");
    const num = (s) => (s === "" || s === undefined ? null : Number(s));
    const input = {
      dong: form.dong, kind: form.kind, area: num(form.area), deposit: num(form.deposit), rent: num(form.rent),
      floor: num(form.floor), build_year: num(form.build_year),
      jibun: form.kind === "연립다세대" && form.jibun ? form.jibun : null,   // 모델(건축물대장)은 연립다세대만
    };
    const addr = { dong: form.dong, jibun: (form.jibun || "").trim() || null };   // 지도·도보 시간용
    if (input.area === null || input.deposit === null || input.rent === null) return setError("전용면적, 보증금, 월세는 꼭 넣어 주세요.");
    if (input.area < 8 || input.area > 33) return setError("전용면적은 원룸 범위(8~33㎡)만 진단할 수 있어요.");

    setPhase("run"); setStep(0);
    setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    try {
      // 계산은 금방 끝나지만, 무엇을 하는지 보여 주려고 단계를 짧게 차례로 표시한다
      const req = api.diagnose(input);
      if (!reduced()) for (let i = 1; i <= 4; i += 1) { await sleep(320); setStep(i); }
      const r = await req;
      setResult({ input, addr, extra: form.extra || {}, r });
      setPhase("done");
    } catch (e2) {
      setPhase(result ? "done" : "idle");
      setError(e2.message);
    }
  }

  const fields = [
    ["area", "전용면적 (㎡)", "예: 23.14", ""],
    ["floor", "층 (선택)", "모르면 비워 두기", form.kind === "단독다가구" ? "단독다가구는 층이 반영되지 않아요" : ""],
    ["deposit", "보증금 (만 원)", "예: 300", ""],
    ["rent", "월세 (만 원, 관리비 제외)", "예: 45", ""],
    ["build_year", "준공년도 (선택)", "예: 2002", "넣으면 더 정확해요"],
    ["jibun", "지번 (선택)", "예: 83-13", form.kind === "연립다세대" ? "지도·도보 시간 + 건축물대장" : "지도·학교 도보 시간에 써요"],
  ];
  const AUTO = ["area", "deposit", "rent", "build_year", "floor", "jibun"];

  return (
    <>
      <section className="hero">
        <div>
          <div className="eyebrow">AI RENT CHECK — 인천 미추홀구</div>
          <h1>이 월세,<br />적당한 걸까요?</h1>
          <p>매물 정보를 붙여 넣으면 AI가 실제 계약 {meta.n.toLocaleString()}건을 근거로 적정 월세 범위를 알려 드려요.</p>
        </div>
        <div className="hero-stats">
          <div><div className="stat-v">{ours ? ours["평균 오차(만원)"].toFixed(2) : "—"}<small>만 원</small></div><div className="stat-l">평균 오차</div></div>
          <div><div className="stat-v">{ours ? ours["±5만원 이내(%)"] : "—"}<small>%</small></div><div className="stat-l">±5만 원 적중</div></div>
          <div><div className="stat-v">{ours ? ours.시험건수.toLocaleString() : "—"}<small>건</small></div><div className="stat-l">검증 계약</div></div>
        </div>
      </section>

      <div className="grid2">
        <section className="card">
          <div className="step-title"><span className="no">01</span><span className="t">직방에서 복사해 붙여 넣기</span></div>
          <p className="sub">매물 페이지의 <b>가격·관리비</b> 부분과 <b>더보기 → 매물 정보</b> 창을 드래그해서 붙여 주세요.</p>
          <textarea className="paste" value={paste} onChange={(e) => setPaste(e.target.value)} aria-label="직방 매물 정보 붙여넣기"
            placeholder={"월세 300/45\n인천시 미추홀구 용현동 · 관리비 5만원\n전용 23.14m²\n다가구주택 · 20020605 준공\n미추홀구 용현동 83-13"} />
          <div className="row" style={{ marginTop: 12 }}>
            <button type="button" className="btn" onClick={readPaste} disabled={!paste.trim()}>자동으로 읽기</button>
            <button type="button" className="btn ghost" onClick={() => { setPaste(""); setParsed(null); setForm({ ...EMPTY }); setResult(null); setPhase("idle"); }}>지우기</button>
          </div>
          {parsed && <ParseResult p={parsed} />}
        </section>

        <form className="card" onSubmit={run}>
          <div className="step-title"><span className="no">02</span><span className="t">매물 정보 확인</span></div>
          <p className="sub">채워진 값을 확인하고 빈칸만 넣어 주세요.</p>
          <div className="label">동</div>
          <Chips items={meta.dongs} value={form.dong} onPick={(d) => setForm({ ...form, dong: d })} />
          <div className="label" style={{ marginTop: 16 }}>주택 유형</div>
          <Chips items={meta.kinds} value={form.kind} onPick={(k) => setForm({ ...form, kind: k })} />
          <div className="fields" style={{ marginTop: 18 }}>
            {fields.map(([k, label, ph, hint]) => (
              <Field key={k} label={label} hint={hint}>
                <input className={flash && AUTO.includes(k) && form[k] ? "flash" : ""} value={form[k] ?? ""} onChange={set(k)} placeholder={ph}
                  inputMode={k === "jibun" ? "text" : "decimal"} />
              </Field>
            ))}
          </div>
          <button className="btn big" disabled={phase === "run"}>{phase === "run" ? "AI가 분석 중…" : "AI에게 진단 받기  →"}</button>
          {error && <Notice kind="warn">{error}</Notice>}
        </form>
      </div>

      <div ref={resultRef} style={{ scrollMarginTop: 90 }}>
        {phase === "run" && <Analyzing step={step} />}
        {phase === "done" && result && (
          <Result key={JSON.stringify(result.input) + JSON.stringify(result.addr)} {...result} meta={meta} score={score}
            saved={bookmarks.has(result)} onSave={() => bookmarks.toggle({ input: result.input, addr: result.addr, extra: result.extra,
              r: { signal: result.r.signal, lo: result.r.lo, mid: result.r.mid, hi: result.r.hi, bait: result.r.bait, n: result.r.n, pct: result.r.pct } })}
            geo={geo} school={school} />
        )}
      </div>
    </>
  );
}

function ParseResult({ p }) {
  const found = Object.entries(p.values);
  const ref = Object.entries(p.extra).filter(([k]) => ["관리비", "엘리베이터", "주차", "위반건축물", "등록번호"].includes(k));
  return (
    <div className="parsed">
      {found.length > 0 && <div className="parsed-head">✓ {found.length}개 항목을 읽었어요</div>}
      <div className="chips">
        {found.map(([k, v], i) => <span key={k} className="tag" style={{ animationDelay: `${i * 60}ms` }}>{LABEL[k]} {v}{UNIT[k] || ""}</span>)}
        {ref.map(([k, v]) => <span key={k} className="tag muted">{k} {v}{k === "관리비" ? "만 원" : ""}</span>)}
      </div>
      {p.missing.length > 0 && <Notice kind="warn"><b>못 읽은 값</b>: {p.missing.map((k) => LABEL[k]).join(", ")} — 오른쪽 칸에 직접 넣어 주세요.</Notice>}
      {p.warnings.map((w) => <Notice key={w} kind="warn">{w}</Notice>)}
    </div>
  );
}

const STEPS = [["매물 정보 읽기", "입력값 확인"], ["비슷한 실거래 찾기", "동·유형·면적·보증금"], ["LightGBM으로 범위 계산", "하위 20%–상위 20%"], ["미끼매물 패턴 확인", "중앙값의 65% 이하?"]];

function Analyzing({ step }) {
  return (
    <section className="analyzing" aria-live="polite">
      <div className="eyebrow" style={{ marginBottom: 0 }}>ANALYZING</div>
      <div style={{ fontSize: "clamp(24px,3.4vw,34px)", fontWeight: 700, letterSpacing: "-.03em", marginTop: 8 }}>AI가 이 매물을 분석하고 있어요</div>
      <div className="bar"><div style={{ width: `${(step / 4) * 100}%` }} /></div>
      {STEPS.map(([t, m], i) => (
        <div key={t} className={`astep ${i > step ? "wait" : ""}`}>
          <span className="ic">{i < step ? <span className="done">✓</span> : i === step ? <span className="spin" /> : <span className="dot" />}</span>
          <span>{t}</span><span className="meta">{i < step ? m : ""}</span>
        </div>
      ))}
    </section>
  );
}

function Result({ input, addr, extra, r, meta, score, saved, onSave, geo, school }) {
  const { lo, mid, hi, signal } = r;
  const rent = input.rent;
  const sig = SIG[signal];
  const grow = useGrow();
  const cLo = useCountUp(lo), cHi = useCountUp(hi), cMid = useCountUp(mid), cN = useCountUp(r.n);
  const [compsOpen, setCompsOpen] = useState(false);
  const v = {
    저렴: { t: r.bait ? "시세보다 지나치게 싸요" : "시세보다 싼 편이에요",
      d: `AI 범위 아래쪽 끝보다 ${lo - rent}만 원 낮아요. ${r.bait ? "좋은 기회일 수도, 미끼매물일 수도 있어요. 아래 체크리스트를 꼭 확인하세요." : "좋은 조건이에요. 방 상태만 꼼꼼히 확인하세요."}` },
    적정: { t: "적정한 월세예요", d: `AI 적정 범위 안에 있어요. 비슷한 실제 계약 ${r.n.toLocaleString()}건 중 ${positionText(r.pct)}에 해당해요.` },
    비쌈: { t: "시세보다 비싼 편이에요", d: `AI 범위 위쪽 끝보다 ${rent - hi}만 원 높아요. 보증금 조정이나 가격 협상을 해 볼 만해요.` },
  }[signal];
  const min = Math.min(lo, rent) - 8, max = Math.max(hi, rent) + 8;
  const x = (val) => `${((val - min) / (max - min)) * 100}%`;
  const extraLine = [input.build_year && `${input.build_year}년 준공`, input.floor && `${input.floor}층`,
    extra.관리비 !== undefined && `관리비 ${extra.관리비}만 원`].filter(Boolean).join(" · ");

  // AI가 많이 참고한 정보(성적표의 중요도) 상위 4개와 이 매물의 값
  const imp = Object.fromEntries((score?.importance || []).map((i) => [i.정보, i.중요도]));
  const valOf = { 건축년도: input.build_year ? `${input.build_year}년` : "모름", 보증금: `${input.deposit.toLocaleString()}만 원`, 유형: input.kind,
    면적: `${input.area}㎡`, 동: input.dong, 층: input.floor ? `${input.floor}층` : "모름", 경과월: "최근 시세" };
  const factors = Object.entries(imp).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const topImp = factors[0]?.[1] || 1;
  const know = score?.rows?.find((x2) => x2.방법 === "LightGBM (건축년도 앎)")?.["평균 오차(만원)"];
  const unknown = score?.rows?.find((x2) => x2.방법 === "LightGBM (건축년도 모름)")?.["평균 오차(만원)"];

  return (
    <>
      <div className="result-head">
        <div>
          <div className="step-title"><span className="no">03</span><span className="t">{input.dong} · {input.kind} · {input.area}㎡</span></div>
          <p>보증금 {input.deposit.toLocaleString()}만 원 · 월세 {rent}만 원{extraLine && ` · ${extraLine}`}</p>
        </div>
        <button type="button" className={`save ${saved ? "on" : ""}`} onClick={onSave}>{saved ? "★ 북마크에 담았어요" : "☆ 북마크에 담기"}</button>
      </div>

      <section className="verdict">
        <div className="glow" style={{ background: `radial-gradient(circle, ${sig.glow}, transparent 65%)` }} />
        <div className="verdict-grid">
          <div>
            <Badge signal={signal} prefix="AI 진단 · " />
            <h2>{v.t}</h2>
            <p className="txt">{v.d}</p>
          </div>
          <div>
            <div className="range-l">AI 적정 범위</div>
            <div className="range-v">{Math.round(cLo)}–{Math.round(cHi)}<small>만 원</small></div>
            <div className="rbar" role="img" aria-label={`AI 적정 범위 ${lo}~${hi}만 원, 예상 중앙값 ${mid}만 원, 입력 월세 ${rent}만 원`}>
              <div className="track" />
              <div className="band" style={grow ? { left: x(lo), width: `calc(${x(hi)} - ${x(lo)})` } : { left: x(mid), width: 0 }} />
              <div className="mid" style={{ left: x(mid) }} />
              <div className="me" style={{ left: grow ? x(rent) : "0%", background: sig.fg, boxShadow: `0 4px 14px rgba(17,19,24,.2), 0 0 0 7px ${sig.glow}` }} />
              <div className="me-l" style={{ left: grow ? x(rent) : "0%", color: sig.fg }}>내 월세 {rent}</div>
              <div className="tick" style={{ left: x(lo) }}>{lo}</div>
              <div className="tick" style={{ left: x(hi) }}>{hi}</div>
            </div>
          </div>
        </div>
        <div className="vstats">
          <div><div className="stat-v">{Math.round(cMid)}<small>만 원</small></div><div className="stat-l">AI 예상 중앙값</div></div>
          <div><div className="stat-v">{positionText(r.pct)}</div><div className="stat-l">비슷한 계약 중 위치</div></div>
          <div><div className="stat-v">{Math.round(cN).toLocaleString()}<small>건</small></div><div className="stat-l">근거가 된 실제 거래</div></div>
        </div>
      </section>

      {r.bait && (
        <div style={{ marginTop: 12 }}>
          <Notice kind="amber"><b>시세보다 크게 싸요.</b> AI 예상 중앙값 {mid}만 원의 {Math.round(meta.bait_ratio * 100)}%인 {r.bait_cut}만 원 이하예요.
            실제 거래에서 이만큼 싼 계약은 약 2%뿐이에요. 허위·미끼매물일 수 있으니 아래 체크리스트를 꼭 확인하세요.</Notice>
        </div>
      )}
      {extra.위반건축물 === "있음" && <Notice kind="warn">위반건축물로 표시된 매물이에요. 대출·보증보험이 거절될 수 있어요.</Notice>}
      {r.notices.filter((n) => !n.text.startsWith("건축년도를 넣으면")).map((n) => <Notice key={n.text} kind={n.kind}>{n.text}</Notice>)}

      <SchoolSection geo={geo} addr={addr} school={school} />

      <div className="grid2" style={{ marginTop: 16 }}>
        <section className="card">
          <div className="card-title">비슷한 실제 계약 {r.n.toLocaleString()}건</div>
          <p className="card-sub">조건: {r.level} · 이 조건의 계약 월세 분포</p>
          {r.same_rents.length > 0 ? (
            <>
              <Histogram rents={r.same_rents} rent={rent} lo={lo} hi={hi} signal={signal} />
              <button type="button" className={`toggle ${compsOpen ? "open" : ""}`} onClick={() => setCompsOpen(!compsOpen)} aria-expanded={compsOpen}>
                근거 거래 최근 {r.comparables.length}건<span className="arr">⌄</span>
              </button>
              <div className={`fold ${compsOpen ? "open" : ""}`}>
                <div className="tbl-wrap">
                  <table className="t">
                    <thead><tr><th>계약일</th><th>동</th><th>유형</th><th className="r">면적</th><th className="r">층</th><th className="r">건축</th><th className="r">보증금</th><th className="r">월세</th></tr></thead>
                    <tbody>
                      {r.comparables.map((c, i) => (
                        <tr key={i} className={c.월세 === rent ? "me" : ""}>
                          <td>{c.계약일}</td><td>{c.동}</td><td>{c.유형}</td><td className="r">{c.면적}</td><td className="r">{c.층 ?? "—"}</td>
                          <td className="r">{c.건축년도 ?? "—"}</td><td className="r">{c.보증금?.toLocaleString()}</td><td className="r"><b>{c.월세}</b></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : <Notice kind="warn">비슷한 조건의 실제 계약을 찾지 못했어요. AI 범위만 참고하세요.</Notice>}
        </section>

        <section className="card">
          <div className="card-title">AI가 이렇게 판단했어요</div>
          <p className="card-sub" style={{ marginBottom: 20 }}>AI가 많이 참고하는 정보와 이 매물의 값</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {factors.map(([name, pct], i) => (
              <div key={name}>
                <div className="factor-top"><span><b>{name}</b> <span style={{ color: "var(--muted)" }}>· {valOf[name] ?? "—"}</span></span><span className="pct">{pct}%</span></div>
                <div className="meter"><div style={{ width: grow ? `${(pct / topImp) * 100}%` : 0, transitionDelay: `${200 + i * 90}ms` }} /></div>
              </div>
            ))}
          </div>
          {know && unknown && (
            <div className="notice" style={{ marginTop: 22 }}>
              {r.know_build_year
                ? <>준공년도를 넣어 더 정확하게 계산했어요. 평균 오차가 <b>{unknown.toFixed(2)} → {know.toFixed(2)}만 원</b>으로 줄어요.</>
                : <>준공년도를 넣으면 평균 오차가 <b>{unknown.toFixed(2)} → {know.toFixed(2)}만 원</b>으로 줄어요. 직방 더보기의 '준공'을 보세요.</>}
            </div>
          )}
        </section>
      </div>

      <Convert input={input} />
      <Checklist />
      <p className="small" style={{ marginTop: 24 }}>관리비는 실거래 데이터에 없어서 반영되지 않았어요. 이 결과는 참고용이며 실제 계약 전 현장 확인이 필요합니다.</p>
    </>
  );
}

// 보증금을 바꾸면 월세는? — 슬라이더 (AI가 아니라 한국부동산원 전환율 공식)
function Convert({ input }) {
  const top = Math.max(3000, Math.ceil((input.deposit + 2000) / 500) * 500);
  const [dep, setDep] = useState(Math.min(top, input.deposit + 1000));
  const [c, setC] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (dep === input.deposit) { setC(null); return undefined; }
    const t = setTimeout(() => {
      api.convert({ kind: input.kind, rent: input.rent, deposit: input.deposit, new_deposit: dep })
        .then((x) => { setC(x); setErr(""); }).catch((e) => setErr(e.message));
    }, 150);
    return () => clearTimeout(t);
  }, [dep, input]);
  const diff = dep - input.deposit;
  const sgn = (n) => `${n > 0 ? "+" : ""}${n.toFixed(1)}`;
  return (
    <section className="card" style={{ marginTop: 16 }}>
      <div className="conv-head">
        <div><div className="card-title">보증금을 바꾸면 월세는?</div><p className="card-sub">슬라이더를 움직여 보세요. AI 진단과 별개인 공식 계산이에요.</p></div>
        <div className="conv-v">{dep.toLocaleString()}<small>만 원</small></div>
      </div>
      <input type="range" min="0" max={top} step="100" value={dep} onChange={(e) => setDep(Number(e.target.value))} aria-label="바꿀 보증금" style={{ margin: "20px 0 4px" }} />
      <div className="conv-axis"><span>0</span><span>지금 {input.deposit.toLocaleString()} · {diff === 0 ? "차이 없음" : `${diff > 0 ? "+" : "−"}${Math.abs(diff).toLocaleString()}`}</span><span>{top.toLocaleString()}</span></div>
      {err && <Notice kind="warn">{err}</Notice>}
      {diff === 0 ? <p className="sub" style={{ marginTop: 16 }}>지금 보증금과 같아요. 슬라이더를 움직여 보세요.</p> : c && (
        <>
          <div className="conv-boxes">
            <div className="conv-box main"><div className="l">시장 전환율 {c.market_rate.toFixed(1)}% 기준 (한국부동산원)</div>
              <div className="conv-v">{c.market_rent.toFixed(1)}<small>만 원</small></div><div className="d">지금보다 {sgn(c.market_rent - input.rent)}만 원</div></div>
            <div className="conv-box"><div className="l">법정 상한 {c.legal_rate.toFixed(1)}% (참고)</div>
              <div className="conv-v">{c.legal_rent.toFixed(1)}<small>만 원</small></div><div className="d">지금보다 {sgn(c.legal_rent - input.rent)}만 원</div></div>
          </div>
          <p className="small" style={{ marginTop: 12 }}>
            월세 = 지금 월세 − 보증금 차이 × 전환율 ÷ 12 · 시장 전환율: {c.source} ({c.base_month}) ·
            법정 상한: 연 10%와 기준금리({c.base_rate.toFixed(2)}%)+2%p 중 낮은 값 — 계약 기간 중 전환에 적용되는 상한이라 새 계약 시세와는 달라요.
          </p>
          {c.small_diff && <Notice>보증금 차이가 1,000만 원보다 작으면, 실제 거래에서는 월세가 거의 안 바뀌는 경우가 많았어요(같은 건물 거래 비교).</Notice>}
          {diff > 0 && <Notice>보증금을 올리면 월세는 줄지만, 돌려받아야 할 돈도 커져요. 등기부등본의 근저당 등을 꼭 확인하세요.</Notice>}
        </>
      )}
    </section>
  );
}

export { EMPTY };
