# E2E 시험

학교 서버와 장비에 닿지 않고 이 컴퓨터 안에서만 돈다.

```bash
ONAIR_SERVER_DIR=../onair-server npm run e2e
```

- `ONAIR_SERVER_DIR`: 서버 저장소 (`tools/e2e_server.py` 가 있는 브랜치). `ONAIR_PYTHON`: 파이썬 위치 (기본 `venv/bin/python`)
- 시험 일꾼마다 서버를 따로 띄운다. 데이터는 임시 폴더, 스피커·시보 장비는 가짜, 소리는 내지 않는다.
- 서버가 이 컴퓨터 밖으로 보내는 통신은 맥 샌드박스가, 화면이 보내는 요청은 `fixtures.ts` 의 `blockOutside` 가 막는다.
- 코드를 고친 뒤에는 3100 포트에 떠 있는 옛 화면을 끄고 돌린다 (떠 있으면 그대로 쓴다).

## 시험 파일
- `bell-save.spec.ts` 시보 저장·붙여넣기·적용하기
- `bell-tracks.spec.ts` 시보 음원 불러오기·넣기·바꾸기·지우기, 시보에서 고르기 (가짜 장비의 USB 저장소)
- `flows.spec.ts` 스피커·TTS·현수막·파일·특별 시간표를 끝까지 (가짜 장비에 도착한 것까지)
- `failures.spec.ts` 서버가 꺼졌거나 실패로 답할 때 화면이 사실대로 말하는지
- `pages.spec.ts` 모든 화면을 PC·폰 크기로 열어 오류·넘침 확인
