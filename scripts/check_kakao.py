"""
카카오 키 확인 (저장소 맨 위 폴더에서):  python scripts/check_kakao.py

- .env 의 REST API 키로 주소→좌표, 학교 위치, 도보 경로를 실제로 한 번씩 불러 본다. 키 값은 화면에 출력하지 않는다.
- JavaScript 키(지도)는 브라우저에서만 확인할 수 있다 → 마지막 안내 참고.
"""
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "api"))
import kakao  # noqa: E402

ok = True
print("REST 키 읽힘:", "예" if kakao.enabled() else "아니오 (.env 의 KAKAO_REST_KEY 확인)")
if not kakao.enabled():
    sys.exit(1)

steps = [
    ("주소→좌표 (용현동 83-13)", lambda: kakao.geocode("인천 미추홀구 용현동 83-13")),
    ("학교 위치 (인하공전)", lambda: kakao.school("inhatc")),
    ("학교 위치 (인하대)", lambda: kakao.school("inha")),
]
res = {}
for name, fn in steps:
    try:
        res[name] = fn()
        print(f"[성공] {name}: {res[name]}")
    except Exception as e:  # noqa: BLE001
        ok = False
        print(f"[실패] {name}: {e}")

home, sch = res.get("주소→좌표 (용현동 83-13)"), res.get("학교 위치 (인하공전)")
if home and sch:
    try:
        w = kakao.walk(home, sch)
        print(f"[성공] 도보 경로: {w['distance_m']}m, 약 {round(w['time_s'] / 60)}분 (경로 점 {len(w['path'])}개)")
    except Exception as e:  # noqa: BLE001
        ok = False
        print(f"[실패] 도보 경로: {e}")

js = ROOT / "web" / ".env.local"
print("\nJavaScript 키 파일(web/.env.local):", "있음" if js.exists() else "없음")
print("지도 확인: 서버·화면을 켠 뒤 지번 있는 매물을 진단 → '학교까지 얼마나 걸릴까?' 아래에 지도가 나오면 성공.")
print("지도 자리에 경고가 뜨면 카카오 앱 [플랫폼 키] → JavaScript 키 → JavaScript SDK 도메인에 지금 주소(예: http://localhost:5173)가 있는지 확인.")
sys.exit(0 if ok else 1)
