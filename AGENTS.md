<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## 디자인 시스템

화면(UI)을 만들거나 고치기 전에 프로젝트 맨 위의 `DESIGN.md`를 읽고 그대로 따른다.

- 색·글자 크기·간격·모서리는 `src/app/globals.css`의 CSS 변수만 쓴다. 값을 화면 코드에 직접 쓰지 않는다.
- 부품은 `src/components/ui`의 것을 쓴다. 드롭다운은 브라우저 기본 `<select>` 대신 `<Select>`.
- 새 부품을 만들면 `DESIGN.md`의 부품 표와 `/design` 미리보기 화면(`src/components/design/DesignSystem.tsx`)에 추가한다.
- 화면을 바꾼 뒤에는 라이트·다크, 1440px·400px에서 확인한다.
