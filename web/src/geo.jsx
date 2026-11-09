// 지도·학교까지 도보 시간 — 카카오맵(JavaScript 키, web/.env.local) + 서버 /api/geo/walk(REST 키는 서버에만)
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "./api.js";
import { Notice } from "./parts.jsx";

const JS_KEY = import.meta.env.VITE_KAKAO_JS_KEY || "";
let sdkPromise = null;

// 카카오맵 SDK를 한 번만 불러온다 (autoload=false → kakao.maps.load로 준비 완료 대기)
function loadKakao() {
  if (!JS_KEY) return Promise.reject(new Error("no-key"));
  if (window.kakao?.maps?.LatLng) return Promise.resolve(window.kakao);
  if (!sdkPromise) {
    sdkPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${JS_KEY}&autoload=false`;
      s.onload = () => window.kakao.maps.load(() => resolve(window.kakao));
      s.onerror = () => { sdkPromise = null; reject(new Error("load-fail")); };
      document.head.appendChild(s);
    });
  }
  return sdkPromise;
}

// 같은 (동, 지번, 학교)는 화면에서도 한 번만 묻는다
const walkCache = new Map();
export function fetchWalk(dong, jibun, school) {
  const k = `${dong}|${jibun}|${school}`;
  if (!walkCache.has(k)) {
    walkCache.set(k, api.walk({ dong, jibun, school }).catch((e) => { walkCache.delete(k); throw e; }));
  }
  return walkCache.get(k);
}

export const minutes = (s) => Math.max(1, Math.round(s / 60));
export const meters = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)}km` : `${m}m`);

// 학교 고르기 (지도 기능이 켜져 있을 때만 보임) — 머리(헤더) 오른쪽 작은 전환 버튼
export function SchoolPicker({ geo, school, setSchool }) {
  if (!geo?.enabled) return null;
  const short = { inhatc: "인하공전", inha: "인하대" };
  return (
    <div className="school-seg">
      <span>기준 학교</span>
      <div className="seg" role="radiogroup" aria-label="기준 학교">
        {geo.schools.map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={school === s.id} title={s.name}
            className={school === s.id ? "on" : ""} onClick={() => setSchool(s.id)}>{short[s.id] || s.name}</button>
        ))}
      </div>
    </div>
  );
}

// 매물 → 학교 도보 정보를 가져오는 훅
export function useWalk(geo, addr, school) {
  const [state, setState] = useState({ status: "idle" });
  const dong = addr?.dong, jibun = addr?.jibun;
  useEffect(() => {
    if (!geo?.enabled || !dong || !jibun) { setState({ status: "idle" }); return; }
    let alive = true;
    setState({ status: "loading" });
    fetchWalk(dong, jibun, school)
      .then((w) => alive && setState({ status: "ok", w }))
      .catch((e) => alive && setState({ status: "error", msg: e.message }));
    return () => { alive = false; };
  }, [geo?.enabled, dong, jibun, school]);
  return state;
}

// 한 줄 요약: "인하공업전문대학까지 걸어서 약 12분 · 850m"
export function WalkLine({ geo, addr, school, compact = false }) {
  const st = useWalk(geo, addr, school);
  if (!geo?.enabled) return null;
  if (!addr?.jibun) return <span className="walk muted">{compact ? "지번 없음 · 도보 시간 모름" : "지번을 넣으면 학교까지 도보 시간과 지도를 보여 드려요."}</span>;
  if (st.status === "loading" || st.status === "idle") return <span className="walk muted">도보 시간 계산 중…</span>;
  if (st.status === "error") return <span className="walk muted">도보 시간: {st.msg}</span>;
  const { w } = st;
  return <span className="walk">{w.school.name}까지 걸어서 <b>약 {minutes(w.time_s)}분</b> · {meters(w.distance_m)}</span>;
}

