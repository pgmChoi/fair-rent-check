// 탭 4. 예측 성적표 (디자인 v2) — 시간 순서로 나눈 시험 결과, 방법별 오차, 중요도, 정제 과정, 한계
import { useGrow } from "./parts.jsx";

const OURS = "LightGBM (건축년도 앎)";

export default function Score({ score: s }) {
  const grow = useGrow();
  if (!s) return <div className="loading">성적표를 불러오는 중...</div>;
  const ours = s.rows.find((r) => r.방법 === OURS);
  const base = s.rows.find((r) => r.방법.includes("기준선"));
  const cut = Math.round(((base["평균 오차(만원)"] - ours["평균 오차(만원)"]) / base["평균 오차(만원)"]) * 100);
  const worst = Math.max(...s.rows.map((r) => r["평균 오차(만원)"]));
  const top = Math.max(...s.importance.map((i) => i.중요도));
  const funnelTop = s.funnel[0][1];
  const kpis = [
    ["평균 오차", ours["평균 오차(만원)"].toFixed(2), "만 원", `기준선(${base["평균 오차(만원)"].toFixed(2)}만 원)보다 ${cut}% 작아요`, true],
    ["±5만 원 이내", ours["±5만원 이내(%)"], "%", "실제와 5만 원 안쪽으로 맞은 비율"],
    ["범위 적중", ours["범위 적중(%)"], "%", "목표 약 50% (계약 절반이 들어오는 범위)"],
    ["시험 계약", ours.시험건수.toLocaleString(), "건", "학습에 쓰지 않은 최근 계약"],
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">MODEL REPORT</div>
          <h1 className="page-title">예측이 실제와 얼마나 맞았나</h1>
          <p className="page-sub">{s.period} · 과거 거래로만 학습하고 이후 계약으로 시험했어요. 데이터가 갱신되면 시험 기간도 가장 최근 6개월로 바뀌어요.</p>
        </div>
      </div>
      <div className="kpis">
        {kpis.map(([l, v, u, d, main]) => (
          <div key={l} className={`kpi ${main ? "main" : ""}`}>
            <div className="l">{l}</div>
            <div className="v">{v}<small>{u}</small></div>
            <div className="d">{d}</div>
          </div>
        ))}
      </div>

      <section className="card" style={{ marginTop: 16 }}>
        <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline", marginBottom: 18 }}>
          <span className="card-title">평균 오차 비교</span><span className="small mono">낮을수록 좋음 · 만 원</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {s.rows.map((r, i) => {
            const mine = r.방법.startsWith("LightGBM");
            return (
              <div key={r.방법} className="mrow">
                <span style={{ fontWeight: mine ? 700 : 400 }}>{r.방법}</span>
                <div className="meter lg"><div style={{ width: grow ? `${(r["평균 오차(만원)"] / worst) * 100}%` : 0, background: mine ? "var(--accent)" : "#d3d6de", transitionDelay: `${i * 100}ms` }} /></div>
                <span className="v" style={{ fontWeight: mine ? 700 : 400 }}>{r["평균 오차(만원)"].toFixed(2)}</span>
              </div>
            );
          })}
        </div>
        <div className="tbl-wrap" style={{ marginTop: 18 }}>
          <table className="t">
            <thead><tr><th>방법</th><th className="r">시험 건수</th><th className="r">±5만 원 이내 (%)</th><th className="r">범위 적중 (%)</th></tr></thead>
            <tbody>{s.rows.map((r) => (
              <tr key={r.방법} className={r.방법.startsWith("LightGBM") ? "ours" : ""}><td>{r.방법}</td><td className="r">{r.시험건수.toLocaleString()}</td><td className="r">{r["±5만원 이내(%)"]}</td><td className="r">{r["범위 적중(%)"]}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <div className="card-title">건축물대장 정보를 더하면 (연립다세대)</div>
        <p className="card-sub">지번으로 건물을 찾으면 층수·승강기·세대수 등을 함께 넣어 예측해요. 같은 시험 계약끼리 비교했어요.</p>
        <div className="tbl-wrap">
          <table className="t">
            <thead><tr><th>방법</th><th className="r">시험 건수</th><th className="r">평균 오차 (만 원)</th><th className="r">±5만 원 이내 (%)</th><th className="r">범위 적중 (%)</th></tr></thead>
            <tbody>{s.building_rows.map((r) => (
              <tr key={r.방법} className={r.방법.includes("건물") ? "ours" : ""}><td>{r.방법}</td><td className="r">{r.시험건수}</td><td className="r">{r["평균 오차(만원)"]}</td><td className="r">{r["±5만원 이내(%)"]}</td><td className="r">{r["범위 적중(%)"]}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </section>

      <div className="grid2" style={{ marginTop: 16 }}>
        <section className="card">
          <div className="card-title" style={{ marginBottom: 18 }}>AI가 많이 참고한 정보</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {s.importance.map((it, i) => (
              <div key={it.정보} className="irow"><span>{it.정보}</span>
                <div className="meter"><div style={{ width: grow ? `${(it.중요도 / top) * 100}%` : 0, transitionDelay: `${i * 70}ms` }} /></div>
                <span className="v">{it.중요도}</span></div>
            ))}
          </div>
        </section>
        <section className="card">
          <div className="card-title" style={{ marginBottom: 18 }}>데이터 정제 과정</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {s.funnel.map(([step, n], i) => (
              <div key={step} className="irow" style={{ gridTemplateColumns: "120px minmax(0,1fr) 56px" }}><span>{step}</span>
                <div className="meter accent"><div style={{ width: grow ? `${(n / funnelTop) * 100}%` : 0, transitionDelay: `${i * 70}ms` }} /></div>
                <span className="v">{n.toLocaleString()}</span></div>
            ))}
          </div>
        </section>
      </div>

      <section className="card" style={{ marginTop: 16 }}>
        <div className="card-title" style={{ marginBottom: 12 }}>알고 쓰세요</div>
        <ul className="list">
          <li>관리비·옵션·역까지 거리는 실거래 데이터에 없어 반영되지 않아요.</li>
          <li>단독다가구는 실거래 데이터에 층과 지번이 없어요 (붙여넣은 지번은 지도·도보 시간에만 써요).</li>
          <li>보증금 6천만 원 이하이면서 월세 30만 원 이하인 계약은 신고 의무가 없어 일부만 들어 있어요.</li>
          <li>최근 1~2개월 계약은 신고 지연으로 덜 반영되어 있을 수 있어요.</li>
          <li>보증금 조정 계산은 AI 모델이 아니라 한국부동산원 전환율 공식으로 해요.</li>
          <li>학교까지 도보 시간은 카카오 도보 경로 기준이고, 학교 위치는 캠퍼스 대표 지점이에요.</li>
        </ul>
      </section>
    </>
  );
}
