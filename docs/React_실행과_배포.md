# React 화면 실행과 배포 (최종 수정 2026-11-09)

교수님 피드백("Streamlit은 일반 사용자 서비스에 안 맞음 → React + 구글 클라우드")에 따라 화면을 React로 옮겼다.
**계산 코드는 하나도 바꾸지 않았다.** `app/rent_core.py`를 FastAPI 서버가 그대로 불러 쓴다.

```
[브라우저: React 화면 web/] ──/api/...──▶ [FastAPI 서버 api/main.py] ──▶ app/rent_core.py, app/listing_parser.py
         북마크는 브라우저 저장(localStorage)        서버가 켜질 때 데이터 정제 + 모델 학습 (약 3~5초)
```

## 1. 내 컴퓨터에서 실행

준비물: Python 3.13, Node.js 22 (확인: `python --version`, `node -v`)

> Windows PowerShell 기준입니다. `python`이 안 되면 `py`로 바꿔 쓰세요. 아래 명령은 모두 **저장소 맨 위 폴더(fair-rent-check)**에서 시작합니다.

```bash
# 터미널 1 — API 서버 (저장소 맨 위 폴더에서)
pip install -r api/requirements.txt
python -m uvicorn api.main:app --reload --port 8000
# → http://localhost:8000/docs 에서 API를 화면으로 시험할 수 있음

# 터미널 2 — React 화면
cd web
npm install          # 처음 한 번만
npm run dev          # → http://localhost:5173 접속
```

**나와야 하는 결과:** 5173 화면 위쪽에 "인천 미추홀구 · 실거래 4,312건 · 2023.10~2026.09"가 보이면 서버와 연결된 것.

**흔한 에러**
| 증상 | 원인 | 해결 |
|---|---|---|
| 화면에 "서버에 연결하지 못했어요" | 터미널 1(API)을 안 켰거나 8000이 아닌 포트로 켬 | 터미널 1 명령을 그대로 실행 |
| `ModuleNotFoundError: rent_core` | `api/` 폴더 안에서 실행함 | 저장소 **맨 위 폴더**에서 `python -m uvicorn api.main:app` |
| `OSError: libgomp.so.1` (리눅스/맥) | LightGBM이 쓰는 라이브러리 없음 | 리눅스 `sudo apt install libgomp1`, 맥 `brew install libomp` |
| `npm` 명령 없음 | Node.js 미설치 | nodejs.org에서 LTS 설치 |

시험: 저장소 맨 위에서 `pip install pytest httpx` 후 `python -m pytest tests -q` → `16 passed` (카카오에는 실제로 묻지 않음)

## 1-1. 지도·학교 도보 시간 켜기 (선택)

카카오 키 두 개가 필요하다 → 받는 법은 `docs/3차피드백_설계.md`.
- `.env.example` → `.env` 로 복사하고 `KAKAO_REST_KEY` 입력 (서버용)
- `web/.env.example` → `web/.env.local` 로 복사하고 `VITE_KAKAO_JS_KEY` 입력 (지도용)
- 키가 없어도 앱은 동작한다 (지도·도보 시간만 안 보임). 키를 넣었으면 서버와 화면을 다시 켠다.

## 1-2. 시연 모드 (터미널 하나, 전시·발표용)

React를 미리 빌드해 두면 **API 서버 하나가 화면까지 같이 보낸다** (`api/main.py`가 `web/dist`를 찾아서 보냄).

```bash
cd web
npm install          # 처음 한 번만
npm run build        # → web/dist 생성 (화면을 고칠 때마다 다시)
cd ..
python -m uvicorn api.main:app --port 8000
# → http://localhost:8000 접속 (5173 아님)
```

같은 와이파이의 휴대폰으로 보여 주려면 `--host 0.0.0.0`을 붙이고, 휴대폰에서 `http://<노트북 IP>:8000`으로 접속한다 (Windows 방화벽 허용 창이 뜨면 허용).

## 2. 인터넷 배포 현황 (2026-11-09: 보류)

