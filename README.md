# The Lion's Pride

중동고등학교 영자신문부 **The Lion's Pride**의 공개 홈페이지와 편집 시스템 **PrideDesk**의 코드예요.

- 홈페이지: https://jdlions.github.io
- PrideDesk: https://pridesk.vercel.app
- 사용법 가이드(운영진용): https://pridesk.vercel.app/guide/

> **평소 운영에는 이 저장소를 볼 일이 없어요.** 공지, 과제, 발행은 전부 PrideDesk에서 해요. 이 문서는 코드를 고치거나 서비스를 넘겨받는 사람을 위한 것이에요.
>
> 이 저장소는 누구나 볼 수 있어요. 학생 이름, 원고, 사진, 비밀번호, 토큰을 절대 올리지 마세요.

## 어떻게 돌아가나

| 어디 | 무엇 | 코드 |
| --- | --- | --- |
| GitHub Pages | 공개 홈페이지 | `index.html`, `assets/js/public/`, `assets/css/issue-popup.css`, `data/issues.json` |
| Vercel (`pridesk`) | PrideDesk 화면 | `admin/`, `student/`, `login/`, `signup/`, `guide/`, `assets/` (`pridedesk/`가 묶어서 배포) |
| Cloudflare Worker (`lions-pride-editorial-api`) | 로그인, 권한, 모든 API | `worker/src/` |
| Cloudflare D1 (`editorial-production`) | 부원, 기사, 과제, 공지, 기록 | `worker/migrations/` |
| Google Drive | 사진 원본, 편집 파일, 신문 PDF | 없음 |

부원이 PrideDesk에 접속하면 Vercel이 화면을 보여 주고, `/api/*` 요청은 Vercel이 Worker로 넘겨요. 로그인은 학교 Google 계정으로 하고, 누가 관리자인지는 D1의 회원 정보로 정해요. 세션은 45분이에요.

홈페이지의 신문 목록은 `data/issues.json`(기본 목록)에 PrideDesk에서 발행한 호수를 합쳐서 보여 줘요. 새 호수를 낼 때 코드를 고칠 필요는 없어요.

## 고치고 배포하기

```bash
git clone https://github.com/jdlions/jdlions.github.io && cd jdlions.github.io
npm ci --prefix worker && npm ci --prefix pridedesk
git switch -c 고칠-내용

# 고친 뒤 검사
npm run check --prefix worker            # 서버 테스트
npm test --prefix pridedesk              # 화면 묶음 테스트
node --test scripts/test/*.test.mjs      # 배포 스크립트 테스트
python3 scripts/validate.py              # 공개 저장소 안전 검사
npm run build --prefix pridedesk && cd worker && npx playwright test   # 실제 브라우저 테스트
```

1. 브랜치를 올리고 `main`으로 Pull Request를 열어요.
2. `PrideDesk check`가 초록색이 되면 합쳐요(Squash and merge).
3. 합치면 `PrideDesk production`이 DB 변경 → Worker → Vercel 순서로 배포하고, 홈페이지는 GitHub Pages가 배포해요. 7분쯤 걸려요. Actions 탭에서 둘 다 초록색인지 꼭 확인하세요.

새 화면용 JS 파일을 만들면 `scripts/editorial-files.mjs`에 이름을 추가해야 배포에 들어가요. 작업 규칙은 [`AGENTS.md`](AGENTS.md)에 있고, AI 도구로 고칠 때도 이 파일을 먼저 읽게 하세요.

### DB 구조 바꾸기

`worker/migrations/`에 다음 번호로 SQL 파일을 만들고 `scripts/approved-migrations.json`에 등록해요. 자동 배포는 **표를 새로 만들거나 비어 있어도 되는 열을 추가하는 것만** 허용해요. 지우거나 이름을 바꾸는 변경은 일부러 막아 뒀어요.

## 되돌리기

