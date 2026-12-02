# images

인형이나 어린 양을 내 그림으로 바꿀 때 그림 파일을 이 폴더에 올립니다.

- 인형: `doll.png`. 배경이 투명한 세로로 긴 그림(가로 420 × 세로 636 정도), 얼굴이 위쪽에 오게 합니다.
- 어린 양: `lamb.png`. 배경이 투명한 그림(가로 208 × 세로 168 정도).

올린 뒤 `js/config.js`의 `IMAGES`에 경로를 적습니다.

```js
export const IMAGES = Object.freeze({
  doll: 'images/doll.png',
  lamb: 'images/lamb.png',
});
```

비우면(`''`) 그려 둔 기본 그림으로 돌아갑니다.
