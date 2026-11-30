# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
- 2026-11-30 · Maker chose build: On /, a fresh platform real-use run finds and drives ALL FIVE tool surfaces end to end in both Chromium and WebKit: [data-capability="sr-nightcore"], [data-capa — why: QA run run_96a38ffd-0bc-infra-qa blocked on 13 findings with one cause: the frozen acceptance routing (done-criteria D02–D05, platform-measured) runs all five tools on the home page, but / mounts only sr-slowed-reverb — sr-nightcore/sr-sped (from run_96a38ffd-0bc-infra-qa)
- 2026-11-30 · 首页必须渲染全部五个工具表面（section[data-capability][data-operation]：sr-slowed-reverb、sr-nightcore、sr-sped-up、sr-daycore、sr-bass-boost），平台验收路由把五个工具都跑在 / 上；只在 /nightcore/ 等独立路由挂工具不算完成 D02–D05。首屏仍是 slowed+reverb 主工具（diff-1 一页一工具聚焦靠首屏保住 — why: QA 已 5 次报 real-use-run:sr-* 在 / 上找不到表面（run_96a38ffd-0bc 第 5 次）；完成标准 D02–D05 为平台测量、工程师不可改路由。run_659015e0 的修复只补了路由页，没补首页表面，等于没修中。 (from run_96a38ffd-0bc-infra-qa)
- 2026-11-30 · Maker chose build: On the slowed + reverb tool, a visitor on WebKit/Safari who selects WAV and renders gets the finished .wav file actually offered as a download, in a fresh repla — why: QA run run_40d44f28-57a-infra-qa blocked on exactly one real defect: in WebKit (Safari/iOS — Mac and iPhone visitors) the WAV export renders but no download is offered, the same hand-off that already delivers MP3. This is a pure frontend ex (from run_40d44f28-57a-infra-qa)
- 2026-11-30 · Maker chose build: All five planned tools exist and work end to end, in-browser, no upload: (1) A real /nightcore/ route with a [data-capability="sr-nightcore"] surface per tool-s — why: QA run run_659015e0-9c5-infra-qa blocked on 14 findings, all in the built frontend, none upstream: four of the five tools the approved identity, PRD, tool-specs.json and pricing copy promise (sr-nightcore D02, sr-sped-up D03, sr-daycore D04 (from run_659015e0-9c5-infra-qa)
- 2026-11-30 · The "20 free exports/month localStorage counter" decision (2026-11-29) is superseded: this build's pricing contract (v1.3) makes launch all-free with paid plans "coming soon", rejects launch ads, and parity line T6 requi — why: The counter was contract language of an earlier run's contract (run_aa8e56c9); the current approved contract (prd.md decision_log "上线全免费,付费延后", strategy v1.3) has no quota, and shipping a cap would break T6 "无注册、无付费墙、导出数量无站方上限" and make the site's free promise (from run_659015e0-9c5)
- 2026-11-29 · Maker chose build: On / and /pricing/, at every width from 320px up (320/360/390/430 checked), the page is no wider than the viewport: the FAQ answer blocks (details.faq and their — why: QA run run_aa8e56c9-fd4-infra-qa blocked on 7 findings, all in the built frontend of / and /pricing/: (a) FAQ answer blocks render at a fixed ~500px, pushing both pages to 516px at every phone breakpoint (320/360/390/430) with text cut off (from run_aa8e56c9-fd4-infra-qa)
- 2026-11-29 · Slowed and Reverb 首屏工具的布局决定：手机端 lede/tagline 移到工具卡下方、文件载入前滑杆与格式选择器收进「More options」，保证 390px 首动作在上半屏、主按钮在首屏内；桌面端压缩工具卡（上传区 20px 内边距、波形 72px、滑杆行距 10px）使闭环含主按钮在 1440x900 内。 — why: draft-render 实测手机首动作 485px、主按钮 1515px、桌面按钮 905px 出屏，均判 tool-states 阻断。 (from run_e816705e-5e2-design)

## Open issues
- 2026-11-30 · QA keeps finding [tool.sr-slowed-reverb.example-marker]: qa-agent:/: [launch tool] [done D10] The tool's example control is real and properly licensed (public-domain 1907 recording) but unmarked: the "Load the sample son — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_96a38ffd-0bc-infra-qa)
- 2026-11-30 · QA keeps finding: real-use-run:sr-nightcore: no tool surface [data-capability="sr-nightcore"] on /, in Chromium — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 5×] (from run_96a38ffd-0bc-infra-qa)
- 2026-11-30 · QA keeps finding: real-use-download:sr-slowed-reverb:wav: the result is described as WAV but no WAV download was offered, in WebKit — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_40d44f28-57a-infra-qa)

## Lessons
- 2026-11-30 · Code-fired downloads (blob + anchor.click) in WebKit: attach the anchor to the document before clicking, never revoke the blob near the click (defer a superseded URL ~60 s, never the current one), and keep the panel in i — why: QA blocked two rounds on "WAV renders but no download offered" in WebKit while Chromium passed every time; the render was never at fault — the success state simply outran WebKit's download event. (from run_96a38ffd-0bc)
- 2026-11-30 · WebKit/Safari drops blob downloads triggered from a detached anchor or after an immediate URL.revokeObjectURL: the download helper must append the anchor to the DOM, set a real download attribute with the filename, and d — why: real-use-download:sr-slowed-reverb:wav blocked two QA rounds (m1hdad): the render finishes but no .wav is offered in WebKit while MP3 downloads fine — the hand-off, not the render, was the cause. (from run_40d44f28-57a-infra-qa)
- 2026-11-30 · 深夜蓝主题下控件描边 #3a526e 在 #102741/#16304d 上实测仅 1.6–1.8:1，不达非文字 3:1：拖放区/次按钮/下拉框描边一律用 #6b8bb0，hover 底 #1d3d63、active 底 #0d1f34；空态不得露出导出格式选择器。 — why: 首页 draft-render 量出 controls:contrast 与 controls:answer 阻断（次按钮 hover ΔE 0.0）；tool-states:empty-state 命中空态露出 Export format。 (from run_5435bdb8-deb-design)
- 2026-11-29 · 固定像素宽度的内容块（如 500px 的 FAQ 答案块）在手机断点把整页撑到 516px、文字被裁掉：页面正文/内容块一律随列宽流动（width:100% / max-width:100%），不做固定 px 宽。修复后需在 320/360/390/430 四个断点量 scrollWidth ≤ viewport。 — why: run_aa8e56c9-fd4-infra-qa 五条横向溢出阻断同源于 / 与 /pricing/ 的 details.faq 固定 500px 宽（QA 重放复现）。 (from run_aa8e56c9-fd4-infra-qa)
- 2026-11-29 · QA tool-sample probe contract: terminal state = capability panel's data-state, exactly success/error; result text = first [data-tool-output] (success) or [data-tool-error]/[role=alert] (error); runAction presses the firs — why: Turns 8–10 spent three rounds on tool-sample failures misread as state bugs; verified against tool-sample-probe.generated.mjs and empirical Playwright tests. (from run_8105134e-f65)
- 2026-11-29 · 暗色工具站控件边界 #3A4A44 在 surface #182823 上只有 1.6:1，会被 controls:contrast 判阻断；本站统一改用 #6E857C。hover/pressed 需文字或底色明显变化（pill 单改 1px 边被 controls:answer 判发丝线）。 — why: 首页 draft-render 实测两个 controls 阻断项，均为暗色深底上低对比边界与 hover 无答复的通病。 (from run_e816705e-5e2-design)
