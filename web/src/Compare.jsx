// 탭 2. 북마크 비교 (디자인 v2) — 담은 매물 카드 + 두 개를 골라 나란히 비교(피파 선수 비교처럼) + 지도로 보기
import { useEffect, useState } from "react";
import { api } from "./api.js";
import { Badge, Notice, SIG, positionText } from "./parts.jsx";
import { MapModal, WalkLine, fetchWalk, meters, minutes } from "./geo.jsx";

// 발표·시연용 예시 매물 (가격·면적 등은 예시 값, 주소는 지도 표시용 실제 지번). 진단 결과는 지금 모델로 계산해서 담는다.
const EXAMPLES = [
  { input: { dong: "용현동", kind: "단독다가구", area: 23.14, deposit: 300, rent: 52, floor: 3, build_year: 2002, jibun: null },
    addr: { dong: "용현동", jibun: "83-13" }, extra: { 관리비: 5, 엘리베이터: "없음", 주차: "불가능" } },
  { input: { dong: "용현동", kind: "연립다세대", area: 19.8, deposit: 500, rent: 40, floor: 3, build_year: 2015, jibun: "80-46" },
    addr: { dong: "용현동", jibun: "80-46" }, extra: { 관리비: 7, 엘리베이터: "없음", 주차: "가능" } },
  { input: { dong: "용현동", kind: "연립다세대", area: 18.5, deposit: 1000, rent: 38, floor: 4, build_year: 2023, jibun: "557-3" },
    addr: { dong: "용현동", jibun: "557-3" }, extra: { 관리비: 8, 엘리베이터: "있음", 주차: "가능" } },
];

const SORTS = {
  gap: { label: "시세 대비 싼 순", key: (b) => b.input.rent - b.r.mid },
  total: { label: "월 부담 낮은 순", key: (b) => b.input.rent + (b.extra.관리비 ?? 0) },
  deposit: { label: "보증금 낮은 순", key: (b) => b.input.deposit },
  recent: { label: "최근 담은 순", key: (b) => -new Date(b.savedAt).getTime() },
};

