"""
카카오 지도 REST API (주소 → 좌표, 학교 찾기, 도보 경로) — 서버에서만 부른다.

- REST API 키는 저장소 맨 위 .env 의 KAKAO_REST_KEY (GitHub에 올리지 않음, 화면 코드에 넣지 않음)
- 키가 없으면 enabled() 가 False → 화면은 지도·도보 시간 없이 동작한다.
- 도보 경로는 무료 쿼터가 하루 1,000건이라, 같은 (매물 주소, 학교) 결과는 메모리에 저장해 다시 묻지 않는다.

공식 문서: https://developers.kakao.com/docs/latest/ko/kakaomap/rest-api
"""
import json
import os
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://dapi.kakao.com"
TIMEOUT = 8

# 학교: 이름으로 카카오 키워드 검색해서 좌표를 얻는다 (좌표를 손으로 적지 않음)
SCHOOLS = {
    "inhatc": {"name": "인하공업전문대학", "query": "인하공업전문대학"},
    "inha": {"name": "인하대학교", "query": "인하대학교"},
}

_cache = {"geo": {}, "walk": {}, "school": {}}


def _load_env():
    """python-dotenv 없이 .env 의 KEY=VALUE 줄만 읽는다 (이미 환경변수가 있으면 그걸 씀)."""
    p = ROOT / ".env"
    if not p.exists():
        return
    for line in p.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


_load_env()


def key():
    k = os.environ.get("KAKAO_REST_KEY", "").strip()
    return "" if k.startswith("여기에") else k


def enabled():
    return bool(key())


class KakaoError(Exception):
    pass


def _get(path, params):
    url = f"{BASE}{path}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"Authorization": f"KakaoAK {key()}"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "ignore")[:200]
        if e.code in (401, 403):
            raise KakaoError(f"카카오 키 또는 권한 문제({e.code}). 앱의 [카카오맵] 사용 설정이 ON인지, REST API 키가 맞는지 확인하세요. {body}")
        if e.code == 429:
            raise KakaoError("카카오 API 하루 사용량을 넘었어요. 내일 다시 시도하세요.")
        raise KakaoError(f"카카오 API 오류({e.code}): {body}")
    except urllib.error.URLError as e:
        raise KakaoError(f"카카오 서버에 연결하지 못했어요: {e.reason}")


def geocode(address):
    """'인천 미추홀구 용현동 83-13' → {'x': 경도, 'y': 위도, 'address': 정리된 주소} 또는 None"""
    if address in _cache["geo"]:
        return _cache["geo"][address]
    d = _get("/v2/local/search/address.json", {"query": address, "size": 1})
    docs = d.get("documents") or []
    out = None
    if docs:
        doc = docs[0]
        out = {"x": float(doc["x"]), "y": float(doc["y"]), "address": doc.get("address_name", address)}
    _cache["geo"][address] = out
    return out


def school(school_id):
    """학교 좌표 (키워드 검색 첫 결과). 캠퍼스 대표 지점이라 정문과 다를 수 있다."""
    if school_id not in SCHOOLS:
        raise KakaoError(f"알 수 없는 학교: {school_id}")
    if school_id in _cache["school"]:
        return _cache["school"][school_id]
    s = SCHOOLS[school_id]
    d = _get("/v2/local/search/keyword.json", {"query": s["query"], "size": 1})
    docs = d.get("documents") or []
    if not docs:
        raise KakaoError(f"{s['name']} 위치를 찾지 못했어요.")
    doc = docs[0]
    out = {"id": school_id, "name": s["name"], "x": float(doc["x"]), "y": float(doc["y"]),
           "place": doc.get("place_name", s["name"])}
    _cache["school"][school_id] = out
    return out


def walk(start, end):
    """도보 경로: 거리(m), 시간(초), 경로선 [[x, y], ...]"""
    k = (round(start["x"], 6), round(start["y"], 6), round(end["x"], 6), round(end["y"], 6))
    if k in _cache["walk"]:
        return _cache["walk"][k]
    d = _get("/v2/routing/walk", {"start_x": start["x"], "start_y": start["y"],
                                  "end_x": end["x"], "end_y": end["y"]})
    if d.get("status") != "OK" or "route" not in d:
        raise KakaoError(f"도보 경로를 찾지 못했어요 ({d.get('status', '응답 없음')}).")
    route = d["route"]
    path = []
    for leg in route.get("legs", []):
        for step in leg.get("steps", []):
            path += step.get("path", {}).get("points", [])
    out = {"distance_m": int(route["properties"]["totalDistance"]),
           "time_s": int(route["properties"]["totalTime"]), "path": path}
    _cache["walk"][k] = out
    return out


def listing_address(dong, jibun):
    """매물 주소 문자열. 데이터가 인천 미추홀구뿐이라 구까지 붙인다."""
    return f"인천 미추홀구 {dong} {jibun}".strip()
