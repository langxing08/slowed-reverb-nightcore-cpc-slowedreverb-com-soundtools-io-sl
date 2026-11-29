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
- 2026-11-29 · Maker chose build: On the home tool (/), a first-time visitor can complete the real path end to end in both Chromium and WebKit: load a real MP3 (e.g. 5.4 MB / 224 s) with no erro — why: QA run run_8105134e-f65-infra-qa blocked on 11 findings, all in the built pages of SrvTool.tsx and none upstream: the pricing contract already sells "Files up to 200 MB" and "Save your presets" on Pro, so the defect is that the code never d (from run_8105134e-f65-infra-qa)
- 2026-11-29 · Slowed and Reverb 首屏工具的布局决定：手机端 lede/tagline 移到工具卡下方、文件载入前滑杆与格式选择器收进「More options」，保证 390px 首动作在上半屏、主按钮在首屏内；桌面端压缩工具卡（上传区 20px 内边距、波形 72px、滑杆行距 10px）使闭环含主按钮在 1440x900 内。 — why: draft-render 实测手机首动作 485px、主按钮 1515px、桌面按钮 905px 出屏，均判 tool-states 阻断。 (from run_e816705e-5e2-design)

## Open issues
_(none yet)_

## Lessons
- 2026-11-29 · QA tool-sample probe contract: terminal state = capability panel's data-state, exactly success/error; result text = first [data-tool-output] (success) or [data-tool-error]/[role=alert] (error); runAction presses the firs — why: Turns 8–10 spent three rounds on tool-sample failures misread as state bugs; verified against tool-sample-probe.generated.mjs and empirical Playwright tests. (from run_8105134e-f65)
- 2026-11-29 · 暗色工具站控件边界 #3A4A44 在 surface #182823 上只有 1.6:1，会被 controls:contrast 判阻断；本站统一改用 #6E857C。hover/pressed 需文字或底色明显变化（pill 单改 1px 边被 controls:answer 判发丝线）。 — why: 首页 draft-render 实测两个 controls 阻断项，均为暗色深底上低对比边界与 hover 无答复的通病。 (from run_e816705e-5e2-design)
