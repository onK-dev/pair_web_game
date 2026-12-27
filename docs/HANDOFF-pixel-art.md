# 인수인계: 집중 타이머와 도트 은신처

## 들어간 것
- `focus.ts`, `decor.ts`: 집중 보상과 장식 규칙. 테스트는 `tests/focus.test.ts`
- `FocusTab.tsx`, `PixelRoom.tsx`: 집중 탭과 은신처 그림(캔버스 176x124)
- `src/pixel/sprites.ts`: 코드로 그린 **임시 도트**. 전부 교체 대상

## 다음 작업 1순위: 도트 교체
사용자가 현재 도트의 품질에 불만이 있다. 그림팩을 정하기 전에는 임의로 다시 그리지 말고 먼저 확인받는다.

1. 그림팩과 시점(옆면 또는 위에서 비스듬히)을 사용자가 고른다. 한 화면에 섞지 않는다.
2. PNG를 `public/sprites/`에 넣고, `PixelRoom`이 사각형 목록 대신 `drawImage`로 그리게 바꾼다. `imageSmoothingEnabled = false`.
3. 교체할 그림: 벽과 바닥, 시설 6종(bed, stove, workbench, infirmary, rain_collector, garden), 장식 7종(`DECOR`의 id), 사람 2명(의무병, 정비공. 둘 다 성인).
4. 그림 크기가 바뀌면 `FACILITY_SPRITES`의 좌표와 `SLOTS`의 자리도 맞춘다.
5. 이 저장소는 **공개**다. 재배포를 금지하는 그림팩은 커밋하지 않는다. 쓴 그림의 출처와 라이선스는 `docs/CREDITS.md`에 적는다.

## 남은 일
- 집중 종료 알림(웹 푸시)
- 분야별 단계(기록, 손질, 단련)의 실제 효과. 지금은 기록만 된다
- 서버 쪽 집중 정산. 지금은 데모 모드만 동작한다
