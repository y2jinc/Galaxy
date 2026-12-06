# DRIFTWOOD SECTOR — 실제 웹 배포 가이드

이 프로젝트는 **외부 npm 패키지 의존성이 0개**인 순수 Node.js HTTP + WebSocket 서버(`server.js`)로 구성되어 있어, 무료 클라우드 호스팅에 몇 분 만에 바로 올릴 수 있습니다.

---

## 1. Render.com (가장 쉬운 무료 배포 · 추천)
Render는 HTTPS + WebSocket(`wss://`)을 기본 지원합니다.

1. 이 폴더(`E:\git\practice\Galaxy`)를 GitHub 저장소에 푸시합니다.
2. [Render.com](https://render.com) 접속 → **New + → Blueprint** 선택 후 GitHub 저장소 연결.
3. 프로젝트 루트의 `render.yaml`이 자동 인식되어 아래 설정으로 바로 배포됩니다:
   - **Start Command:** `node server.js`
   - **Health Check Path:** `/health`
4. 배포가 완료되면 발급된 `https://<앱이름>.onrender.com` 주소를 친구에게 공유하면 즉시 실시간 멀티플레이가 가능합니다!

---

## 2. Fly.io (한국 인근 도쿄 리전 `nrt` 저지연 배포)
1. [Fly CLI](https://fly.io/docs/flyctl/install/) 설치 및 로그인: `fly auth login`
2. 프로젝트 폴더에서 실행:
   ```bash
   fly launch --copy-config --no-deploy
   fly deploy
   ```
3. `fly.toml`에 도쿄 리전(`nrt`), 자동 HTTPS, `/health` 체크가 이미 설정되어 있습니다.

---

## 3. Docker 자체 호스팅 (NAS / VPS / 로컬 서버)
```bash
docker build -t driftwood-sector .
docker run -d -p 3456:3456 --name driftwood driftwood-sector
```
- 상태 확인: `http://<서버IP>:3456/health`

---

## 4. 환경 변수
| 변수명 | 기본값 | 설명 |
| :--- | :--- | :--- |
| `PORT` | `3456` | 서버 포트 (Render/Railway/Fly가 자동 주입) |
| `HOST` | `0.0.0.0` | 바인딩 호스트 |