| 후보 | 결과 | 이유 |
|---|---|---|
| Google Cloud Run | 보류 | 체험판 활성화에 **4만 원 선불 결제** 필요 (결제 계정 해지 시 환불) |
| Cloudflare Containers | 보류 | 파이썬 서버(컨테이너)는 **Workers Paid($5/월)** 플랜에서만 가능 (공식 요금 문서) |
| Hugging Face Spaces (Docker) | 실패 | 무료 계정은 Docker Space 생성 시 `402 Payment Required` — **PRO 구독 필요** (10/29 직접 확인) |
| Render 무료 웹 서비스 | 미시도 | 월 750시간 무료, 15분 미사용 시 잠듦. 무료 메모리로 모델 학습이 되는지 확인 필요 |

**지금은 1-2 시연 모드(노트북에서 실행)로 시연한다.** 아래 Cloud Run 절차는 결제가 정해지면 그대로 쓰면 된다. 같은 `Dockerfile`이라 Cloudflare·Render로 가도 코드는 바꾸지 않는다.

### Google Cloud Run 배포 절차 (결제 후)

화면(React 빌드 결과)과 API를 **컨테이너 하나**로 묶어 올린다(`Dockerfile`). 주소가 하나라 CORS 설정이 필요 없다.

> 계정 로그인, 결제 계정(카드) 등록, 프로젝트 만들기는 **본인이 직접** 해야 한다.
> 무료 사용량·요금은 바뀔 수 있으니 반드시 공식 문서(cloud.google.com/run/pricing)에서 확인할 것. 확실하지 않은 숫자는 여기 적지 않았다.

```bash
# 0) gcloud 설치: cloud.google.com/sdk/docs/install (설치 후 터미널 새로 열기)
gcloud auth login                                  # 브라우저에서 본인이 로그인
gcloud config set project <내-프로젝트-ID>          # 콘솔에서 만든 프로젝트 ID
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com

# 1) 저장소 맨 위 폴더에서 배포 (Dockerfile로 클라우드에서 빌드됨, 처음엔 5~10분)
gcloud run deploy fair-rent --source . --region asia-northeast3 --allow-unauthenticated --memory 1Gi
```

- `asia-northeast3` = 서울 리전
- `--allow-unauthenticated` = 로그인 없이 누구나 접속 (시연용)
- 끝나면 `Service URL: https://fair-rent-....run.app` 이 나온다 → 그 주소가 서비스 주소

**끄기/지우기:** Cloud Run은 접속이 없으면 실행 중인 서버 수가 0으로 줄어든다(기본값). 완전히 지우려면
`gcloud run services delete fair-rent --region asia-northeast3`. 빌드된 이미지는 Artifact Registry에 남으니 콘솔에서 함께 지운다.

**흔한 에러**
| 증상 | 원인 | 해결 |
|---|---|---|
| `Billing account ... not found` | 결제 계정 미연결 | 콘솔 → 결제 → 프로젝트에 결제 계정 연결 |
| 배포 후 `Container failed to start` | 메모리 부족 또는 시작 시간 초과 | `--memory 1Gi` 확인, 콘솔 로그에서 에러 확인 |
| 첫 접속이 몇 초 느림 | 서버 수 0에서 새로 켜지며 모델 학습 | 정상. 시연 직전에 한 번 접속해 두기 |

## 3. Streamlit은?

`app/app.py`는 **내부 검증용**으로 남긴다(같은 rent_core를 쓰므로 숫자가 같아야 함). 일반 사용자용 화면은 React다.

## 교수님이 물어보실 만한 질문

**Q1. 왜 앱(React Native)이 아니라 웹인가요?**
남은 기간에 앱 빌드와 스토어 배포까지는 어렵습니다. 대신 휴대폰 화면에서도 깨지지 않게 만들었고, 방을 비교할 때는 PC로 보는 경우가 많아 PC 붙여넣기 흐름을 먼저 만들었습니다.

**Q2. 화면과 서버를 왜 나눴나요?**
모델 계산은 파이썬(LightGBM)에 그대로 두고 화면만 바꾸려고요. API로 나눠 두면 나중에 앱을 만들어도 같은 서버를 씁니다. 계산 규칙이 한 곳(rent_core.py)에만 있어서 화면마다 결과가 달라질 일도 없습니다.

**Q3. 북마크를 왜 서버에 저장하지 않나요?**
서버에 저장하려면 회원가입·로그인과 개인정보 관리가 필요합니다. 비교 기능의 목적에는 내 브라우저 저장으로 충분하고, 사용자가 본 매물 정보를 서버에 남기지 않는 쪽이 안전합니다. 대신 기기를 바꾸면 보이지 않는 한계가 있습니다.