- **화면이나 기능이 망가졌을 때**: GitHub에서 문제의 Pull Request를 열고 `Revert`를 눌러 새 PR을 만들어 합쳐요. 세 곳이 함께 되돌아가요.
- **급할 때**: Vercel 대시보드 → `pridesk` → Deployments에서 이전 배포를 `Promote`, Cloudflare → Workers → `lions-pride-editorial-api` → Deployments에서 이전 버전으로 `Rollback`. 그다음 꼭 Revert PR도 합쳐 주세요.

## 데이터 복구

Cloudflare D1의 Time Travel로 과거 시점을 되살릴 수 있어요. 되돌릴 수 있는 기간은 요금제에 따라 달라요(무료 7일, 유료 30일).

```bash
cd worker
npx wrangler login
npx wrangler d1 time-travel info editorial-production --timestamp="2027-03-02T09:00:00+09:00"
npx wrangler d1 export editorial-production --remote --output=../../backup.sql   # 먼저 현재 상태 백업
npx wrangler d1 time-travel restore editorial-production --timestamp="2027-03-02T09:00:00+09:00"
```

복구하면 그 시각 뒤에 쓴 기사와 기록은 사라져요. 백업 파일에는 학생 정보가 들어 있으니 저장소 밖에 두고, 쓰고 나면 지우세요.

## 서비스 넘겨받기

새 담당자가 들어온 것을 확인한 **다음에** 기존 담당자가 나가야 해요.

| 서비스 | 할 일 |
| --- | --- |
| GitHub `jdlions` | 새 담당자를 Owner로 초대. 2단계 인증 켜기 |
| Cloudflare | Manage Account → Members에서 Super Administrator로 초대 |
| Vercel | 새 담당자를 팀에 초대하거나 프로젝트를 이전 |
| Google Cloud | IAM에서 소유자로 추가. OAuth 동의 화면의 지원 이메일도 확인 |
| Kakao Developers | 앱 멤버로 초대. 제품 링크 관리에 `https://pridesk.vercel.app`이 있어야 함 |
| Search Console | 사용자 및 권한에서 소유자로 추가 |
| Google Drive | 사진 폴더, 편집 파일 폴더, 신문 PDF의 소유자를 학교 공용 계정으로 |

### 자동 배포 토큰 바꾸기

GitHub → Settings → Secrets and variables → Actions에 아래 값이 있어요. 토큰은 만든 사람의 계정에 묶여 있어서, 그 사람이 나가면 배포가 멈춰요. 새 담당자가 자기 계정으로 새 토큰을 만들어 바꿔 넣으세요.

| 이름 | 어디서 만드나 |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare → My Profile → API Tokens (Workers 편집, D1 편집 권한) |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare 계정을 옮길 때만 변경 |
| `VERCEL_TOKEN` | Vercel → Account Settings → Tokens |
| `VERCEL_TEAM_ID`, `VERCEL_PROJECT_ID` | 프로젝트를 옮길 때만 변경 |

Worker 비밀값은 Cloudflare → Workers → `lions-pride-editorial-api` → Settings에 있어요: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, `SLACK_BOT_TOKEN`(선택). `SESSION_SECRET`을 바꾸면 모두 로그아웃되고, 저장된 가입 코드도 다시 설정해야 해요.

## 사진 폴더 권한

사진은 **올리는 학생 본인의 Google 계정**으로 저장돼요. 그래서 사진 폴더(`worker/wrangler.toml`의 `DRIVE_UPLOAD_FOLDER_ID`)에 학생 계정이 편집자로 공유돼 있어야 해요. 신입 부원이 사진을 못 올리면 대부분 이 문제예요. 학생용 Google 그룹을 하나 만들어 폴더를 그룹에 공유하면 해마다 그룹 인원만 바꾸면 돼요. ‘링크가 있는 모든 사용자’ 공유는 쓰지 마세요.

## 더 자세한 문서

[`docs/`](docs)에 기능별 기록이 있어요. 자주 보는 것: [배포](docs/production-deployment.md) · [신문 발행](docs/issue-publishing.md) · [편집 파일](docs/editorial-file-versions.md) · [가입](docs/student-signup.md) · [학년 전환](docs/member-academic-year.md) · [사진](docs/student-photos.md)

Website & PrideDesk by Hyunseung Yu
