# 인수인계: 집중 타이머와 도트 은신처

## 들어간 것
- `focus.ts`, `decor.ts`: 집중 보상과 장식 규칙. 테스트는 `tests/focus.test.ts`
- `PixelRoom.tsx`: 탑다운 은신처(캔버스 192x144). 밤 불빛, 사람 대기 동작
- `src/pixel/sprites/`: 기준 팩의 색상표(53색)와 외곽선(#2c1d35)에 맞춰 **새로 그린** 방, 시설 6종, 장식 7종, 깔개. `python3 scripts/draw-sprites.py`로 다시 만든다(Pillow 필요)
- `src/pixel/people/`: 팩 캐릭터의 색을 바꾼 `medic.png`, `mechanic.png`(13x16, 6프레임). **재배포 금지라 .gitignore로 막아 두었다.** 없으면 사람만 안 보인다

- `src/pixel/zones/`: 원정 지역 5곳(176x80, 파일 이름은 지역 id). 두 팩을 조합했으므로 people과 같이 **커밋 금지**. 없으면 원정 탭이 글만 나온다

## 다음 작업 1순위: 사용자 확인 뒤 도트 다듬기
사용자가 새 그림을 보고 고칠 부분을 말하면 그것부터 고친다. 저장소를 비공개로 바꿨는지 확인한 뒤 `.gitignore`에서 people과 zones 줄을 지우고 커밋한다.

**기준 팩(사용자 결정):** TheLazyStone, Post-Apocalypse Pixel Art
https://thelazystone.itch.io/post-apocalypse-pixel-art-asset-pack (v1.1.2, 2.4MB)

- 시점은 위에서 비스듬히 본 탑다운. 지금의 옆면 은신처 화면(`PixelRoom`)은 탑다운 방으로 새로 짠다.
- 조건: 비상업 무료, 상업 이용은 2달러 이상, **원본도 수정본도 재배포 금지**. 제작자가 댓글에서 비공개 저장소 커밋은 허락했다.
- 따라서 **저장소를 비공개로 바꾸기 전에는 팩 파일을 커밋하지 않는다.** 이 저장소는 현재 공개다.

순서
1. 사용자가 팩을 받아 넣는다. 저장소는 먼저 비공개로 바꾼다.
2. 팩에 있는 것은 그대로 쓴다. 목록을 뽑아 필요한 그림(바닥, 벽, 시설 6종, 장식 7종, 사람 2명)과 대조한다.
3. 없는 것만 같은 색상표, 같은 외곽선 굵기, 같은 빛 방향으로 새로 그린다. 팩 옆에 놓고 비교한 그림을 사용자에게 먼저 보여 준다.
4. `PixelRoom`을 `drawImage`로 바꾸고 `imageSmoothingEnabled = false`. 좌표와 `SLOTS`도 다시 잡는다.
5. 출처는 `docs/CREDITS.md`에 적는다. 두 사람은 모두 성인이다.

참고용(섞지 않고 형태만 참고)
- 농장, 주유소, 헛간 등 바깥 지역: https://ittaimanero.itch.io/zombie-apocalypse-tileset (개인·상업 가능, 수정 가능, 재배포 금지. 갈색 위주에 검은 외곽선이라 기준 팩과 색이 다르다)
- 실내 가구, 탑다운: https://0-mem0ry.itch.io/post-apocalyptic-shelter-furniture-free
- 은신처 구성: https://finuarts.itch.io/post-apocalyptic-shelter
- 색상표: https://lospec.com/palette-list

## 남은 일
- 집중 종료 알림(웹 푸시)
- 분야별 단계(기록, 손질, 단련)의 실제 효과. 지금은 기록만 된다
- 서버 쪽 집중 정산. 지금은 데모 모드만 동작한다