export default function Compare({ bookmarks, onOpen, geo, school }) {
  const [sort, setSort] = useState("gap");
  const [picked, setPicked] = useState([]);       // 나란히 비교할 두 개의 id (고른 순서)
  const [mapItem, setMapItem] = useState(null);
  const [exBusy, setExBusy] = useState(false);
  const [exErr, setExErr] = useState("");
  const addExamples = async () => {
    setExBusy(true); setExErr("");
    try {
      for (const ex of EXAMPLES) {
        const r = await api.diagnose(ex.input);
        bookmarks.add({ ...ex, extra: { ...ex.extra, 예시: true }, memo: "예시 데이터",
          r: { signal: r.signal, lo: r.lo, mid: r.mid, hi: r.hi, bait: r.bait, n: r.n, pct: r.pct } });
      }
    } catch (e) { setExErr(e.message); } finally { setExBusy(false); }
  };
  const hasExamples = bookmarks.items.some((b) => b.extra?.예시);
  const items = [...bookmarks.items].sort((a, b) => SORTS[sort].key(a) - SORTS[sort].key(b));
  const ids = new Set(items.map((b) => b.id));
  const sel = picked.filter((id) => ids.has(id));  // 빼기로 사라진 매물은 선택에서도 제외

  const head = (
    <div className="page-head">
      <div>
        <div className="eyebrow">COMPARE</div>
        <h1 className="page-title">담은 매물 {items.length}개</h1>
        <p className="page-sub">조건이 다 달라서 월세 금액보다 <b style={{ color: "var(--ink)" }}>AI 예상 중앙값과의 차이</b>로 비교하는 게 공정해요. <b style={{ color: "var(--ink)" }}>두 개를 체크</b>하면 나란히 비교해요.</p>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-end" }}>
        <button type="button" className="btn ghost small" disabled={exBusy}
          onClick={hasExamples ? () => bookmarks.items.filter((b) => b.extra?.예시).forEach((b) => bookmarks.remove(b.id)) : addExamples}>
          {exBusy ? "예시 담는 중…" : hasExamples ? "예시 매물 빼기" : "+ 예시 매물 3개 담기"}
        </button>
        {items.length > 0 && (
          <div className="seg" role="radiogroup" aria-label="정렬">
            {Object.entries(SORTS).map(([k, v]) => <button key={k} type="button" role="radio" aria-checked={sort === k} className={sort === k ? "on" : ""} onClick={() => setSort(k)}>{v.label}</button>)}
          </div>
        )}
      </div>
    </div>
  );

  if (!items.length) {
    return (
      <>
        {head}
        {exErr && <Notice kind="warn">{exErr}</Notice>}
        <div className="empty"><b>아직 담은 매물이 없어요.</b><br />진단하기에서 결과를 본 뒤 <b>☆ 북마크에 담기</b>를 누르면 여기서 나란히 비교할 수 있어요.</div>
      </>
    );
  }

  const toggle = (id) => setPicked((p) => {
    const cur = p.filter((x) => ids.has(x));
    if (cur.includes(id)) return cur.filter((x) => x !== id);
    return cur.length >= 2 ? [cur[1], id] : [...cur, id];   // 세 번째를 고르면 가장 먼저 고른 것이 빠짐
  });

  // 미끼매물 의심은 '가장 좋은 조건'에서 뺀다
  const candidates = items.filter((b) => !b.r.bait);
  const best = candidates.length > 1
    ? candidates.reduce((a, b) => (b.input.rent - b.r.mid < a.input.rent - a.r.mid ? b : a)).id : null;
  const lo = Math.min(...items.map((b) => Math.min(b.r.lo, b.input.rent))) - 5;
  const hi = Math.max(...items.map((b) => Math.max(b.r.hi, b.input.rent))) + 5;
  const x = (v) => `${((v - lo) / (hi - lo)) * 100}%`;
  const pair = sel.length === 2 ? sel.map((id) => items.find((b) => b.id === id)) : null;

  return (
    <>
      {head}
      {exErr && <Notice kind="warn">{exErr}</Notice>}
      {pair ? <Duel a={pair[0]} b={pair[1]} geo={geo} school={school} onClear={() => setPicked([])} onMap={setMapItem} />
        : <p className="duel-hint">{sel.length === 1 ? "하나 더 체크하면 나란히 비교해요." : "비교할 매물 두 개를 체크해 주세요."}</p>}

      <div className="cmp-grid">
        {items.map((b) => {
          const gap = b.input.rent - b.r.mid;
          const fee = b.extra.관리비;
          const on = sel.includes(b.id);
          const info = [b.input.build_year && `${b.input.build_year}년`, b.input.floor && `${b.input.floor}층`,
            b.extra.엘리베이터 && `엘리베이터 ${b.extra.엘리베이터}`, b.extra.주차 && `주차 ${b.extra.주차}`,
            b.extra.입주가능일 && `입주 ${b.extra.입주가능일}`].filter(Boolean).join(" · ");
          return (
            <div key={b.id} className={`bcard ${b.id === best ? "best" : ""} ${on ? "picked" : ""}`}>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <div className="row" style={{ gap: 6 }}>
                  <Badge signal={b.r.signal} small />
                  {b.id === best && <span className="pill-dark">시세 대비 최고</span>}
                  {b.extra?.예시 && <span className="pill-ex">예시</span>}
                </div>
                <label className="pick">
                  <input type="checkbox" checked={on} onChange={() => toggle(b.id)} />
                  {on ? `비교 ${sel.indexOf(b.id) + 1}` : "비교"}
                </label>
              </div>
              <h3>{b.input.dong} · {b.input.kind} · {b.input.area}㎡</h3>
              <div className="meta">{info || "추가 정보 없음"}{b.extra.등록번호 && ` · 등록번호 ${b.extra.등록번호}`}</div>
              <div className="row" style={{ alignItems: "baseline", gap: 10, marginTop: 14 }}>
                <span className="money">{b.input.deposit.toLocaleString()}/{b.input.rent}</span>
                <span className="meta">{fee === undefined ? "관리비 모름" : `관리비 ${fee} · 월 ${b.input.rent + fee}만 원`}</span>
              </div>
              <div className="mini-bar">
                <div className="track" />
                <div className="band" style={{ left: x(b.r.lo), width: `calc(${x(b.r.hi)} - ${x(b.r.lo)})` }} />
                <div className="dot" style={{ left: x(b.input.rent), background: SIG[b.r.signal].fg }} />
              </div>
              <div className="meta" style={{ marginTop: 6 }}>
                AI 범위 {b.r.lo}~{b.r.hi}만 원 · 중앙값보다 <b style={{ color: "var(--ink)" }}>{gap === 0 ? "같음" : `${Math.abs(gap)}만 원 ${gap < 0 ? "쌈" : "비쌈"}`}</b> · {positionText(b.r.pct)}
              </div>
              {geo?.enabled && <div className="meta" style={{ marginTop: 6 }}><WalkLine geo={geo} addr={b.addr} school={school} compact /></div>}
              {b.r.bait && <Notice kind="amber">미끼매물 의심 — 방이 실제로 있는지 먼저 확인하세요.</Notice>}
              <input className="memo" value={b.memo || ""} placeholder="메모 (예: 역 가까움, 채광 좋음)"
                onChange={(e) => bookmarks.rename(b.id, e.target.value)} aria-label="메모" />
              <div className="actions">
                {geo?.enabled && <button type="button" className="btn small" onClick={() => setMapItem(b)} disabled={!b.addr?.jibun}
                  title={b.addr?.jibun ? "" : "지번이 없어 지도에 표시할 수 없어요"}>지도로 보기</button>}
                <button type="button" className="btn ghost small" onClick={() => onOpen(b)}>다시 진단</button>
                <button type="button" className="btn ghost small" style={{ flex: "none" }} onClick={() => bookmarks.remove(b.id)}>빼기</button>
              </div>
            </div>
          );
        })}
      </div>
      <p className="small" style={{ marginTop: 16, fontSize: 13 }}>북마크는 이 브라우저에만 저장돼요(로그인 없음). 다른 기기나 시크릿 창에서는 보이지 않아요. 최대 30개.</p>
      {mapItem && <MapModal geo={geo} item={mapItem} school={school} onClose={() => setMapItem(null)} />}
    </>
  );
}

