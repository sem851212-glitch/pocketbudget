# 포켓버짓

아이폰 홈 화면에 추가해 인터넷 없이도 쓰는 쉬운 가계부입니다.

1. https://sem851212-glitch.github.io/pocketbudget/ 를 Safari로 엽니다.
2. 공유 → 홈 화면에 추가를 누릅니다.
3. 와이파이를 켠 채로 홈 화면에 생긴 아이콘을 눌러 한 번 열고 "준비 완료!"을 확인합니다.

기록은 각자의 기기에만 저장됩니다. 앱 파일을 바꿀 때는 `sw.js`의 `CACHE_NAME`도 바꿔야 새 버전이 적용됩니다.

## 고칠 때

- `python3 tools/build.py <캐시 이름>`: 저장 파일 목록과 확인값을 새로 만듭니다.
- `node tests/run.js`: 출고 전 전체 검사입니다. 순서와 통과 기준은 `tests/RELEASE.md`에 있습니다.
