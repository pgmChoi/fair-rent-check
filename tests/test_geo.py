"""지도·도보 API 시험 — 카카오에 실제로 묻지 않고, 응답을 흉내 낸 가짜 함수로 시험한다.
(저장소 맨 위 폴더에서)  python -m pytest tests -q"""
import sys
from pathlib import Path
import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from api.main import app            # noqa: E402
from api import kakao               # noqa: E402

CALLS = []


def fake_get(path, params):
    CALLS.append(path)
    if path.endswith("keyword.json"):
        return {"documents": [{"x": "126.6560", "y": "37.4500", "place_name": params["query"]}]}
    if path.endswith("address.json"):
        if "999-999" in params["query"]:
            return {"documents": []}
        return {"documents": [{"x": "126.6500", "y": "37.4560", "address_name": params["query"]}]}
    if path == "/v2/routing/walk":
        return {"status": "OK", "route": {"properties": {"totalDistance": 850, "totalTime": 720},
                "legs": [{"steps": [{"path": {"points": [[126.65, 37.456], [126.653, 37.453]]}},
                                    {"path": {"points": [[126.656, 37.45]]}}]}]}}
    raise AssertionError(path)


@pytest.fixture()
def c(monkeypatch):
    monkeypatch.setenv("KAKAO_REST_KEY", "test-key")
    monkeypatch.setattr(kakao, "_get", fake_get)
    for v in kakao._cache.values():
        v.clear()
    CALLS.clear()
    with TestClient(app) as client:
        yield client


def test_config(c):
    j = c.get("/api/geo/config").json()
    assert j["enabled"] is True and [s["id"] for s in j["schools"]] == ["inhatc", "inha"]


def test_walk_and_cache(c):
    body = {"dong": "용현동", "jibun": "83-13", "school": "inhatc"}
    j = c.post("/api/geo/walk", json=body).json()
    assert j["distance_m"] == 850 and j["time_s"] == 720 and len(j["path"]) == 3
    assert j["school"]["name"] == "인하공업전문대학" and j["listing"]["address"].endswith("용현동 83-13")
    n = len(CALLS)
    c.post("/api/geo/walk", json=body)          # 같은 질문은 카카오에 다시 묻지 않음
    assert len(CALLS) == n


def test_walk_errors(c):
    assert c.post("/api/geo/walk", json={"dong": "용현동", "jibun": "999-999"}).status_code == 404
    assert c.post("/api/geo/walk", json={"dong": "용현동", "jibun": "1", "school": "snu"}).status_code == 400
    assert c.post("/api/geo/walk", json={"dong": "송도동", "jibun": "1"}).status_code == 400


def test_disabled(monkeypatch):
    monkeypatch.setenv("KAKAO_REST_KEY", "")
    with TestClient(app) as client:
        assert client.get("/api/geo/config").json()["enabled"] is False
        assert client.post("/api/geo/walk", json={"dong": "용현동", "jibun": "1"}).status_code == 503