// ── 두 매물 나란히 비교 ─────────────────────────────────────────
// 줄마다 더 나은 쪽에 '▲ 더 좋음' (색만으로 구분하지 않음). better: "low" | "high" | null(표시만)
function Duel({ a, b, geo, school, onClear, onMap }) {
  const wa = useWalkTime(geo, a, school), wb = useWalkTime(geo, b, school);
  const fee = (x) => x.extra.관리비;
  const gapText = (x) => { const g = x.input.rent - x.r.mid; return g === 0 ? "중앙값과 같음" : `${Math.abs(g)}만 원 ${g < 0 ? "쌈" : "비쌈"}`; };
  const bait = a.r.bait || b.r.bait;
  const rows = [
    { label: "AI 판정", va: <Badge signal={a.r.signal} small />, vb: <Badge signal={b.r.signal} small /> },
    { label: "시세 대비 (AI 예상 중앙값)", na: a.input.rent - a.r.mid, nb: b.input.rent - b.r.mid, better: bait ? null : "low",
      va: gapText(a), vb: gapText(b), note: bait ? "미끼매물 의심이 있어 우열 표시 안 함" : "" },
    { label: "보증금 / 월세", va: `${a.input.deposit.toLocaleString()} / ${a.input.rent}만 원`, vb: `${b.input.deposit.toLocaleString()} / ${b.input.rent}만 원` },
    { label: "월 부담 (월세 + 관리비)", na: fee(a) === undefined ? null : a.input.rent + fee(a), nb: fee(b) === undefined ? null : b.input.rent + fee(b), better: "low",
      va: fee(a) === undefined ? "관리비 모름" : `${a.input.rent + fee(a)}만 원`, vb: fee(b) === undefined ? "관리비 모름" : `${b.input.rent + fee(b)}만 원` },
  ];
  if (geo?.enabled) {
    rows.push({ label: "학교까지 도보", na: wa?.time_s ?? null, nb: wb?.time_s ?? null, better: "low",
      va: wa ? `약 ${minutes(wa.time_s)}분 · ${meters(wa.distance_m)}` : (a.addr?.jibun ? "계산 중…" : "지번 없음"),
      vb: wb ? `약 ${minutes(wb.time_s)}분 · ${meters(wb.distance_m)}` : (b.addr?.jibun ? "계산 중…" : "지번 없음") });
  }
  rows.push(
    { label: "전용면적", na: a.input.area, nb: b.input.area, better: "high", va: `${a.input.area}㎡`, vb: `${b.input.area}㎡` },
    { label: "준공년도", na: a.input.build_year, nb: b.input.build_year, better: "high", va: a.input.build_year ? `${a.input.build_year}년` : "모름", vb: b.input.build_year ? `${b.input.build_year}년` : "모름" },
    { label: "주택 유형", va: a.input.kind, vb: b.input.kind },
    { label: "층", va: a.input.floor ? `${a.input.floor}층` : "모름", vb: b.input.floor ? `${b.input.floor}층` : "모름" },
    { label: "엘리베이터 / 주차", va: `${a.extra.엘리베이터 ?? "모름"} / ${a.extra.주차 ?? "모름"}`, vb: `${b.extra.엘리베이터 ?? "모름"} / ${b.extra.주차 ?? "모름"}` },
  );
  const winner = (r) => {
    if (!r.better || r.na == null || r.nb == null || r.na === r.nb) return null;
    return (r.better === "low" ? r.na < r.nb : r.na > r.nb) ? "a" : "b";
  };
  const score = rows.reduce((s, r) => { const w = winner(r); if (w) s[w] += 1; return s; }, { a: 0, b: 0 });
  const title = (x) => `${x.input.dong} · ${x.input.kind} · ${x.input.area}㎡`;

  return (
    <section className="duel" aria-label="두 매물 나란히 비교">
      <div className="duel-head">
        <div className="duel-side">
          <span className="duel-no">비교 1</span><b>{title(a)}</b><span className="duel-score">더 좋은 항목 <b>{score.a}</b>개</span>
          {geo?.enabled && <button type="button" className="btn ghost small" disabled={!a.addr?.jibun} onClick={() => onMap(a)}>지도로 보기</button>}
        </div>
        <div className="duel-vs">VS</div>
        <div className="duel-side right">
          <span className="duel-no">비교 2</span><b>{title(b)}</b><span className="duel-score">더 좋은 항목 <b>{score.b}</b>개</span>
          {geo?.enabled && <button type="button" className="btn ghost small" disabled={!b.addr?.jibun} onClick={() => onMap(b)}>지도로 보기</button>}
        </div>
      </div>
      <table className="duel-table">
        <tbody>
          {rows.map((r) => {
            const w = winner(r);
            return (
              <tr key={r.label}>
                <td className={`v ${w === "a" ? "win" : ""}`}>{r.va}{w === "a" && <span className="win-tag">▲ 더 좋음</span>}</td>
                <th>{r.label}{r.note && <small>{r.note}</small>}</th>
                <td className={`v right ${w === "b" ? "win" : ""}`}>{w === "b" && <span className="win-tag">▲ 더 좋음</span>}{r.vb}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {bait && <div style={{ marginTop: 12 }}><Notice kind="amber">미끼매물 의심 매물이 있어요 — 가격만 보고 고르지 말고 방이 실제로 있는지 먼저 확인하세요.</Notice></div>}
      <div className="row" style={{ justifyContent: "space-between", marginTop: 14 }}>
        <span className="small" style={{ fontSize: 13 }}>층·유형·엘리베이터·주차는 사람마다 기준이 달라서 좋고 나쁨을 표시하지 않아요.</span>
        <button type="button" className="btn ghost small" onClick={onClear}>선택 해제</button>
      </div>
    </section>
  );
}

function useWalkTime(geo, item, school) {
  const [w, setW] = useState(null);
  const dong = item.addr?.dong, jibun = item.addr?.jibun;
  useEffect(() => {
    setW(null);
    if (!geo?.enabled || !jibun) return undefined;
    let alive = true;
    fetchWalk(dong, jibun, school).then((x) => alive && setW(x)).catch(() => {});
    return () => { alive = false; };
  }, [geo?.enabled, dong, jibun, school]);
  return w;
}
