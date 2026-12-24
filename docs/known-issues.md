# Known Issues — 블로그 개고 중 발견한 버그 (2026-07-29)

블로그 글을 쓰려고 코드를 다시 읽다가 발견한 버그 4건. 각 항목은 관련 블로그 글에 "후속 과제"로 명시돼 있으며, 수정 시 전후 비교 글감이 된다.

> 2026-12-24: 4건 모두 수정함. 아래 설명은 수정 전 상태이며, 각 항목 끝에 실제로 바꾼 내용을 적었다.

## 1. 삭제 드롭존 isOver가 이탈 시 리셋되지 않음

- **파일**: `src/components/Feature/Schedule/ScheduleRoute.tsx` — `DeleteDropZone`
- **증상**: 여행지를 휴지통 위까지 끌고 갔다가 다른 곳에 놓으면, 휴지통이 빨간 상태로 남는다.
- **원인**: `isOver`를 로컬 state로 관리하며 `hover`에서 `true`로 켜고, 끄는 곳이 `drop` 콜백뿐이다. 드롭 없이 이탈하면 리셋 경로가 없다.
- **수정 방향**: `collect: (monitor) => ({ isOver: monitor.isOver() })`로 이미 수집 중인 값을 구조 분해에서 버리지 말고(`const [{ isOver }, drop]`) 그대로 사용. 로컬 state와 `hover` 핸들러 제거. 모니터의 `isOver`는 이탈 시 자동으로 false가 된다.
- **수정(2026-12-23)**: 위 방향대로 `collect`의 `isOver`를 사용하고 로컬 state와 `hover`를 제거.

## 2. 컴포넌트 내부에 컴포넌트 정의 — 렌더마다 리마운트

- **파일**: `src/components/Feature/Schedule/ScheduleRoute.tsx`
- **증상/위험**: `PlaceItem`, `DeleteDropZone`이 `ScheduleRoute` 함수 안에 정의돼 있어 렌더마다 컴포넌트 타입이 새로 생성됨 → React가 매번 언마운트→마운트. hover 정렬은 렌더를 연발하는 기능이라 최악의 조합. HTML5 드래그가 브라우저 레벨에서 유지되는 덕에 "어쩌다 동작" 중.
- **수정 방향**: 두 컴포넌트를 파일 최상위(또는 별도 파일)로 이동. 필요한 값은 props로 전달.
- **수정(2026-12-23)**: 두 컴포넌트를 같은 파일의 최상위로 이동.

## 3. 빈 목록 안내의 invalid HTML 중첩 (`<p>` 안에 `<div>`/`<p>`)

- **파일**: `src/components/Feature/Schedule/ScheduleRoute.tsx` — 빈 루트 안내 JSX
- **증상/위험**: `<p className={styles.noResults}>` 안에 `<Image>`, `<div>`, `<p>`가 들어 있음. HTML 스펙상 `p`는 블록 요소를 담을 수 없어 브라우저가 태그를 임의로 쪼개며, Next.js hydration 불일치 경고의 원인이 됨.
- **수정 방향**: 바깥 `<p>`를 `<div>`로 교체.
- **수정(2026-12-23)**: 위 방향대로 교체.

## 4. logoutApi — 서버 요청 실패 시 쿠키가 안 지워짐

- **파일**: `src/apis/Login/logoutApi.ts`
- **증상**: 서버가 죽어 있거나 네트워크가 끊긴 상태에서 로그아웃하면, `await patch(...)`가 throw되어 `Cookies.remove` 줄에 도달하지 못한다 → 자격증명이 브라우저에 잔류.
- **수정 방향**: 쿠키 정리를 `try { await patch(...) } finally { Cookies.remove('accessToken'); Cookies.remove('nickname'); }`로 이동. 사용자의 "이 기기에서 세션 끝내기" 의도는 서버 실패와 무관하게 존중돼야 한다.
- **수정(2026-12-24)**: 요청이 실패하거나 5초 안에 응답이 없어도(요청을 끊는다) `removeAuthCookies()`를 실행해 로그아웃된다. 쿠키를 먼저 지우면 화면이 바로 로그아웃되고 늦게 온 응답이 그사이 새로 로그인한 쿠키를 지우므로, 요청이 끝난 뒤에 지운다. 요청이 실패하거나 끊기면 서버의 리프레시 토큰과 브라우저의 `refreshToken` 쿠키(HttpOnly)는 남을 수 있다. 실패는 콘솔에만 남기므로 헤더의 "로그아웃 실패" 알림은 제거.

---