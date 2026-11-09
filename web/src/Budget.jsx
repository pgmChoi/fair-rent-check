// 탭 3. 예산으로 찾기 (디자인 v2) — 슬라이더를 움직이면 바로 다시 계산
import { useEffect, useState } from "react";
import { api } from "./api.js";
import { Chips, Notice, useGrow } from "./parts.jsx";

export default function Budget({ meta }) {
  const [dep, setDep] = useState(300);
  const [rent, setRent] = useState(35);
  const [minArea, setMinArea] = useState(0);
  const [kinds, setKinds] = useState(meta.kinds);
  const [res, setRes] = useState(null);
  const [err, setErr] = useState("");
  const grow = useGrow();

  useEffect(() => {
    if (!kinds.length) { setRes(null); setErr("주택 유형을 하나 이상 골라 주세요."); return undefined; }
    const t = setTimeout(() => {
      api.recommend({ max_deposit: dep, max_rent: rent, min_area: minArea, kinds })
        .then((x) => { setRes(x); setErr(""); }).catch((e) => setErr(e.message));
    }, 200);
    return () => clearTimeout(t);
  }, [dep, rent, minArea, kinds]);

  const sliders = [
    ["보증금 최대", dep, setDep, 0, 3000, 50, "만 원"],
    ["월세 최대 (관리비 제외)", rent, setRent, 10, 80, 1, "만 원"],
    ["최소 면적", minArea, setMinArea, 0, 30, 1, "㎡"],
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">BUDGET</div>
          <h1 className="page-title">예산으로 동네 찾기</h1>
          <p className="page-sub">최근 1년 실제 계약에서 그 예산으로 구하기 쉬웠던 동·유형·면적을 찾아 드려요.</p>
        </div>
      </div>
      <section className="card">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 24 }}>
          {sliders.map(([label, v, setV, min, max, step, unit]) => (
            <label key={label} className="slider-l">
              <span className="slider-top"><span className="label" style={{ margin: 0 }}>{label}</span><span className="v">{v === 0 && unit === "㎡" ? "상관없음" : v.toLocaleString()}{!(v === 0 && unit === "㎡") && <small>{unit}</small>}</span></span>
              <input type="range" min={min} max={max} step={step} value={v} onChange={(e) => setV(Number(e.target.value))} aria-label={label} />
            </label>
          ))}
        </div>
        <div className="label" style={{ marginTop: 18 }}>주택 유형</div>
        <Chips items={meta.kinds} value={kinds} multi onPick={(k) => setKinds(kinds.includes(k) ? kinds.filter((q) => q !== k) : [...kinds, k])} />
      </section>

      <div style={{ marginTop: 36 }}>
        <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-.03em" }}>보증금 {dep.toLocaleString()} · 월세 {rent}만 원으로 구하기 쉬운 곳</div>
        {res && <p className="card-sub" style={{ marginBottom: 16 }}>최근 1년({res.period}) 실제 계약 중 보증금이 예산 이하인 {res.n_pool.toLocaleString()}건 기준 · 계약 10건 이상인 조합만</p>}
        {err && <Notice kind="warn">{err}</Notice>}
        {res && (res.rows.length ? (
          <>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {res.rows.map((r, i) => {
                const ratio = Math.round(r["예산 안 비율"]);
                return (
                  <div key={`${r.동}${r.유형}${r.면적}`} className="rec-row">
                    <span className={`rank ${i === 0 ? "first" : ""}`}>{i + 1}</span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700 }}>{r.동} · {r.유형}</div>
                      <div className="meta" style={{ fontSize: 13, color: "var(--muted)" }}>{r.면적} · 중앙값 {Math.round(r["월세 중앙값"])}만 원{r["건축년도 중앙값"] ? ` · ${Math.round(r["건축년도 중앙값"])}년` : ""}</div>
                    </div>
                    <div>
                      <div className="meter accent"><div style={{ width: grow ? `${ratio}%` : 0, transitionDelay: `${i * 80}ms` }} /></div>
                      <div className="small mono" style={{ marginTop: 5 }}>예산 안 {r["예산 안 계약"]}/{r.계약수}건</div>
                    </div>
                    <span className="ratio">{ratio}<small>%</small></span>
                  </div>
                );
              })}
            </div>
            <div className="notice" style={{ marginTop: 16 }}>
              <b>실제 매물이 아니라 시세 기준 추천이에요.</b> 과거로 확인해 보니 다음 6개월에는 평균 약 15%p 낮게 나왔어요(월세 상승 중).
              그래도 추천 조합은 같은 예산 전체 평균보다 예산 안 계약이 많았어요(64% vs 45%).
            </div>
          </>
        ) : <Notice kind="warn">이 예산으로 최근 1년에 계약된 조합이 없어요. 월세나 보증금 상한을 조금 올려 보세요.</Notice>)}
      </div>
    </>
  );
}