// 지도: 매물·학교 표시 + 도보 경로선
export function MapView({ w, height = 480 }) {
  const el = useRef(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!w) return;
    let alive = true;
    loadKakao().then((kakao) => {
      if (!alive || !el.current) return;
      const M = kakao.maps;
      const L = (x, y) => new M.LatLng(y, x);
      const home = L(w.listing.x, w.listing.y), sch = L(w.school.x, w.school.y);
      const map = new M.Map(el.current, { center: home, level: 4 });
      new M.Marker({ map, position: home, title: "매물" });
      new M.Marker({ map, position: sch, title: w.school.name });
      const tag = (pos, text, cls) => new M.CustomOverlay({ map, position: pos, yAnchor: 2.6,
        content: `<div class="map-tag ${cls}">${text}</div>` });
      tag(home, "매물", "home");
      tag(sch, w.school.name, "school");
      if (w.path?.length) {
        new M.Polyline({ map, path: w.path.map(([x, y]) => L(x, y)), strokeWeight: 5,
          strokeColor: "#1c64d6", strokeOpacity: 0.85, strokeStyle: "solid" });
      }
      const b = new M.LatLngBounds();
      [home, sch, ...(w.path || []).map(([x, y]) => L(x, y))].forEach((p) => b.extend(p));
      map.setBounds(b);
    }).catch((e) => alive && setErr(e.message === "no-key"
      ? "지도 키(VITE_KAKAO_JS_KEY)가 없어서 지도는 표시하지 못했어요. 도보 시간은 위에 있어요."
      : `카카오맵을 불러오지 못했어요. 카카오 앱 [플랫폼 키] → JavaScript 키 → JavaScript SDK 도메인에 지금 주소 ${window.location.origin} 가 정확히 등록돼 있는지 확인해 주세요. (F12 → Console 탭의 빨간 에러도 확인)`));
    return () => { alive = false; };
  }, [w]);
  if (err) return <Notice kind="warn">{err}</Notice>;
  return <div ref={el} className="map" style={{ height }} role="img"
    aria-label={`지도: 매물에서 ${w?.school?.name}까지 도보 경로`} />;
}

// 진단 결과 아래 "학교까지" 카드 (도보 요약 + 큰 지도)
export function SchoolSection({ geo, addr, school }) {
  const st = useWalk(geo, addr, school);
  if (!geo?.enabled) return null;
  return (
    <section className="card" style={{ marginTop: 16 }}>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
        <div>
          <div className="card-title">학교까지 얼마나 걸릴까?</div>
          <p className="card-sub">카카오 도보 경로 기준 · 학교 위치는 캠퍼스 대표 지점이라 정문까지 시간과 다를 수 있어요.</p>
        </div>
        {st.status === "ok" && <div className="walk-big">약 {minutes(st.w.time_s)}분 <small>· {meters(st.w.distance_m)} · {st.w.school.name}</small></div>}
      </div>
      {st.status !== "ok" && <p className="sub" style={{ marginBottom: 0 }}><WalkLine geo={geo} addr={addr} school={school} /></p>}
      {st.status === "ok" && <MapView w={st.w} height={Math.round(Math.min(520, Math.max(320, window.innerHeight * 0.6)))} />}
    </section>
  );
}

// 지도 팝업 (비교함의 '지도로 보기')
// 화면 전체 기준 가운데에 띄우려고 document.body 아래로 그린다(portal).
// (탭 전환 애니메이션의 transform·filter가 있는 부모 안에 있으면 position:fixed가 그 부모 기준이 되어 위쪽 상자 안에 갇혀 보였음)
export function MapModal({ geo, item, school, onClose }) {
  const st = useWalk(geo, item?.addr, school);
  useEffect(() => {
    const f = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", f);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";           // 팝업이 떠 있는 동안 뒤 화면 스크롤 막기
    return () => { window.removeEventListener("keydown", f); document.body.style.overflow = prev; };
  }, [onClose]);
  if (!item) return null;
  const h = Math.round(Math.min(720, Math.max(360, window.innerHeight * 0.68)));
  return createPortal(
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="지도로 보기" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <div className="card-title">{item.input.dong} · {item.input.kind} · {item.input.area}㎡ {item.addr?.jibun && `(${item.addr.jibun})`}</div>
            <p className="card-sub" style={{ marginTop: 4 }}><WalkLine geo={geo} addr={item.addr} school={school} /></p>
          </div>
          <button type="button" className="btn ghost small" onClick={onClose}>닫기</button>
        </div>
        {st.status === "ok" && <MapView w={st.w} height={h} />}
      </div>
    </div>,
    document.body,
  );
}
