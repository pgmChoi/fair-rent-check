"""
전시 영상의 3D 지도 장면에 쓸 지도 데이터를 한 번 받아 저장한다. (전시 영상 제작용, 서비스 코드와 무관)

하는 일
1. 카카오 REST API(이미 쓰고 있는 api/kakao.py 그대로)로 매물·학교 좌표와 도보 경로를 받는다. (호출 3번)
2. OpenStreetMap(Overpass API)에서 그 주변의 건물·도로·공원·운동장·물 모양을 받는다.
3. scripts/map_data/map_data.json 에 저장한다.

실행: 저장소 맨 위 폴더에서  python scripts/fetch_map_data.py   (또는 scripts/fetch_map_data.bat 더블클릭)
"""
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from api import kakao  # noqa: E402

OUT_DIR = ROOT / "scripts" / "map_data"
OVERPASS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]
MARGIN_LAT, MARGIN_LON = 0.0036, 0.0045   # 경로 바깥으로 약 400m
UA = "fair-rent-check-exhibition-video/1.0"


def overpass(bbox):
    s, w, n, e = bbox
    b = f"({s},{w},{n},{e})"
    q = f"""[out:json][timeout:40];
(
  way["building"]{b};
  way["highway"]{b};
  way["leisure"]{b};
  way["landuse"]{b};
  way["natural"="water"]{b};
  way["amenity"~"university|college|school"]{b};
);
out tags geom;"""
    data = urllib.parse.urlencode({"data": q}).encode("utf-8")
    for url in OVERPASS:
        try:
            print(f"  - {url} 시도 중...")
            req = urllib.request.Request(url, data=data, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=50) as r:
                return json.loads(r.read().decode("utf-8")), url
        except Exception as ex:  # 한 곳이 막히면 다음 서버로
            print(f"    실패: {ex}")
    return None, None


KEEP = ("building", "highway", "leisure", "landuse", "amenity")


def osm_api(bbox, depth=0):
    """Overpass가 다 막혔을 때: OpenStreetMap 본 서버의 지도 내려받기(XML). 점이 너무 많으면 4등분해서 다시 받는다."""
    import xml.etree.ElementTree as ET
    s, w, n, e = bbox
    url = f"https://api.openstreetmap.org/api/0.6/map?bbox={w},{s},{e},{n}"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=90) as r:
            root = ET.fromstring(r.read())
    except urllib.error.HTTPError as ex:
        if ex.code in (400, 509) and depth < 2:   # 범위 안에 점이 너무 많음 → 나눠서
            ml, mo = (s + n) / 2, (w + e) / 2
            out = {}
            for part in ([s, w, ml, mo], [s, mo, ml, e], [ml, w, n, mo], [ml, mo, n, e]):
                for el in osm_api(part, depth + 1):
                    out[el["id"]] = el
            return list(out.values())
        raise
    nodes = {nd.get("id"): (float(nd.get("lat")), float(nd.get("lon"))) for nd in root.iter("node")}
    els = []
    for way in root.iter("way"):
        tags = {t.get("k"): t.get("v") for t in way.findall("tag")}
        if not (any(k in tags for k in KEEP) or tags.get("natural") == "water"):
            continue
        geom = [{"lat": nodes[r.get("ref")][0], "lon": nodes[r.get("ref")][1]} for r in way.findall("nd") if r.get("ref") in nodes]
        if len(geom) >= 2:
            els.append({"type": "way", "id": int(way.get("id")), "tags": tags, "geometry": geom})
    return els


def main():
    if not kakao.enabled():
        print("[실패] .env 에 KAKAO_REST_KEY 가 없어요.")
        return 1
    print("1/3 카카오에서 매물·학교 좌표와 도보 경로 받는 중...")
    listing = kakao.geocode(kakao.listing_address("용현동", "83-13"))
    if not listing:
        print("[실패] '인천 미추홀구 용현동 83-13' 좌표를 찾지 못했어요.")
        return 1
    school = kakao.school("inhatc")
    walk = kakao.walk(listing, school)
    print(f"    도보 {walk['distance_m']}m, {walk['time_s'] // 60}분, 경로 점 {len(walk['path'])}개")

    xs = [listing["x"], school["x"]]
    ys = [listing["y"], school["y"]]
    for p in walk["path"]:
        if isinstance(p, dict):
            xs.append(float(p.get("x", p.get("lng", listing["x"])))); ys.append(float(p.get("y", p.get("lat", listing["y"]))))
        elif isinstance(p, (list, tuple)) and len(p) >= 2:
            xs.append(float(p[0])); ys.append(float(p[1]))
    bbox = [min(ys) - MARGIN_LAT, min(xs) - MARGIN_LON, max(ys) + MARGIN_LAT, max(xs) + MARGIN_LON]

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "kakao.json").write_text(json.dumps({"listing": listing, "school": school, "walk": walk, "bbox": bbox}, ensure_ascii=False), encoding="utf-8")

    print("2/3 OpenStreetMap에서 주변 건물·도로 받는 중... (최대 3~4분)")
    osm, used = overpass(bbox)
    if osm is None:
        print("  - Overpass 서버가 모두 응답하지 않아 OpenStreetMap 본 서버에서 받습니다...")
        osm, used = {"elements": osm_api(bbox)}, "api.openstreetmap.org"
    els = osm.get("elements", [])
    nb = sum(1 for e in els if "building" in (e.get("tags") or {}))
    nh = sum(1 for e in els if "highway" in (e.get("tags") or {}))
    print(f"    건물 {nb}개, 도로 {nh}개 ({used})")

    print("3/3 저장하는 중...")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out = OUT_DIR / "map_data.json"
    out.write_text(json.dumps({"listing": listing, "school": school, "walk": walk, "bbox": bbox, "osm": osm},
                              ensure_ascii=False), encoding="utf-8")
    print(f"[완료] {out}  ({out.stat().st_size / 1024:.0f} KB)")
    print("이제 Claude에게 '받았어'라고 알려 주세요.")
    return 0


if __name__ == "__main__":
    try:
        code = main()
    except Exception as ex:
        print(f"[실패] {ex}")
        code = 1
    sys.exit(code)
