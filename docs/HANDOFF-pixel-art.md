# 인수인계: 집중 타이머와 도트 은신처

## 들어간 것
- `focus.ts`, `decor.ts`: 집중 보상과 장식 규칙. 테스트는 `tests/focus.test.ts`
- `FocusTab.tsx`, `PixelRoom.tsx`: 집중 탭과 은신처 그림(캔버스 176x124)
- `src/pixel/sprites.ts`: 코드로 그린 **임시 도트**. 전부 교체 대상

## 다음 작업 1순위: 도트 교체
사용자가 현재 도트의 품질에 불만이 있다. 그림팩을 정하기 전에는 임의로 다시 그리지 말고 먼저 확인받는다.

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
- 실내 가구, 탑다운: https://0-mem0ry.itch.io/post-apocalyptic-shelter-furniture-free
- 은신처 구성: https://finuarts.itch.io/post-apocalyptic-shelter
- 색상표: https://lospec.com/palette-list

## 남은 일
- 집중 종료 알림(웹 푸시)
- 분야별 단계(기록, 손질, 단련)의 실제 효과. 지금은 기록만 된다
- 서버 쪽 집중 정산. 지금은 데모 모드만 동작한다
