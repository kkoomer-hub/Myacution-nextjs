/* =========================================================
   fix-export-segments.mjs — 정적 내보내기 후처리 (Windows 전용 문제 보정)

   Next.js 16.5는 out/에 프리페치용 세그먼트 파일을 `__next.list.__PAGE__.txt` 같은
   평평한 이름으로 써야 하는데, Windows에서는 경로 구분자(\)를 바꾸지 못해
   `__next.list/__PAGE__.txt`처럼 폴더로 써 버린다. 그러면 브라우저의 프리페치 요청이
   404가 된다 (화면은 동작하지만 콘솔에 오류가 남는다).
   이 스크립트는 그런 폴더를 찾아 원래 이름으로 펴 준다. macOS·Linux에서는 할 일이 없다.
   ========================================================= */
import { readdirSync, renameSync, rmdirSync, statSync } from 'node:fs';
import path from 'node:path';

const OUT = path.resolve(import.meta.dirname, '..', 'out');
let moved = 0;

function filesUnder(dir, rel = []) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? filesUnder(full, [...rel, name]) : [{ full, rel: [...rel, name] }];
  });
}

/** 빈 폴더를 안쪽부터 지운다.
 *  fs.rmSync(recursive)는 한글이 든 경로에서 Node 24(Windows)를 비정상 종료시키는 경우가 있어 쓰지 않는다. */
function removeEmptyDirs(dir) {
  for (const name of readdirSync(dir)) removeEmptyDirs(path.join(dir, name));
  rmdirSync(dir);
}

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (!statSync(full).isDirectory()) continue;
    if (name.startsWith('__next.')) {
      for (const f of filesUnder(full)) {
        renameSync(f.full, path.join(dir, [name, ...f.rel].join('.')));
        moved++;
      }
      removeEmptyDirs(full);
    } else {
      walk(full);
    }
  }
}

walk(OUT);
if (moved) console.log(`fix-export-segments: 세그먼트 파일 ${moved}개 이름 보정`);
