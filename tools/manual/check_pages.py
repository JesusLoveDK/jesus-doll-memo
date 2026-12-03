# 만든 PDF에 빈 쪽이 없는지 본다. make.cjs가 부른다.
# 쓰는 법: python3 check_pages.py 결과폴더
# 글이 쪽 끝에 딱 맞게 차면 그다음 쪽이 통째로 비어서 나올 수 있다(2026-12-03에 휴대폰 판의 '눌러 보는 한마디'에서 생겼다).
# 넘침과 빈 그림을 보는 다른 확인은 이것을 잡지 못하므로, 쪽마다 작은 그림으로 만들어 바탕과 다른 점이 거의 없는 쪽을 찾는다.
# poppler의 pdftoppm과 OpenCV(cv2)를 쓴다. 둘 중 하나라도 없으면 건너뛰고 0으로 끝난다.
import pathlib, shutil, subprocess, sys, tempfile

out = pathlib.Path(sys.argv[1])
try:
    import cv2
    import numpy as np
except ImportError:
    print('빈 쪽 확인: OpenCV(cv2)가 없어 건너뛴다')
    sys.exit(0)
if not shutil.which('pdftoppm'):
    print('빈 쪽 확인: pdftoppm이 없어 건너뛴다')
    sys.exit(0)

DPI = 40          # 빈 쪽인지만 보므로 작게 만든다
PAPER = 235       # 이보다 어두운 점을 '무언가 그려진 점'으로 센다(0~255)
MIN_INK = 0.0005  # 그려진 점이 쪽의 이 비율보다 적으면 빈 쪽으로 본다. 글 한 줄만 있어도 이보다 훨씬 많다

bad = 0
tmp = pathlib.Path(tempfile.mkdtemp())
for pdf in sorted(out.glob('*.pdf')):
    prefix = tmp / 'p'
    for old in tmp.glob('p-*.png'):
        old.unlink()
    subprocess.run(['pdftoppm', '-png', '-r', str(DPI), str(pdf), str(prefix)], check=True)
    pages = sorted(tmp.glob('p-*.png'))   # 쪽 번호는 자릿수를 맞춰 붙으므로 이름 순서가 쪽 순서다
    empty = []
    for n, png in enumerate(pages, 1):
        gray = cv2.imdecode(np.fromfile(str(png), dtype=np.uint8), cv2.IMREAD_GRAYSCALE)
        if float(np.mean(gray < PAPER)) < MIN_INK:
            empty.append(n)
    bad += len(empty)
    print(f'빈 쪽 확인: {pdf.name} {len(pages)}쪽,', f'{", ".join(map(str, empty))}쪽이 비어 있다  ✗' if empty else '빈 쪽 없음')
shutil.rmtree(tmp, ignore_errors=True)
sys.exit(1 if bad else 0)
