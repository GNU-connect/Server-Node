<div align="center">
  <img src="./docs/assets/icon.png" alt="커넥트 지누 아이콘" width="80" height="80">
  <h2>커넥트 지누</h2>
</div>

<div align="center">
  <b>경상국립대학교 학식·셔틀·공지를 알려 주는 카카오톡 챗봇</b>
  <p>2024.03 - 운영 중 · 누적 사용자 3,000명+ · 하루 평균 200명 방문</p>
  <img src="https://img.shields.io/badge/서비스%20상태-운영중-00C851?style=for-the-badge" alt="서비스 상태 운영중">
  <img src="https://img.shields.io/badge/카카오톡%20친구-2,800명-FFCD00?style=for-the-badge&logo=kakaotalk&logoColor=000000" alt="카카오톡 친구 2,800명">
</div>

---

## 🔷 프로젝트 개요

경상국립대학교 학생들이 학교 생활에 필요한 정보를 카카오톡에서 바로 확인할 수 있는 챗봇입니다. 학식 메뉴, 셔틀버스 시간표, 학과 공지사항, 학사일정을 학교 홈페이지에서 매시간 수집해 제공합니다.

- [KBS 라이브 진주 인터뷰 - 커넥트 지누 편](https://www.youtube.com/watch?v=B3Gx3Jap5vA&ab_channel=KBS진주)
- [경상국립대 전용 챗봇, ‘커넥트 지누’ 개발팀을 만나다](https://www.gnunews.kr/news/articleView.html?idxno=28480)

---

## 🔷 서비스 아키텍처

<img src="./docs/images/architecture.png" alt="커넥트 지누 서비스 아키텍처: 카카오톡 사용자 → 카카오 챗봇 → AWS EC2 서울의 Nginx → API·어드민 웹, Batch가 매 정각 학교 홈페이지 수집, API·Batch → Supabase 서울 리전, GitHub Actions → Docker Hub → 이미지 pull, 배포 전 DB 마이그레이션" width="100%">

<sub>원본: <a href="./docs/images/architecture.excalidraw"><code>docs/images/architecture.excalidraw</code></a> (excalidraw.com에서 열어 수정)</sub>

- **API**: 카카오 챗봇의 스킬 요청을 받아 학식·셔틀·공지·학사일정을 응답합니다.
- **Batch**: 매 정각 학교 홈페이지에서 데이터를 수집하고, 실행마다 상태(대기·실행·성공·실패)와 오류를 DB에 남깁니다.
- **어드민 웹**: 수집 상태와 실행 기록을 보고, 필요하면 수집을 다시 실행합니다.
- **배포**: GitHub Actions가 이미지를 빌드해 Docker Hub에 올리고, 서버가 이미지를 받아 재시작합니다. DB 마이그레이션은 배포 전에 먼저 적용합니다.

---

## 🔷 저장소 구조

| 경로 | 설명 | 상태 |
| --- | --- | --- |
| [`apps/api`](./apps/api) | 챗봇·어드민 API 서버 (NestJS) | 운영 중 |
| [`apps/batch`](./apps/batch) | 교내 데이터 수집 배치 (NestJS Scheduler) | 운영 중 |
| [`apps/admin`](./apps/admin) | 수집 상태 확인용 어드민 웹 (React, Vite) | 운영 중 |
| [`infra`](./infra) | 서버 배포 설정 (Docker Compose, Nginx) | 운영 중 |
| [`supabase`](./supabase) | DB 마이그레이션과 시드 | 운영 중 |

---

## 🔷 주요 기능

### ✔︎ 학교 & 학과 공지사항 조회

<img src="https://github.com/GNU-connect/.github/blob/main/profile/image/notice.gif?raw=true" alt="notice" width="750px">

- 116개 학과, 169개 게시판의 공지사항을 수집해 제공합니다.
- 내 단과대학과 학과를 선택하면 해당 학과의 공지만 볼 수 있고, 누르면 원본 게시글로 이동합니다.

### ✔︎ 학식 메뉴 조회

<img src="https://github.com/GNU-connect/.github/blob/main/profile/image/diet.gif?raw=true" alt="diet" width="750px">

- 4개 캠퍼스, 9개 식당의 학식 메뉴를 날짜별로 조회할 수 있습니다.

### ✔︎ 학사일정 조회

<img src="https://github.com/GNU-connect/.github/blob/main/profile/image/calendar.gif?raw=true" alt="calendar" width="750px">

- 개강, 시험, 수강신청 같은 학사일정을 월별로 확인할 수 있습니다.

---

## 🔷 문제 해결

### 학식 조회 응답 지연 개선 — p95 약 1초 → 109ms

- 미국 GCP e2-micro(메모리 1GB) 한 대에 API와 모니터링을 함께 운영하던 중, 학식 조회 p95가 1초를 넘기 시작했습니다.
- 불필요한 쿼리 2개를 제거했지만 60ms 단축에 그쳤고, Grafana에서 Event Loop 지연이 521ms까지 오른 것을 확인해 모니터링을 별도 서버로 분리했습니다.
- 서버 응답은 100ms대가 됐지만 체감 속도가 여전히 느려 왕복 시간을 측정했고(오리건 142ms, 서울 7ms), 비용을 비교한 뒤 서버와 DB를 서울로 이전했습니다. (월 비용 $0 → $11.24)

### 셔틀 시간표 수집 스케줄러 교체 — 실행률 36% → 99.9%

- 셔틀 시간표 오류 제보를 분석하다가, GitHub Actions Cron으로 돌리던 수집이 절반 넘게 실행되지 않았음을 확인했습니다.
- 부하가 많으면 실행이 지연되거나 누락될 수 있다는 공식 문서 내용을 확인하고, Crontab·EventBridge·BullMQ와 비교한 뒤 수집 코드와 일정을 함께 관리하는 NestJS Scheduler로 옮겼습니다.
- 이전 후 셔틀 시간표 수집 1,585회 중 1,584회가 실행됐습니다. (2026.09.25 ~ 11.30)

### 수집 실행 이력 기록 — 숨어 있던 실패 48회 발견

- 기존 수집기는 오류를 콘솔에만 남기고 정상 종료로 처리해, 실패해도 알 수 없었습니다.
- 실행마다 상태와 오류를 DB에 기록하고, 타임아웃 10초·최대 3회 재시도와 유니크 인덱스로 중복 실행을 막았습니다.
- 약 25,000회 중 실패 48회(0.19%)를 찾아 원인을 분석했고, 응답 본문을 받는 도중 연결이 끊기면 재시도하지 않던 문제를 고쳤습니다. ([#115](https://github.com/GNU-connect/Server-Node/pull/115))

### CSR 페이지 수집 방식 분리

- 일부 교내 페이지는 JavaScript 실행 뒤에 데이터를 그리는 CSR 구조라, HTTP 요청만으로는 빈 HTML을 받았습니다.
- 브라우저 개발자 도구의 네트워크 탭에서 페이지가 데이터를 받아 오는 AJAX 엔드포인트를 찾아, 브라우저 없이 그 엔드포인트를 직접 호출하도록 했습니다.

<details>
<summary><b>데이터 모델링</b></summary>
<br>

<img width="4400" height="1026" alt="drawSQL-image-export-2026-04-30" src="https://github.com/user-attachments/assets/3cabfd3a-d025-4e36-957d-327afd0f7e2e" />

- **캠퍼스/단과대학/학과**: 4개 캠퍼스, 17개 단과대학, 116개 학과(2024년 기준)의 계층 구조입니다. 한글 이름은 사용자에게 보여 주고, 영어 이름은 수집할 때 식별자로 씁니다.
- **공지사항**: 게시판 정보와 마지막으로 수집한 공지 번호는 `notice_category`에, 공지 내용은 `notice`에 저장해 수집 상태와 공지 데이터를 따로 관리합니다.
- **학식**: 식당 정보(`cafeteria`)와 날짜별 메뉴(`cafeteria_diet`)를 나눠 같은 식당 정보를 반복해서 저장하지 않습니다.
- **학사일정**: 기간이 있는 일정이 많아 시작일과 종료일을 따로 두고, 일정 유형으로 학부생·대학원생 일정을 거를 수 있게 했습니다.

</details>

---

## 🔷 기술 스택

| 분야 | 기술 |
| --- | --- |
| Backend | NestJS, TypeScript, TypeORM |
| Database | PostgreSQL (Supabase) |
| Infra | AWS EC2, Docker Compose, Nginx, GitHub Actions, Docker Hub |
| Monitoring | Sentry |
| Admin | React, Vite |
| Test | Jest, Vitest |

---

## 🔷 시작하기

```bash
pnpm install                      # 루트에서 한 번만 (모든 앱 의존성, husky)

pnpm db:start                     # 로컬 Supabase(PostgreSQL) 실행

# 환경 변수는 앱 폴더의 .env 에 둔다 (실행 위치 기준으로 읽는다). 키 목록은 각 앱의 .env.example,
# 검증 규칙은 env.ts. 필수 값이 빠지면 앱이 시작하지 않는다.
cp apps/api/.env.example apps/api/.env
cp apps/batch/.env.example apps/batch/.env   # 배치를 직접 실행할 때

cd apps/api
pnpm start:dev

# 어드민 웹은 apps/admin/README.md 참고
```

```bash
pnpm test                         # 루트에서 API · 배치 · 어드민 테스트 실행
```

Docker로 개발 환경을 띄울 때는 `infra/.env.example`을 복사해 `infra/.env.local`을 만든 뒤 `docker compose -f infra/docker-compose.dev.yml up`을 실행한다.

---

## 🔷 팀원 소개

<div align="center">
  <table>
    <tr>
      <td align="center" width="180">
        <a href="https://github.com/JangDongHo">
          <img src="https://github.com/JangDongHo.png" width="120" height="120" alt="Dongho Jang">
        </a>
        <br>
        <b>장동호</b>
        <br>
        <a href="https://github.com/JangDongHo">
          <img src="https://img.shields.io/badge/GitHub-JangDongHo-181717?style=flat-square&logo=github&logoColor=white" alt="JangDongHo">
        </a>
      </td>
      <td align="center" width="180">
        <a href="https://github.com/hykim02">
          <img src="https://github.com/hykim02.png" width="120" height="120" alt="hykim02">
        </a>
        <br>
        <b>김희영</b>
        <br>
        <a href="https://github.com/hykim02">
          <img src="https://img.shields.io/badge/GitHub-hykim02-181717?style=flat-square&logo=github&logoColor=white" alt="hykim02">
        </a>
      </td>
      <td align="center" width="180">
        <a href="https://github.com/hayeonkang">
          <img src="https://github.com/hayeonkang.png" width="120" height="120" alt="hayeonkang">
        </a>
        <br>
        <b>강하연</b>
        <br>
        <a href="https://github.com/hayeonkang">
          <img src="https://img.shields.io/badge/GitHub-hayeonkang-181717?style=flat-square&logo=github&logoColor=white" alt="hayeonkang">
        </a>
      </td>
      <td align="center" width="180">
        <a href="https://github.com/brainVRG">
          <img src="https://github.com/brainVRG.png" width="120" height="120" alt="brainVRG">
        </a>
        <br>
        <b>남민우</b>
        <br>
        <a href="https://github.com/brainVRG">
          <img src="https://img.shields.io/badge/GitHub-brainVRG-181717?style=flat-square&logo=github&logoColor=white" alt="brainVRG">
        </a>
      </td>
      <td align="center" width="180">
        <a href="https://github.com/minseob">
          <img src="https://github.com/minseob.png" width="120" height="120" alt="minseob">
        </a>
        <br>
        <b>김민섭</b>
        <br>
        <a href="https://github.com/minseob">
          <img src="https://img.shields.io/badge/GitHub-minseob-181717?style=flat-square&logo=github&logoColor=white" alt="minseob">
        </a>
      </td>
    </tr>
  </table>
</div>
