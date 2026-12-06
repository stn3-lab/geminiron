"use strict";var GeminIronCockpitBundle=(()=>{var Kt=Object.defineProperty;var Rr=Object.getOwnPropertyDescriptor;var Er=Object.getOwnPropertyNames;var Lr=Object.prototype.hasOwnProperty;var Ar=(t,e)=>{for(var i in e)Kt(t,i,{get:e[i],enumerable:!0})},Pr=(t,e,i,n)=>{if(e&&typeof e=="object"||typeof e=="function")for(let r of Er(e))!Lr.call(t,r)&&r!==i&&Kt(t,r,{get:()=>e[r],enumerable:!(n=Rr(e,r))||n.enumerable});return t};var Or=t=>Pr(Kt({},"__esModule",{value:!0}),t);var Ll={};Ar(Ll,{GeminIronCockpitElement:()=>bt,HttpCockpitAdapter:()=>We,registerCockpitElement:()=>ji,withWidgetEvents:()=>Mr});var Q={dsh:{id:"dsh",displayName:"DeepSeek Harness",badge:"DSH",provider:"deepseek",hue:"#4D6BFE",accent:"#9DB4FF"},claude:{id:"claude",displayName:"Claude Code",badge:"Claude",provider:"anthropic",hue:"#D97757",accent:"#F4B79A"},codex:{id:"codex",displayName:"Codex CLI",badge:"Codex",provider:"openai",hue:"#10A37F",accent:"#7BE3C4"},agy:{id:"agy",displayName:"Antigravity",badge:"AGY",provider:"google",hue:"#4796E3",accent:"#A78BFA"}};var $r="dsh",Ir={dsh:"dsh","deepseek-harness":"dsh",deepseek_harness:"dsh","deepseek harness":"dsh",deepseek:"dsh",claude:"claude","claude-code":"claude",claude_code:"claude",anthropic:"claude",codex:"codex","codex-cli":"codex",openai:"codex",agy:"agy",google:"agy",gemini:"agy",antigravity:"agy",orchestrator:"agy"};function Ce(t){let e=t.trim().toLowerCase();return Ir[e]??$r}function Hr(t){return Q[Ce(t)]}function De(t){return Hr(t).badge}var Di={"app.name":"GeminIron","app.session":"\u5F53\u524D\u4F1A\u8BDD","app.currentSession":"\u5F53\u524D\u4F1A\u8BDD","session.switch":"\u5207\u6362\u4F1A\u8BDD","session.auto":"\u81EA\u52A8\u8DDF\u968F\u5F53\u524D\u4F1A\u8BDD","session.recent":"\u6700\u8FD1\u4F1A\u8BDD","session.none":"\u6682\u65E0\u53EF\u5207\u6362\u7684\u4F1A\u8BDD","session.jobCount":"{n} \u4E2A\u5B50\u4EE3\u7406","unbound.title":"\u7B49\u5F85\u7ED1\u5B9A\u5F53\u524D\u4F1A\u8BDD","unbound.body":"\u8FD9\u662F\u624B\u52A8\u6253\u5F00\u7684\u4FA7\u8FB9\u9762\u677F\u3002\u5728\u5DE6\u4FA7\u53D1\u9001\u4E00\u6761\u6D88\u606F\u5373\u53EF\u81EA\u52A8\u7ED1\u5B9A\uFF0C\u6216\u8005\u5728\u4E0B\u9762\u9009\u62E9\u4E00\u4E2A\u6700\u8FD1\u4F1A\u8BDD\u3002","unbound.or":"\u6216","unbound.pick":"\u9009\u62E9\u4E00\u4E2A\u6700\u8FD1\u4F1A\u8BDD","unbound.listening":"\u6B63\u5728\u7B49\u5F85\u5DE6\u4FA7\u4F1A\u8BDD\u7684\u6D3B\u52A8\u2026","tab.cockpit":"\u9A7E\u9A76\u8231","tab.trajectory":"\u8F68\u8FF9","tab.stats":"\u7EDF\u8BA1","view.starMap":"\u25CE \u661F\u56FE","view.graph":"\u2387 \u8C31\u7CFB","view.starMapShort":"\u661F\u56FE","view.graphShort":"\u8C31\u7CFB","view.settings":"\u8BBE\u7F6E","view.refresh":"\u5237\u65B0","view.back":"\u2190 \u8FD4\u56DE","live.idle":"\u7A7A\u95F2","live.running":"\u8FD0\u884C\u4E2D","live.pending":"\u5F85\u63A5\u7EED","pending.title":"\u5DF2\u5B8C\u6210 \xB7 \u5F85\u5904\u7406","pending.item":"1 \u9879\u5DF2\u5B8C\u6210\u5F85\u5904\u7406","pending.summary":"{n} \u9879\u5DF2\u5B8C\u6210\u5F85\u5904\u7406","pending.report":"\u6C47\u62A5\u7ED9\u4E3B\u8111","pending.reportShort":"\u6C47\u62A5","pending.reportAll":"\u5168\u90E8\u6C47\u62A5","pending.dismiss":"\u5FFD\u7565","pending.dismissAll":"\u5168\u90E8\u5FFD\u7565","pending.dismissItem":"\u5FFD\u7565\u6B64\u9879","pending.expand":"\u5C55\u5F00\u5F85\u5904\u7406\u4EFB\u52A1","pending.collapse":"\u6536\u8D77\u5F85\u5904\u7406\u4EFB\u52A1","pending.untitled":"\u5DF2\u5B8C\u6210\u4EFB\u52A1","pending.awaitingShort":"\u6709\u5F85\u5904\u7406\u6C47\u62A5\uFF0C\u7B49\u5F85\u4F60\u786E\u8BA4","pending.failedReport":"\u6C47\u62A5\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002","pending.failedDismiss":"\u64CD\u4F5C\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002","live.title":"\u5F53\u524D\u4F1A\u8BDD\u72B6\u6001","common.on":"\u5F00","common.off":"\u5173","common.auto":"\u81EA\u52A8","common.none":"\u65E0","common.unknown":"\u672A\u77E5","common.loading":"\u52A0\u8F7D\u4E2D\u2026","common.retry":"\u91CD\u8BD5","common.refresh":"\u5237\u65B0","common.close":"\u5173\u95ED","common.cancel":"\u53D6\u6D88","common.save":"\u4FDD\u5B58","common.recheck":"\u91CD\u65B0\u68C0\u6D4B","common.minutes":"{n} \u5206\u949F","common.tokens":"token","common.files":"{n} \u4E2A\u6587\u4EF6","common.waiting":"\u7B49\u5F85\u9996\u4E2A\u4EFB\u52A1\u2026","scorecard.label":"\u7701\u6D41\u6210\u7EE9\u5355","scorecard.brain":"\u4E3B\u8111 \xB7 AGY","scorecard.subagents":"\u5B50\u4EE3\u7406","scorecard.cacheHit":"\u7F13\u5B58\u547D\u4E2D {pct}%","scorecard.cacheHitNone":"\u7F13\u5B58\u547D\u4E2D --","scorecard.meta":"{subagents} \xB7 {tools}","scorecard.oneSubagent":"1 \u4E2A\u5B50\u4EE3\u7406","scorecard.subagentCount":"{n} \u4E2A\u5B50\u4EE3\u7406","scorecard.oneTool":"1 \u6B21\u5DE5\u5177","scorecard.tools":"{n} \u6B21\u5DE5\u5177","scorecard.oneTurn":"1 \u8F6E\u5BF9\u8BDD","scorecard.turns":"{n} \u8F6E\u5BF9\u8BDD","scorecard.delegated":"\u6D3E\u53D1 {n} \u6B21\u5B50\u4EE3\u7406","scorecard.delegatedOne":"\u6D3E\u53D1 1 \u6B21\u5B50\u4EE3\u7406","scorecard.brainMeta":"{turns} \xB7 {delegated}","scorecard.brainMetaNoSubagents":"{turns} \xB7 \u672A\u6D3E\u53D1\u5B50\u4EE3\u7406","scorecard.empty":"\u7B49\u5F85\u9996\u4E2A\u4EFB\u52A1\u2026","scorecard.tip":"\u540C\u4E00\u523B\u5EA6\u5BF9\u7167\u4E3B\u8111\u4E0E\u5B50\u4EE3\u7406\u7684\u771F\u5B9E token \u6D88\u8017","context.badge":"{pct}% \xB7 {tokens}","context.ttlPill":"TTL {n}m","context.used":"\u5DF2\u7528","context.limit":"\u4E0A\u9650","context.buckets":"\u6784\u6210","context.ttlRemaining":"\u7F13\u5B58 TTL \u9884\u8BA1\u5269\u4F59","context.warnThreshold":"\u9884\u8B66\u9608\u503C","context.criticalThreshold":"\u4E34\u754C\u9608\u503C","context.compact":"\u4E0A\u4E0B\u6587\u5DF2\u8FC7\u9884\u8B66\u7EBF\uFF0C\u5EFA\u8BAE\u5C3D\u5FEB\u6267\u884C /compact \u7CBE\u7B80\u4F1A\u8BDD\u3002","context.compactCritical":"\u4E0A\u4E0B\u6587\u63A5\u8FD1\u4E0A\u9650\uFF0C\u8BF7\u7ACB\u5373\u6267\u884C /compact \u6216\u6536\u53E3\u5F53\u524D\u4EFB\u52A1\u3002","context.noData":"\u6682\u672A\u8BFB\u53D6\u5230\u4E0A\u4E0B\u6587\u9065\u6D4B","context.arc":"\u4E3B\u8111\u4E0A\u4E0B\u6587\u5360\u7528","context.ttlExpired":"\u5DF2\u8FC7\u671F","context.bucket.messages":"\u5BF9\u8BDD\u6D88\u606F","context.bucket.system_prompt":"\u7CFB\u7EDF\u63D0\u793A","context.bucket.system_tools":"\u5185\u7F6E\u5DE5\u5177","context.bucket.mcp_tools":"MCP \u5DE5\u5177","context.bucket.skills":"\u6280\u80FD","context.bucket.rules_memory":"\u89C4\u5219\u4E0E\u8BB0\u5FC6","context.bucket.memory_files":"\u8BB0\u5FC6\u6587\u4EF6","context.bucket.host_context":"\u5BBF\u4E3B\u4E0A\u4E0B\u6587","star.settled":"\u5DF2\u6C89\u6DC0","star.settledCount":"\u5DF2\u6C89\u6DC0 \xB7 {n}","star.openGraph":"\u70B9\u51FB\u5C55\u5F00/\u6536\u8D77\u8C31\u7CFB \u203A","star.empty":"\u63D0\u51FA\u9700\u6C42\u540E\uFF0C\u4E3B\u8111\u4F1A\u5728\u8FD9\u91CC\u6D3E\u53D1\u5B50\u4EE3\u7406","star.active":"\u6D3B\u8DC3","star.attention":"\u5F85\u5904\u7406","star.settledGem":"\u5DF2\u6C89\u6DC0","star.hoverHint":"\u60AC\u505C\u9884\u89C8 \xB7 \u70B9\u51FB\u8282\u70B9\u67E5\u770B\u8C31\u7CFB","status.running":"\u8FD0\u884C\u4E2D","status.queued":"\u6392\u961F\u4E2D","status.verifying":"\u9A8C\u8BC1\u4E2D","status.succeeded":"\u5DF2\u5B8C\u6210","status.completed":"\u5DF2\u5B8C\u6210","status.cancelled":"\u5DF2\u53D6\u6D88","status.failed":"\u5931\u8D25","status.attention":"\u5F85\u5904\u7406","status.resolved":"\u5DF2\u89E3\u51B3","status.archived":"\u5DF2\u5F52\u6863","status.dismissed":"\u5DF2\u5FFD\u7565","status.superseded":"\u65E7\u6279\u6B21\u5F52\u6863","status.retry":"\u91CD\u8BD5\u89E3\u51B3","status.downstream":"\u4E3B\u8111\u4FEE\u590D","status.pendingReview":"\u5F85\u5BA1\u67E5","status.reviewing":"\u5BA1\u67E5\u4E2D","status.approved":"\u5BA1\u67E5\u901A\u8FC7","status.crossApproved":"\u8DE8\u5BA1\u901A\u8FC7","status.changesRequested":"\u5F85\u4FEE\u6539","status.brainFixed":"\u5DF2\u7531\u4E3B\u8111\u4FEE\u590D","status.brainResolved":"\u4E3B\u8111\u5DF2\u88C1\u5B9A\u89E3\u51B3","status.batchProgressed":"\u6279\u6B21\u5DF2\u63A8\u8FDB\u89E3\u51B3","status.crossRejected":"\u8DE8\u5BA1\u6253\u56DE","popover.executor":"\u6267\u884C\u5668","popover.model":"\u6A21\u578B","popover.status":"\u72B6\u6001","popover.review":"\u5BA1\u67E5","popover.elapsed":"\u8017\u65F6","popover.tokens":"Token","popover.cache":"\u7F13\u5B58","popover.attempts":"\u7EED\u8DD1","popover.attempt":"\u7B2C {n} \u8F6E","graph.runs":"{n} \u8F6E","graph.runsTitle":"\u5171\u6267\u884C {n} \u8F6E\uFF08\u542B\u7EED\u8DD1/\u4FEE\u590D\uFF09","graph.runLabel":"\u7B2C {n} \u8F6E","popover.summary":"\u6458\u8981","popover.noSummary":"\u8BE5\u4EFB\u52A1\u6682\u672A\u7559\u4E0B\u6458\u8981\u3002","popover.files":"\u6539\u52A8\u6587\u4EF6","popover.filesSummary":"+{add} -{del} \xB7 {n} \u4E2A\u6587\u4EF6","popover.noFiles":"\u672A\u4FEE\u6539\u6587\u4EF6","popover.dismiss":"\u6807\u8BB0\u5DF2\u89E3\u51B3 / \u5F52\u6863","popover.openFile":"\u5728\u53F3\u4FA7\u6253\u5F00","failure.duration.sec":"{n} \u79D2","failure.duration.min":"{n} \u5206\u949F","failure.duration.hour":"{h} \u5C0F\u65F6 {m} \u5206","failure.timedOut":"\u8FD0\u884C\u6EE1 {duration}\u8D85\u65F6","failure.idleTimeout":"\u7A7A\u95F2 {duration}\u65E0\u8F93\u51FA","failure.loopGuard":"\u89E6\u53D1\u5FAA\u73AF\u4FDD\u62A4\uFF0C\u5DF2\u6682\u505C","failure.failed":"\u6267\u884C\u5931\u8D25","failure.cancelled":"\u4EFB\u52A1\u5DF2\u53D6\u6D88","failure.touchedFiles":"\u5DF2\u6539\u52A8\u4EE3\u7801","failure.noTouchedFiles":"\u672A\u6539\u52A8\u4EE3\u7801","failure.headline":"{reason}\uFF08{touched}\uFF09","failure.hint":"\u53EF\u8BA9\u4E3B\u8111\u7EE7\u7EED\u5904\u7406\uFF0C\u70B9\u51FB\u4E0B\u65B9\u5C55\u5F00\u8BE6\u60C5","failure.graphHint":"\u53EF\u8BA9\u4E3B\u8111\u7EE7\u7EED\u5904\u7406\uFF0C\u6216\u5728\u6B64\u6807\u8BB0\u5DF2\u89E3\u51B3","popover.dependsOn":"\u524D\u7F6E\u4F9D\u8D56","popover.blocks":"\u4E0B\u6E38\u4EFB\u52A1","popover.noLinked":"\u6682\u65E0\u5173\u8054\u4EFB\u52A1","popover.archived":"\u5DF2\u5F52\u6863","popover.attentionResolved":"\u5DF2\u6807\u8BB0\u4E3A\u89E3\u51B3","graph.trunk":"\u4E3B\u4F1A\u8BDD","graph.title":"\u6267\u884C\u8C31\u7CFB","graph.toggle":"\u5C55\u5F00/\u6536\u8D77\u6267\u884C\u8C31\u7CFB","graph.taskCount":"{n} \u4E2A\u4EFB\u52A1","graph.brainIdle":"\u4E3B\u8111 \xB7 \u7A7A\u95F2","graph.brainWorking":"\u4E3B\u8111 \xB7 \u5DE5\u4F5C\u4E2D","graph.brainWarning":"\u4E3B\u8111 \xB7 \u9884\u8B66","graph.brainError":"\u4E3B\u8111 \xB7 \u5F85\u5904\u7406","graph.branch":"\u5B50\u4EE3\u7406\u5206\u652F","graph.depends":"\u4F9D\u8D56","graph.review":"\u8DE8\u5BA1","graph.lane":"\u6CF3\u9053 {n}","graph.empty":"\u8FD8\u6CA1\u6709\u53EF\u5C55\u793A\u7684\u4EFB\u52A1\u8C31\u7CFB","graph.expand":"\u5C55\u5F00\u8BE6\u60C5","graph.collapse":"\u6536\u8D77\u8BE6\u60C5","graph.verification":"\u9A8C\u6536\u68C0\u67E5","graph.files":"\u6539\u52A8\u6587\u4EF6","graph.filesToggle":"\u6539\u52A8\u4E86 {n} \u4E2A\u6587\u4EF6","graph.noChecks":"\u6682\u65E0\u9A8C\u6536\u6570\u636E","graph.check.tests":"\u5355\u6D4B","graph.check.typecheck":"\u7C7B\u578B\u68C0\u67E5","graph.check.build":"\u6784\u5EFA","graph.check.lint":"\u89C4\u8303\u68C0\u67E5","graph.check.diffScope":"\u8303\u56F4","graph.check.diff_scope":"\u8303\u56F4","settings.title":"\u8BBE\u7F6E","settings.subtitle":"0 Token \u5373\u65F6\u751F\u6548 \xB7 \u81EA\u52A8\u8DDF\u968F\u5BBF\u4E3B","settings.appearance.title":"\u5916\u89C2","settings.appearance.auto":"\u5DF2\u81EA\u52A8\u8DDF\u968F Antigravity \xB7 {theme}","settings.appearance.dark":"\u6DF1\u8272","settings.appearance.light":"\u6D45\u8272","settings.appearance.hint":"\u4E3B\u9898\u7531\u5BBF\u4E3B\u4E0A\u4E0B\u6587\u5B9E\u65F6\u540C\u6B65\uFF0C\u4E0D\u63D0\u4F9B\u624B\u52A8\u5207\u6362\u3002","settings.granularity.title":"\u8C03\u5EA6\u7C92\u5EA6","settings.granularity.coarse":"\u7C97\u653E","settings.granularity.balanced":"\u5747\u8861","settings.granularity.fine":"\u7CBE\u7EC6","settings.granularity.hint.coarse":"\u6307\u5BFC\u5927\u8111\u62C6\u5206\u4EFB\u52A1\u7684\u7C92\u5EA6\uFF1A\u5F3A\u8026\u5408\u4EFB\u52A1\u4EA4\u7ED9\u5355\u4E2A\u6267\u884C\u5668\u7AEF\u5230\u7AEF\u5B8C\u6210\u3002","settings.granularity.hint.balanced":"\u6307\u5BFC\u5927\u8111\u62C6\u5206\u4EFB\u52A1\u7684\u7C92\u5EA6\uFF1A\u6309\u6A21\u5757\u3001\u524D\u540E\u7AEF\u4E0E\u5BA1\u67E5\u7684\u81EA\u7136\u8FB9\u754C\u62C6\u5206\u3002","settings.granularity.hint.fine":"\u6307\u5BFC\u5927\u8111\u62C6\u5206\u4EFB\u52A1\u7684\u7C92\u5EA6\uFF1A\u62C6\u6210\u6700\u5C0F\u72EC\u7ACB\u6539\u52A8\uFF0C\u6700\u5927\u5316\u5E76\u884C\u4E0E\u77ED\u4E0A\u4E0B\u6587\u3002","settings.env.locked":"\u7531\u73AF\u5883\u53D8\u91CF {env} \u9501\u5B9A","settings.context.title":"\u4E0A\u4E0B\u6587\u9884\u8B66","settings.context.warn":"\u9884\u8B66 %","settings.context.critical":"\u4E34\u754C %","settings.context.hint":"\u9884\u8B66 30\u201390%\uFF0C\u4E34\u754C 40\u201398%\uFF1B\u4E25\u91CD\u9608\u503C\u81F3\u5C11\u9AD8\u4E8E\u9884\u8B66\u9608\u503C 5%\u3002","settings.ttl.title":"TTL \u7F13\u5B58\u9884\u8B66\uFF08\u4F30\u7B97\uFF09","settings.ttl.enable":"\u542F\u7528 TTL \u9884\u8B66","settings.ttl.minutes":"\u4F30\u7B97 TTL \u7A97\u53E3","settings.ttl.hint":"\u4EC5\u6309\u7A7A\u95F2\u65F6\u95F4\u4F30\u7B97\u7F13\u5B58\u5269\u4F59\u5BFF\u547D\uFF0C\u907F\u514D\u989D\u5916\u8BF7\u6C42\u3002","settings.agents.title":"\u672C\u5730 Agent \u72B6\u6001","settings.agents.available":"\u53EF\u7528","settings.agents.unavailable":"\u4E0D\u53EF\u7528","settings.agents.version":"\u7248\u672C","settings.agents.default":"\u9ED8\u8BA4","settings.agents.defaultActive":"\u2713 \u9ED8\u8BA4","settings.agents.setDefault":"\u8BBE\u4E3A\u9ED8\u8BA4","settings.agents.defaultHint":"\u4EC5\u53EF\u9009\u7528\u5DF2\u68C0\u6D4B\u5230\u7684\u6267\u884C\u5668\u3002","settings.sidebar.title":"\u5DE6\u4FA7\u4F1A\u8BDD\u6807\u9898","settings.sidebar.toggle":"\u663E\u793A\u4EFB\u52A1\u72B6\u6001\u524D\u7F00","settings.sidebar.hint":"\u8FD0\u884C\u4E2D\u663E\u793A \u26A1\uFF0C\u5F85\u5904\u7406\u663E\u793A \u{1F534}\uFF0C\u6709\u5F85\u5904\u7406\u6C47\u62A5\u663E\u793A \u{1F514}\uFF1B\u5173\u95ED\u540E\u7ACB\u5373\u79FB\u9664\u5DF2\u6258\u7BA1\u524D\u7F00\u5E76\u6062\u590D\u539F\u6807\u9898\u3002","settings.developer.title":"\u5F00\u53D1\u8005\u5DE5\u5177","settings.developer.showTabs":"\u663E\u793A\u300C\u8F68\u8FF9\u300D\u4E0E\u300C\u7EDF\u8BA1\u300D\u6807\u7B7E\u9875","settings.developer.hint":"\u9ED8\u8BA4\u9690\u85CF\uFF0C\u4FDD\u6301\u9A7E\u9A76\u8231\u6781\u7B80\uFF1B\u5F00\u542F\u540E\u53EF\u68C0\u67E5\u8F68\u8FF9\u4E0E\u7EDF\u8BA1\u3002","settings.language.title":"\u754C\u9762\u8BED\u8A00","settings.language.auto":"\u8DDF\u968F\u7CFB\u7EDF","settings.language.zh":"\u7B80\u4F53\u4E2D\u6587","settings.language.en":"English","settings.language.hint":"\u5207\u6362\u540E\u6574\u4E2A\u4FA7\u8FB9\u680F\u7ACB\u5373\u751F\u6548\u3002","settings.guards.title":"Hook \u5B89\u5168\u62A4\u680F","settings.guards.strict":"\u4E25\u683C\u59D4\u6D3E\uFF08\u7981\u6B62 AGY \u76F4\u63A5\u6539\u4EE3\u7801\uFF09","settings.guards.poll":"\u8F6E\u8BE2\u62A4\u680F\uFF08\u62E6\u622A\u65E5\u5FD7\u76F4\u8BFB\u4E0E\u8F6E\u8BE2\u5FAA\u73AF\uFF09","settings.guards.hint":"\u6539\u52A8\u5199\u5165 config.json\uFF0C\u4E0B\u4E00\u4E2A Hook \u8C03\u7528\u7ACB\u5373\u751F\u6548\uFF0C\u65E0\u9700\u91CD\u542F\u3002","settings.reset.button":"\u6062\u590D\u9ED8\u8BA4","settings.reset.confirm":"\u786E\u8BA4\u6062\u590D\u9ED8\u8BA4\uFF1F","settings.reset.cancel":"\u53D6\u6D88","settings.reset.done":"\u5DF2\u6062\u590D\u9ED8\u8BA4\u8BBE\u7F6E","settings.reset.confirmHint":"\u518D\u6B21\u70B9\u51FB\u786E\u8BA4\u6062\u590D\u9ED8\u8BA4","settings.reset.hint":"\u4EC5\u91CD\u7F6E\u672A\u88AB\u73AF\u5883\u53D8\u91CF\u9501\u5B9A\u7684\u8BBE\u7F6E\uFF0C\u5176\u4ED6\u914D\u7F6E\u9879\u4FDD\u6301\u539F\u6837\u3002","trajectory.kind.user":"\u7528\u6237","trajectory.kind.assistant":"\u6D88\u606F","trajectory.kind.tool":"\u5DE5\u5177","trajectory.kind.subtool":"\u5B50\u8C03\u7528","trajectory.kind.system":"\u7CFB\u7EDF","trajectory.kind.compaction":"\u538B\u7F29","trajectory.kind.error":"\u9519\u8BEF","trajectory.failed":"\u8F68\u8FF9\u8BF7\u6C42\u672A\u6210\u529F\u5B8C\u6210","trajectory.mode.sequence":"\u7B49\u5BBD","trajectory.mode.duration":"\u76F8\u5BF9\u65F6\u957F \xB7 \u7A7A\u95F2\u5DF2\u538B\u7F29","trajectory.mode.time":"\u65F6\u95F4\u70B9 \xB7 \u771F\u5B9E\u65F6\u95F4","trajectory.mode.actual":"\u771F\u5B9E\u65F6\u957F \xB7 \u771F\u5B9E\u65F6\u95F4","trajectory.toolbar":"\u8F68\u8FF9\u5DE5\u5177\u680F","trajectory.duration":"\u65F6\u957F","trajectory.durationTitle":"\u6309\u8BB0\u5F55\u65F6\u957F\u6216\u7B49\u5BBD\u6B21\u6570\u7ED8\u5236\u65F6\u95F4\u8F74","trajectory.actualTime":"\u5B9E\u9645\u65F6\u95F4","trajectory.actualTimeTitle":"\u4FDD\u7559\u8BB0\u5F55\u4E4B\u95F4\u7684\u771F\u5B9E\u7A7A\u95F2\u95F4\u9694\uFF1B\u5173\u95ED\u65F6\u538B\u7F29\u7A7A\u95F2","trajectory.toggleTurns":"\u8F6E\u6B21","trajectory.toggleTurnsTitle":"\u6536\u8D77\u6216\u5C55\u5F00\u6240\u6709\u8F6E\u6B21","trajectory.zoomOut":"\u7F29\u5C0F\u65F6\u95F4\u8F74","trajectory.zoomIn":"\u653E\u5927\u65F6\u95F4\u8F74","trajectory.zoomReset":"\u91CD\u7F6E\u65F6\u95F4\u8F74\u7F29\u653E\uFF08\u4E5F\u53EF\u53CC\u51FB\uFF09","trajectory.toggleCalls":"\u8C03\u7528","trajectory.toggleCallsTitle":"\u6536\u8D77\u6216\u5C55\u5F00\u5DE5\u5177\u7ED3\u679C","trajectory.toggleSubcalls":"\u5B50\u8C03\u7528","trajectory.toggleSubcallsTitle":"\u6536\u8D77\u6216\u5C55\u5F00\u5B50\u8C03\u7528","trajectory.search":"\u641C\u7D22\u8F68\u8FF9","trajectory.timelineOverview":"\u65F6\u95F4\u8F74\u6982\u89C8","trajectory.eventDetail":"\u4E8B\u4EF6\u8BE6\u60C5","trajectory.closeDetail":"\u5173\u95ED\u8BE6\u60C5","trajectory.showingCache":"\u663E\u793A\u7F13\u5B58\uFF0C\u6B63\u5728\u8BFB\u53D6\u6700\u65B0\u8F68\u8FF9\u2026","trajectory.noHostChannel":"\u5BBF\u4E3B\u5C1A\u672A\u8FDE\u63A5\u8F68\u8FF9\u6570\u636E\u901A\u9053","trajectory.hostNoChannel":"\u5BBF\u4E3B\u6682\u672A\u63D0\u4F9B\u8F68\u8FF9\u6570\u636E\u901A\u9053","trajectory.loadingOlder":"\u52A0\u8F7D\u66F4\u65E9\u7684\u5386\u53F2\u2026","trajectory.loading":"\u6B63\u5728\u8BFB\u53D6\u8F68\u8FF9\u2026","trajectory.emptyEvents":"\u6682\u65E0\u4E8B\u4EF6","trajectory.emptyTiming":"\u6682\u65E0\u8BA1\u65F6\u6570\u636E","trajectory.timeline":"\u65F6\u95F4\u8F74","trajectory.input":"\u8F93\u5165","trajectory.model":"\u6A21\u578B","trajectory.toolLane":"\u5DE5\u5177","trajectory.trackTitle":"\u6EDA\u8F6E\u7F29\u653E \xB7 \u53F3\u952E\u62D6\u52A8\u5E73\u79FB \xB7 \u62D6\u62FD\u6846\u9009 \xB7 \u53CC\u51FB\u91CD\u7F6E","trajectory.eventTimeline":"\u4E8B\u4EF6\u65F6\u95F4\u8F74","trajectory.eventsCount":"{n} \u4E2A\u4E8B\u4EF6","trajectory.zoomed":"\u5DF2\u653E\u5927","trajectory.zoomedBy":"\u5DF2\u7F29\u653E {duration}","trajectory.noMatch":"\u6CA1\u6709\u5339\u914D\u7684\u4E8B\u4EF6","trajectory.noSession":"\u6682\u65E0\u53EF\u8BFB\u53D6\u7684\u4F1A\u8BDD","trajectory.collapsedRows":"\u5DF2\u6536\u8D77 {n} \u884C","trajectory.thisTurn":"\u672C\u8F6E","trajectory.betweenTurns":"\u8F6E\u6B21\u5916","trajectory.turnNumber":"\u7B2C {n} \u8F6E","trajectory.rowMeta":"{n} \u884C \xB7 {context} \u4E0A\u4E0B\u6587 \xB7 {output} \u8F93\u51FA \xB7 \u2248{duration}","trajectory.loadingShort":"\u52A0\u8F7D\u4E2D\u2026","trajectory.loadOlder":"\u52A0\u8F7D\u66F4\u65E9\u7684\u5386\u53F2","trajectory.callsCount":"{n} \u4E2A\u8C03\u7528","trajectory.orphanParent":"\u7236\u8C03\u7528\u4E0D\u5728\u5F53\u524D\u9875","trajectory.thinkingChars":"{n} \u5B57","trajectory.executor":"\u6267\u884C\u5668","trajectory.executorSummary":"{n} \u4E2A\u4EFB\u52A1 \xB7 \u70B9\u51FB\u67E5\u770B stdout/stderr","trajectory.modelNotRecorded":"\u6A21\u578B\u672A\u8BB0\u5F55","trajectory.executorStats":"{tokens} tok \xB7 {n} \u4E8B\u4EF6","trajectory.inputUsage":"{n} \u8F93\u5165 \xB7 {m} \u8F93\u51FA","trajectory.noUsage":"\u65E0\u7528\u91CF","trajectory.noDuration":"\u672A\u8BB0\u5F55\u65F6\u957F","trajectory.tab.overview":"\u6982\u89C8","trajectory.tab.input":"\u8F93\u5165","trajectory.tab.output":"\u7ED3\u679C","trajectory.tab.usage":"\u7528\u91CF","trajectory.tab.timing":"\u8BA1\u65F6","trajectory.loadingDetail":"\u6B63\u5728\u8BFB\u53D6\u8BE6\u60C5\u2026","trajectory.detailUnavailable":"\u8BE6\u60C5\u4E0D\u53EF\u7528","trajectory.status":"\u72B6\u6001","trajectory.type":"\u7C7B\u578B","trajectory.sourceRow":"\u6765\u6E90\u884C","trajectory.depth":"\u5C42\u7EA7","trajectory.root":"\u6839","trajectory.depthLevel":"\u7B2C {n} \u5C42","trajectory.truncated":"\u5185\u5BB9\u5DF2\u622A\u65AD","trajectory.thinking":"\u601D\u8003","trajectory.noArgs":"\u8FD9\u4E00\u884C\u6CA1\u6709\u53C2\u6570","trajectory.noArgsShort":"\u65E0\u53C2\u6570","trajectory.argsTruncated":"\u53C2\u6570\u5DF2\u622A\u65AD","trajectory.noOutput":"\u65E0\u8F93\u51FA","trajectory.noResult":"\u65E0\u7ED3\u679C","trajectory.resultTruncated":"\u7ED3\u679C\u5DF2\u622A\u65AD","trajectory.subcall":"\u5B50\u8C03\u7528","trajectory.cacheRead":"\u7F13\u5B58\u8BFB","trajectory.cacheHit":"\u7F13\u5B58\u547D\u4E2D","trajectory.output":"\u8F93\u51FA","trajectory.contextUsage":"\u4E0A\u4E0B\u6587","trajectory.stepDuration":"\u6B65\u8017\u65F6","trajectory.toolDuration":"\u5DE5\u5177\u8017\u65F6","trajectory.start":"\u5F00\u59CB","trajectory.timingFallback":"\u8BE5\u6B65\u9AA4\u7F3A\u5C11\u539F\u751F\u8BA1\u65F6\uFF0C\u8017\u65F6\u4E3A\u76F8\u90BB transcript \u4E8B\u4EF6\u63A8\u7B97\u3002","trajectory.timingNative":"\u539F\u751F\u8BA1\u65F6\u6765\u81EA AGY \u6B65\u9AA4\u5143\u6570\u636E\uFF08\u5FAE\u79D2\u7CBE\u5EA6\uFF09\uFF1A\u6A21\u578B\u751F\u6210\u7ED3\u675F\u7531\u72EC\u7ACB\u65F6\u95F4\u6233\u7ED9\u51FA\u3002","trajectory.job":"\u4EFB\u52A1","trajectory.project":"\u9879\u76EE","trajectory.durationLabel":"\u8017\u65F6","trajectory.tokenLabel":"Token","trajectory.tokenSummary":"{n} \xB7 \u7F13\u5B58 {cached}","trajectory.loadingLog":"\u6B63\u5728\u8BFB\u53D6\u65E5\u5FD7\u2026","trajectory.stdoutLines":"stdout \xB7 {n} \u884C","trajectory.stderrLines":"stderr \xB7 {n} \u884C","trajectory.noStdout":"\u65E0 stdout","trajectory.logTruncated":"\u65E5\u5FD7\u5DF2\u622A\u65AD","stats.failed":"\u7EDF\u8BA1\u8BF7\u6C42\u672A\u6210\u529F\u5B8C\u6210","stats.loading":"\u6B63\u5728\u8BFB\u53D6\u7EDF\u8BA1\u2026","stats.toolbar":"\u7EDF\u8BA1\u63A7\u5236","stats.totals":"\u5408\u8BA1\u884C","stats.events":"\u4E8B\u4EF6","stats.contextDelta":"\u4E0A\u4E0B\u6587\u589E\u91CF","stats.contextMode":"\u4E0A\u4E0B\u6587\u53E3\u5F84","stats.latest":"\u6700\u65B0","stats.latestTitle":"\u8F6E\u6B21\u884C\u663E\u793A\u6700\u540E\u4E00\u6B65\u7684\u63D0\u793A\u8BCD\u5927\u5C0F","stats.cumulative":"\u7D2F\u8BA1","stats.cumulativeTitle":"\u8F6E\u6B21\u884C\u663E\u793A\u8BE5\u8F6E\u5404\u6B65\u63D0\u793A\u8BCD\u5927\u5C0F\u4E4B\u548C","stats.expandAll":"\u5C55\u5F00\u5168\u90E8","stats.collapseAll":"\u6298\u53E0\u5168\u90E8","stats.noHostChannel":"\u5BBF\u4E3B\u5C1A\u672A\u8FDE\u63A5\u7EDF\u8BA1\u6570\u636E\u901A\u9053","stats.hostNoChannel":"\u5BBF\u4E3B\u6682\u672A\u63D0\u4F9B\u7EDF\u8BA1\u6570\u636E\u901A\u9053","stats.older":"\u8FD8\u6709 {n} \u8F6E\u66F4\u65E9\u7684\u8BB0\u5F55","stats.loadOlder":"\u52A0\u8F7D\u66F4\u65E9","stats.title":"\u4F1A\u8BDD\u7EDF\u8BA1","stats.noProject":"\u672A\u5F52\u5C5E\u9879\u76EE","stats.timeEstimated":"\u65F6\u95F4\u53E3\u5F84\u4E3A\u65F6\u95F4\u6233\u63A8\u7B97","stats.timeNative":"\u539F\u751F\u8BA1\u65F6","stats.turns":"\u8F6E\u6B21","stats.stepsCount":"{n} \u6B65","stats.model":"\u6A21\u578B","stats.cache":"{pct} \u7F13\u5B58","stats.tools":"\u5DE5\u5177","stats.calls":"{n} \u6B21","stats.firstToken":"\u9996 token","stats.notRecorded":"\u672A\u8BB0\u5F55","stats.ttftAvg":"{n} \u6B65\u6587\u672C\u5747\u503C","stats.nativeTimingUnavailable":"\u539F\u751F\u8BA1\u65F6\u4E0D\u53EF\u7528","stats.textGeneration":"\u6587\u672C\u751F\u6210","stats.speedUnavailable":"\u901F\u5EA6\u4E0D\u53EF\u7528","stats.output":"\u8F93\u51FA","stats.composition":"\u65F6\u95F4\u6784\u6210","stats.compositionValue":"\u6A21\u578B {llm} \xB7 \u5DE5\u5177 {tool}","stats.estimatedNote":"\u672A\u8BFB\u5230 AGY \u4F1A\u8BDD\u6570\u636E\u5E93\uFF0C\u65F6\u95F4\u53E3\u5F84\u9000\u5316\u4E3A transcript \u79D2\u7EA7\u65F6\u95F4\u6233\uFF1B\u4E3A\u907F\u514D\u5931\u771F\uFF0CTPS \u4E0D\u8BA1\u7B97\u3002","stats.nativeNote":"\u8BA1\u65F6\u6765\u81EA AGY \u4F1A\u8BDD\u6570\u636E\u5E93\u7684\u6B65\u9AA4\u5143\u6570\u636E\uFF08\u5FAE\u79D2\u7CBE\u5EA6\uFF09\uFF1B\u9996 token \u4E0E TPS \u53EA\u7EDF\u8BA1\u6587\u672C\u56DE\u7B54\u6B65\u9AA4\uFF0C\u5DE5\u5177\u53C2\u6570\u4E0D\u8BA1\u5165\u89E3\u7801\u901F\u5EA6\u3002","stats.range":"\u8303\u56F4","stats.trigger":"\u89E6\u53D1","stats.content":"\u6267\u884C\u5185\u5BB9","stats.colContext":"\u4E0A\u4E0B\u6587","stats.colOutput":"\u8F93\u51FA","stats.cacheCol":"\u7F13\u5B58","stats.colFirstToken":"\u9996 token","stats.colModel":"\u6A21\u578B","stats.colTools":"\u5DE5\u5177","stats.colComposition":"\u65F6\u95F4\u6784\u6210","stats.empty":"\u6682\u65E0\u7EDF\u8BA1","stats.total":"\u5408\u8BA1","stats.totalMeta":"\xB7 {turns} \u8F6E \xB7 {steps} \u6B65","stats.modelTools":"\u6A21\u578B {llm} \xB7 \u5DE5\u5177 {tool}","stats.failedPill":"\u5931\u8D25 {n}","stats.betweenEvents":"\u8F6E\u6B21\u5916\u4E8B\u4EF6","stats.answer":"\u56DE\u7B54","stats.lowCache":"\u7F13\u5B58\u4F4E","stats.lowCacheTitle":"\u7F13\u5B58\u547D\u4E2D\u4F4E\u4E8E 50%","stats.between":"\u8F6E\u6B21\u5916","stats.callTotal":"\u5171\u8C03\u7528 {n} \u6B21\uFF1A{calls}","stats.turnMeta":"\u6A21\u578B {llm} \xB7 \u5DE5\u5177 {tool} \xB7 \u603B\u7528\u65F6 {wall}","stats.stepsUsed":"\u5171 {n} \u6B65","stats.stepsFiltered":"{n} \u6B65\u7528\u5230 {filter}","stats.clearFilter":"\u53D6\u6D88\u7B5B\u9009","stats.tailOnly":"\u53EA\u770B\u6700\u65B0 {n} \u6B65","stats.showAll":"\u663E\u793A\u5168\u90E8 {n} \u6B65","stats.kind.compaction":"\u538B\u7F29","stats.kind.error":"\u9519\u8BEF","stats.kind.system":"\u7CFB\u7EDF","stats.eventDuration":"\u4E8B\u4EF6 {duration}","stats.pending":"\u5F85\u8FD4\u56DE {n}","stats.stepNumber":"\u6B65\u9AA4 #{n}","stats.stepDurationApprox":"\u603B\u7528\u65F6 \u2248{duration}","stats.loadingDetail":"\u6B63\u5728\u8BFB\u53D6\u8BE6\u60C5\u2026","stats.detailUnavailable":"\u8BE6\u60C5\u4E0D\u53EF\u7528","stats.textTruncated":"\u6B63\u6587\u5DF2\u622A\u65AD","stats.args":"\u53C2\u6570","stats.noArgs":"\u65E0\u53C2\u6570","stats.result":"\u7ED3\u679C","stats.noResult":"\u65E0\u7ED3\u679C","stats.subcall":"\u5B50\u8C03\u7528","stats.stepMeta":"\u6B65\u9AA4 #{n} \xB7 {status}","stats.noDetail":"\u65E0\u8BE6\u60C5","graph.brainTitle":"AGY \u5927\u8111","labels.role.explorer":"\u4EE3\u7801\u63A2\u7D22","labels.role.reviewer":"\u4EE3\u7801\u5BA1\u6821","labels.role.tester":"\u9A8C\u8BC1\u4EFB\u52A1","labels.role.implementer":"\u5B9E\u73B0\u4EFB\u52A1","labels.role.default":"\u534F\u4F5C\u4EFB\u52A1","labels.loopTripped":"\u5FAA\u73AF\u7194\u65AD","labels.loopWarning":"\u5FAA\u73AF\u9884\u8B66","labels.done":"\u5DF2\u5B8C\u6210","labels.timedOut":"\u5DF2\u8D85\u65F6","labels.failed":"\u6267\u884C\u5931\u8D25","labels.thinking":"\u601D\u8003\u4E2D","labels.verifying":"\u9A8C\u8BC1\u4E2D","labels.executing":"\u6267\u884C\u4E2D","labels.slow":"\u54CD\u5E94\u8FDF\u7F13","labels.stalled":"\u7591\u4F3C\u505C\u6EDE","labels.queued":"\u6392\u961F\u4E2D","labels.pending":"\u5F85\u6267\u884C","labels.granularity.coarse":"\u7C97\u7C92\u5EA6","labels.granularity.fine":"\u7EC6\u7C92\u5EA6","labels.granularity.balanced":"\u5747\u8861","labels.phase.explore":"\u63A2\u7D22","labels.phase.plan":"\u89C4\u5212","labels.phase.execute":"\u6267\u884C","labels.phase.review":"\u5BA1\u67E5","labels.phase.verify":"\u9A8C\u8BC1","labels.phase.default":"\u534F\u4F5C","labels.noSummary":"\u6682\u65E0\u6458\u8981\uFF0C\u4EFB\u52A1\u4ECD\u5728\u6267\u884C\u4E2D\u3002","labels.idleTimeout":"Idle timeout \xB7 \u9759\u9ED8\u8D85\u65F6","labels.runtimeTimeout":"Runtime timeout \xB7 \u8FD0\u884C\u8D85\u65F6","format.noTelemetry":"\u6682\u65E0\u9065\u6D4B","format.telemetrySummary":"{tokens} \xB7 {cache} \xB7 {turns} \u8F6E \xB7 {errors} \u9519","format.gate.passed":"\u901A\u8FC7","format.gate.failed":"\u5931\u8D25","format.gate.warning":"\u9884\u8B66","format.gate.skipped":"\u8DF3\u8FC7","format.gate.pending":"\u5F85\u9A8C","format.gate.unverified":"\u672A\u9A8C\u8BC1","format.gate.unknown":"\u672A\u77E5","format.review.approved":"\u901A\u8FC7","format.review.changesRequested":"\u9700\u4FEE\u6539","format.review.pending":"\u5F85\u5BA1\u67E5","format.review.none":"\u65E0\u9700\u5BA1\u67E5","format.gateUnit":"\u5355\u6D4B","format.gateType":"\u7C7B\u578B","format.gateBuild":"\u6784\u5EFA","format.gateScope":"\u8303\u56F4","format.gateReview":"\u5BA1\u67E5","window.sinceReset":"\u81EA\u91CD\u7F6E","window.today":"\u4ECA\u65E5","window.7d":"7\u5929","window.all":"\u5168\u90E8","monitor.untitled":"\u672A\u547D\u540D\u5BF9\u8BDD","side.detail.tab.overview":"\u6982\u89C8","side.detail.tab.files":"\u6539\u52A8","side.detail.tab.logs":"\u65E5\u5FD7","side.detail.processing":"\u5904\u7406\u4E2D\u2026","side.detail.confirmAgain":"\u518D\u6B21\u786E\u8BA4","side.detail.back":"\u2190 \u8FD4\u56DE\u603B\u89C8","side.detail.cancel":"\u53D6\u6D88","side.detail.merge":"\u5408\u5E76\u5206\u652F","side.detail.cleanup":"\u6E05\u7406","side.detail.crossReview":"\u4EA4\u53C9\u5BA1\u67E5","side.detail.aria":"\u4EFB\u52A1\u8BE6\u60C5","side.detail.telemetry":"\u9065\u6D4B","side.detail.verification":"\u9A8C\u6536","side.detail.summary":"\u6458\u8981","side.detail.input":"\u603B\u8F93\u5165","side.detail.cached":"\u7F13\u5B58\u547D\u4E2D","side.detail.net":"\u51C0\u65B0\u589E","side.detail.output":"\u8F93\u51FA","side.detail.turnsCalls":"\u8F6E\u6B21 / \u8C03\u7528","side.detail.errorsCost":"\u62A5\u9519 / \u8D39\u7528","side.detail.cacheTitle":"\u7F13\u5B58 {tokens}","side.detail.errorsOnly":"{n} \u6B21","side.detail.stageSuffix":"{phase}\u9636\u6BB5","side.detail.elapsedSuffix":"\u8017\u65F6 {duration}","side.detail.noVerification":"\u6682\u65E0\u9A8C\u6536\u6570\u636E","side.detail.noChecks":"\u6682\u65E0\u53EF\u9A8C\u6536\u7684\u68C0\u67E5\u9879","side.detail.filesCount":"{n} \u4E2A\u6587\u4EF6","side.detail.outside":"\u8303\u56F4\u5916\uFF1A{paths}","side.detail.notCrossReviewed":"\u672A\u4EA4\u53C9\u5BA1\u67E5","side.detail.noFiles":"\u6682\u65E0\u6539\u52A8\u6587\u4EF6","side.detail.noLogs":"\u6682\u65E0\u65E5\u5FD7\u8F93\u51FA\u3002","side.detail.unit":"\u5355\u6D4B","side.detail.typeCheck":"\u7C7B\u578B\u68C0\u67E5","side.detail.build":"\u6784\u5EFA","side.detail.lint":"\u89C4\u8303\u68C0\u67E5","side.detail.scope":"\u6539\u52A8\u8303\u56F4","side.detail.review":"\u5BA1\u67E5","side.detail.checks":"\u9A8C\u6536\u68C0\u67E5","side.detail.loopTrippedReason":"\u8FDE\u7EED\u9519\u8BEF\u6216\u91CD\u590D\u52A8\u4F5C\u89E6\u53D1\u4E86\u5FAA\u73AF\u4FDD\u62A4\uFF0C\u4EFB\u52A1\u5DF2\u6682\u505C\u3002","side.detail.loopWarningReason":"\u68C0\u6D4B\u5230\u91CD\u590D\u52A8\u4F5C\u6216\u9519\u8BEF\u589E\u591A\uFF0C\u8BF7\u7559\u610F\u8BE5\u4EFB\u52A1\u3002","side.detail.cockpitAria":"GeminIron \u9A7E\u9A76\u8231","main.stage.idle":"\u5F85\u547D","main.stage.preparing":"\u51C6\u5907\u5F00\u59CB\u2026","main.stage.thinking":"\u601D\u8003\u4E2D\u2026","main.stage.working":"\u6267\u884C\u4E2D\u2026","main.stage.verifying":"\u9A8C\u8BC1\u68C0\u67E5\u4E2D\u2026","main.stage.done":"\u5DF2\u5B8C\u6210","main.stage.blocked":"\u9700\u8981\u5173\u6CE8","main.step":"\u6B65\u9AA4 {n}","main.allProjects":"\u5168\u90E8\u9879\u76EE","main.currentProject":"\u5F53\u524D\u9879\u76EE","main.tempTask":"\u4E34\u65F6\u4EFB\u52A1","main.defaultRole":"\u534F\u4F5C\u4EFB\u52A1","main.agyScheduler":"AGY \u8C03\u5EA6\u5668","main.verificationTitle":"\u9A8C\u6536{status}","main.loopTrippedShort":"\u7194\u65AD","main.loopWarningShort":"\u5FAA\u73AF","main.viewJob":"\u67E5\u770B {title}","main.collabLayer":"\u534F\u4F5C\u5C42 {n}","main.noCollabTasks":"\u6682\u65E0\u534F\u4F5C\u4EFB\u52A1","main.collabNodes":"Agent \u534F\u4F5C\u8282\u70B9","main.drawer.processing":"\u5904\u7406\u4E2D\u2026","main.drawer.confirmAgain":"\u518D\u6B21\u786E\u8BA4","main.drawer.cancel":"\u53D6\u6D88\u4EFB\u52A1","main.drawer.merge":"\u5408\u5E76\u5206\u652F","main.drawer.cleanup":"\u6E05\u7406\u5DE5\u4F5C\u6811","main.drawer.requesting":"\u8BF7\u6C42\u4E2D\u2026","main.drawer.crossReview":"\u8BF7\u6C42\u4EA4\u53C9\u5BA1\u67E5","main.drawer.noGate":"\u6682\u65E0\u9A8C\u6536","main.drawer.retrying":"\u91CD\u8BD5\u4E2D\u2026","main.drawer.retry":"\u91CD\u8BD5","main.drawer.close":"\u5173\u95ED\u8BE6\u60C5","main.allBatches":"\u5168\u90E8\u6279\u6B21","main.health.tripped":"\u5DF2\u7194\u65AD \xB7 {n}","main.health.warning":"\u5FAA\u73AF\u9884\u8B66 \xB7 {n}","main.health.cache":"\u7F13\u5B58 {pct} \xB7 {tokens}","main.health.jobs":"\u5171 {n} \u4EFB\u52A1","main.refresh":"\u5237\u65B0","main.requestFailed":"\u8BF7\u6C42\u672A\u6210\u529F\u5B8C\u6210","main.schedulerUnavailable":"\u6682\u65F6\u65E0\u6CD5\u8FDE\u63A5\u5230\u8C03\u5EA6\u5668\uFF0C\u6B63\u5728\u4FDD\u7559\u5F53\u524D\u753B\u5E03\u3002","main.actionNotApplied":"\u8C03\u5EA6\u5668\u6CA1\u6709\u5E94\u7528\u8FD9\u6B21\u64CD\u4F5C\u3002","main.cancelled":"\u4EFB\u52A1\u5DF2\u53D6\u6D88","main.merged":"\u6539\u52A8\u5DF2\u5408\u5E76","main.cleaned":"\u5DE5\u4F5C\u533A\u5DF2\u6E05\u7406","main.actionFailed":"\u64CD\u4F5C\u5931\u8D25\uFF1A{error}","main.retryPrompt":"\u8BF7\u91CD\u8BD5\u4EFB\u52A1\u300C{title}\u300D\uFF0C\u4FDD\u6301\u76EE\u6807\u4E0E\u7EA6\u675F\u4E0D\u53D8\uFF0C\u5E76\u8BF4\u660E\u4E0A\u6B21\u5931\u8D25\u7684\u539F\u56E0\u3002","main.retryRequested":"\u5DF2\u8BF7\u6C42\u91CD\u65B0\u6267\u884C\u8BE5\u4EFB\u52A1\u3002","main.retryFailed":"\u91CD\u8BD5\u5931\u8D25\uFF1A{error}","main.crossReviewPrompt":"\u8BF7\u7531 AGY \u8C03\u5EA6\u4E00\u4E2A\u4E0E {vendor} \u4E0D\u540C\u7684\u6267\u884C\u5668\uFF0C\u5BF9\u5DF2\u5B8C\u6210\u4EFB\u52A1\u300C{title}\u300D\uFF08job_id: {id}\uFF09\u8FDB\u884C\u72EC\u7ACB\u4EA4\u53C9\u5BA1\u67E5\u3002\u8BF7\u91CD\u70B9\u68C0\u67E5\u5B9E\u73B0\u6B63\u786E\u6027\u3001\u56DE\u5F52\u98CE\u9669\u3001\u9A8C\u6536\u8BC1\u636E\u4E0E\u6539\u52A8\u8303\u56F4\uFF0C\u5E76\u56DE\u4F20\u7ED3\u6784\u5316 review \u7ED3\u8BBA\u3002","main.crossReviewRequested":"\u5DF2\u8BF7\u6C42 AGY \u8C03\u5EA6\u72EC\u7ACB\u4EA4\u53C9\u5BA1\u67E5\u3002","main.crossReviewFailed":"\u4EA4\u53C9\u5BA1\u67E5\u8BF7\u6C42\u5931\u8D25\uFF1A{error}","main.hostConnectFailed":"\u65E0\u6CD5\u8FDE\u63A5\u5BBF\u4E3B\uFF1A{error}","main.loopTripped":"\u5FAA\u73AF\u5DF2\u7194\u65AD","main.loopWarning":"\u5FAA\u73AF\u9884\u8B66","toast.granularityUnsupported":"\u5F53\u524D\u8C03\u5EA6\u5668\u7248\u672C\u6682\u4E0D\u652F\u6301\u76F4\u63A5\u4FEE\u6539\u7C92\u5EA6\uFF0C\u8BF7\u5728\u5927\u8111\u4E2D\u8C03\u6574\u3002","toast.granularityUpdated":"\u7C92\u5EA6\u5DF2\u66F4\u65B0 \xB7 0 Token \u5373\u65F6\u751F\u6548","toast.granularityFailed":"\u7C92\u5EA6\u5207\u6362\u672A\u751F\u6548\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002","toast.jobCancelled":"\u5DF2\u4E2D\u6B62\u8BE5\u4EFB\u52A1","toast.reported":"\u5DF2\u6C47\u62A5\u7ED9\u5927\u8111","toast.dismissed":"\u5DF2\u5FFD\u7565\u5F85\u63A5\u7EED","toast.monitorUnsupported":"\u5F53\u524D\u5BBF\u4E3B\u6682\u4E0D\u652F\u6301\u5728\u7EBF\u4FEE\u6539\u76D1\u63A7\u8BBE\u7F6E\u3002","toast.attentionResolved":"\u5DF2\u6807\u8BB0\u4E3A\u5DF2\u89E3\u51B3","toast.openFileFailed":"\u65E0\u6CD5\u81EA\u52A8\u6253\u5F00\u6587\u4EF6\uFF0C\u8BF7\u4ECE\u5B8C\u6574\u4EFB\u52A1\u5217\u8868\u4E2D\u67E5\u770B\u3002","toast.takeoverSent":"\u5DF2\u628A\u63A5\u7BA1\u6307\u4EE4\u53D1\u9001\u7ED9\u5927\u8111","toast.copyInstruction":`\u8BF7\u590D\u5236\u4EE5\u4E0B\u6307\u4EE4\u53D1\u9001\uFF1A
{text}`,"cockpit.standalone":"\u4EC5\u4E0A\u4E0B\u6587\u76D1\u63A7 \xB7 \u672A\u68C0\u6D4B\u5230 dsh / claude / codex CLI","cockpit.takeoverLabel":"\u4EA4\u7531\u5927\u8111\u4FEE\u590D","cockpit.takeoverTitle":"\u53D1\u9001\u8BCA\u65AD\u4E0E\u4FEE\u590D\u6307\u4EE4\u7ED9 AGY \u4E3B\u5927\u8111\u63A5\u624B\u5F53\u524D\u4EFB\u52A1","cockpit.taskDefault":"\u6267\u884C\u4EFB\u52A1","cockpit.waitingDispatch":"\u7B49\u5F85\u8C03\u5EA6","cockpit.gate.unit":"\u5355\u6D4B","cockpit.gate.type":"\u7C7B\u578B\u68C0\u67E5","cockpit.gate.build":"\u6784\u5EFA","cockpit.gate.scope":"\u8303\u56F4","cockpit.reviewer":"\u5BA1\u67E5\u8005","cockpit.scopeOutside":"\u6539\u52A8\u8303\u56F4\u8D85\u51FA\u9884\u671F\u76EE\u5F55\uFF08{paths}\uFF09","cockpit.scopeConfirm":"\u6539\u52A8\u8303\u56F4\u9700\u8981\u786E\u8BA4","cockpit.reviewRejected":"\u5BA1\u67E5\u6253\u56DE","cockpit.gateConfirm":"\u6709\u9A8C\u6536\u9879\u9700\u8981\u4F60\u786E\u8BA4","cockpit.brainPill.tripped":"\u5DF2\u505C\u6B62\u6D3E\u53D1","cockpit.brainPill.warn":"\u534F\u8C03\u5361\u70B9\u4E2D","cockpit.brainPill.running":"\u7B49\u5F85\u6C47\u62A5 \xB7 0 Token","cockpit.brainPill.done":"\u672C\u8F6E\u5DF2\u6C47\u603B","cockpit.brainPill.idle":"\u5F85\u547D","cockpit.nodePill.tripped":"\u5DF2\u7194\u65AD","cockpit.nodePill.failed":"\u5931\u8D25","cockpit.nodePill.gateFailed":"\u9A8C\u6536\u672A\u901A\u8FC7","cockpit.nodePill.stalled":"\u5361\u987F","cockpit.nodePill.loopWarn":"\u5FAA\u73AF\u544A\u8B66","cockpit.nodePill.gateWarn":"\u95E8\u7981\u63D0\u9192","cockpit.nodePill.passed":"\u2713 \u5DF2\u901A\u8FC7","cockpit.nodePill.verifying":"\u9A8C\u8BC1\u4E2D","cockpit.nodePill.running":"\u6267\u884C\u4E2D","cockpit.nodePill.queued":"\u6392\u961F\u4E2D","cockpit.nodeActivity.tripped":"\u8FDE\u7EED\u591A\u8F6E\u6CA1\u6709\u8FDB\u5C55\uFF0C\u5DF2\u505C\u6B62\u5E76\u7B49\u5F85\u5904\u7406\u3002","cockpit.nodeActivity.stalled":"\u5DF2 {idle} \u6CA1\u6709\u65B0\u7684\u8F93\u51FA\uFF0C\u6B63\u5728\u7B49\u5F85\u4E0B\u4E00\u6B65\u3002","cockpit.nodeActivity.loopWarn":"\u8FDE\u7EED\u591A\u8F6E\u62A5\u9519\u6216\u5DF2\u5230\u8F6E\u6B21\u4E0A\u9650\uFF0C\u5DF2\u63D0\u9192\u7B49\u5F85\u5904\u7406\u3002","cockpit.nodeActivity.gateFailed":"\u9A8C\u6536\u672A\u901A\u8FC7\uFF1A{detail}\u3002","cockpit.nodeActivity.gateWarn":"\u95E8\u7981\u63D0\u9192\uFF1A{detail}\u3002","cockpit.nodeActivity.done":"\u5168\u90E8\u9A8C\u6536\u9879\u901A\u8FC7\uFF0C\u7ED3\u679C\u5DF2\u4EA4\u56DE\u5927\u8111\u6C47\u603B\u3002","cockpit.nodeActivity.running":"\u6B63\u5728\u6267\u884C\uFF0C\u8FDB\u5EA6\u4F1A\u81EA\u52A8\u5237\u65B0\u3002","cockpit.nodeActivity.waiting":"\u7B49\u5F85\u4E0A\u6E38\u4EFB\u52A1\u5B8C\u6210\u540E\u5F00\u59CB\u3002","cockpit.brainTitle":"AGY \u5927\u8111","cockpit.brainSubtitle":"\u89C4\u5212\u4E0E\u6C47\u603B","cockpit.brainDetail.working":"\u4EA7\u54C1\u89C4\u5212\u4E0E\u8C03\u5EA6\u4E2D\u67A2 \xB7 \u96F6 Token \u540E\u53F0\u7B49\u5F85\u6279\u6B21\u7ED3\u679C\u3002","cockpit.brainDetail.tripped":"\u5DF2\u505C\u6B62\u6D3E\u53D1\u65B0\u4EFB\u52A1 \xB7 \u7B49\u5F85\u4F60\u51B3\u5B9A\u662F\u5426\u63A5\u7BA1\u4FEE\u590D\u3002","cockpit.brainDetail.done":"\u672C\u8F6E\u7ED3\u679C\u5DF2\u6C47\u603B \xB7 \u968F\u65F6\u53EF\u4EE5\u5F00\u59CB\u4E0B\u4E00\u6279\u9700\u6C42\u3002","cockpit.brainDetail.idle":"\u4EA7\u54C1\u89C4\u5212\u4E0E\u8C03\u5EA6\u4E2D\u67A2 \xB7 \u968F\u65F6\u5F85\u547D\u3002","cockpit.reviewPill.pending":"\u5F85\u5BA1\u67E5","cockpit.reviewPill.rejected":"\u6253\u56DE","cockpit.reviewPill.reviewing":"\u5BA1\u67E5\u4E2D","cockpit.reviewPill.approved":"\u2713 \u5DF2\u901A\u8FC7","cockpit.review.title.cross":"\u8DE8\u5F15\u64CE\u5BA1\u67E5","cockpit.review.title.single":"\u5BA1\u67E5","cockpit.review.subtitle.cross":"\u72EC\u7ACB\u590D\u6838","cockpit.review.subtitle.single":"\u540C\u5F15\u64CE\u590D\u6838","cockpit.review.note":"\u72EC\u7ACB\u590D\u6838\u5B9E\u73B0\u6B63\u786E\u6027\u4E0E\u56DE\u5F52\u98CE\u9669\u3002","cockpit.nodeDefault":"\u6267\u884C\u8282\u70B9","cockpit.brainActivity.working":"\u89C4\u5212\u4E0E\u8C03\u5EA6\u4E2D\u2026","cockpit.brainActivity.tripped":"\u5DF2\u505C\u6B62\u6D3E\u53D1","cockpit.brainActivity.done":"\u672C\u8F6E\u5DF2\u6C47\u603B","cockpit.brainActivity.idle":"\u968F\u65F6\u5F85\u547D","cockpit.system":"\u7CFB\u7EDF\u63D0\u793A","cockpit.tools":"\u5185\u7F6E\u5DE5\u5177","cockpit.mcp":"MCP \u5DE5\u5177","cockpit.rules":"\u89C4\u5219\u4E0E\u8BB0\u5FC6","cockpit.history":"\u5BF9\u8BDD\u5386\u53F2","cockpit.checkpoint":"\u538B\u7F29\u68C0\u67E5\u70B9","cockpit.turn":"\u7B2C {n} \u8F6E","cockpit.savedShare":"\u672C\u5730\u6267\u884C\u5668\u5DF2\u627F\u63A5 {share}% \u6267\u884C\u671F\u8BFB\u5199\u4E0A\u4E0B\u6587\uFF0C\u4E3B\u4F1A\u8BDD\u4EC5\u4FDD\u7559\u51B3\u7B56\u4E0E\u9A8C\u6536\u3002","cockpit.savedLocal":"\u672C\u5730\u6267\u884C\u5668\u5728\u9694\u79BB\u73AF\u5883\u4E2D\u5B8C\u6210\u8BFB\u5199\u4E0E\u6D4B\u8BD5\uFF0C\u4E3B\u4F1A\u8BDD\u53EA\u63A5\u6536\u9A8C\u6536\u7ED3\u8BBA\u3002","cockpit.savedBasisShare":"\u5B50\u4EE3\u7406\u603B token / (\u5B50\u4EE3\u7406\u603B token + \u5F53\u524D\u4F1A\u8BDD\u4E3B\u8111\u4E0A\u4E0B\u6587 token)\uFF0C\u5355\u4F4D\u767E\u5206\u6BD4\u3002","cockpit.savedBasisNet":"\u4FDD\u5B88\u4E0B\u9650\uFF1A\u5B50\u4EE3\u7406\u9065\u6D4B\u4E2D\u7684\u51C0\u65B0\u589E\u8F93\u5165 token \u5408\u8BA1\uFF08\u4E0D\u542B\u8F93\u51FA\u4E0E\u4E3B\u8111\u91CD\u653E\u6210\u672C\uFF09\u3002","cockpit.currentProject":"\u5F53\u524D\u9879\u76EE","cockpit.completedTask":"\u5DF2\u5B8C\u6210\u4EFB\u52A1","cockpit.pulse.failureText":"\u25B2 {n} \u5F02\u5E38\u7194\u65AD{name}","cockpit.pulse.failureTip":"{name} \u5DF2\u505C\u6B62\uFF0C\u9A8C\u6536\u9879\u672A\u901A\u8FC7\u3002\u53EF\u4EE5\u67E5\u770B\u65E5\u5FD7\u5C3E\uFF0C\u6216\u8BA9\u5927\u8111\u63A5\u7BA1\u4FEE\u590D\u3002","cockpit.pulse.stalledText":"\u25B2 {n} \u5361\u987F {idle}{target}","cockpit.pulse.stalledTip":"{vendor} \xB7 {title} \u5DF2 {idle} \u6CA1\u6709\u65B0\u7684\u8F93\u51FA\uFF0C\u5EFA\u8BAE\u67E5\u770B\u65E5\u5FD7\u5C3E\u3002","cockpit.pulse.loopText":"\u25B2 {n} \u5FAA\u73AF\u544A\u8B66{target}","cockpit.pulse.loopTip":"{vendor} \xB7 {title} \u8FDE\u7EED\u591A\u8F6E\u62A5\u9519\u6216\u5DF2\u5230\u8F6E\u6B21\u4E0A\u9650\uFF0C\u5EFA\u8BAE\u67E5\u770B\u65E5\u5FD7\u5C3E\u540E\u63A5\u7BA1\u3002","cockpit.pulse.gateText":"\u25B2 {n} \u9879\u95E8\u7981\u63D0\u9192{target}","cockpit.pulse.gateTip":"\u95E8\u7981\u63D0\u9192\uFF1A{detail}\u3002\u53EF\u67E5\u770B\u65E5\u5FD7\u5C3E\u6216\u8BA9\u5927\u8111\u63A5\u7BA1\u4FEE\u590D\u3002","cockpit.pulse.gateTipNone":"\u6709\u9A8C\u6536\u9879\u9700\u8981\u5173\u6CE8\u3002","cockpit.pulse.runningText":"\u63A8\u8FDB\u4E2D \xB7 {n} \u9879\u8FD0\u884C\u4E2D","cockpit.pulse.runningTip":"\u6B63\u5728\u6267\u884C {n} \u4E2A\u8282\u70B9\uFF1B\u5B8C\u6210\u540E\u4F1A\u81EA\u52A8\u6C47\u603B\u95E8\u7981\u4E0E\u5BA1\u67E5\u7ED3\u679C\u3002","cockpit.pulse.doneText":"\u4E00\u5207\u6B63\u5E38 \xB7 \u5DF2\u5B8C\u6210 {n} \u9879","cockpit.pulse.doneTip":"\u5168\u90E8\u8282\u70B9\u5B8C\u6210\u5E76\u901A\u8FC7\u9A8C\u6536\uFF0C\u7ED3\u679C\u5DF2\u4EA4\u56DE\u5927\u8111\u6C47\u603B\u3002","cockpit.pulse.idleText":"\u5F85\u547D \xB7 \u5C31\u7EEA\u8C03\u5EA6","cockpit.pulse.idleTip":"\u63D0\u51FA\u9700\u6C42\u540E\u4F1A\u6309\u5F53\u524D\u7C92\u5EA6\u81EA\u52A8\u62C6\u89E3\u5E76\u6D3E\u53D1\u6267\u884C\u5668\u3002","cockpit.failureReason.tripped":"\u8FDE\u7EED\u591A\u8F6E\u6CA1\u6709\u8FDB\u5C55\uFF0C\u5DF2\u505C\u6B62\u6267\u884C","cockpit.failureReason.gate":"\u9A8C\u6536\u672A\u901A\u8FC7\uFF1A{detail}","cockpit.failureReason.failed":"\u6267\u884C\u5931\u8D25\u6216\u9A8C\u6536\u672A\u901A\u8FC7","cockpit.failureTip.failed":"{vendor}\uFF08{title}\uFF09{reason}\uFF1B\u53EF\u4EE5\u67E5\u770B\u65E5\u5FD7\u5C3E\uFF0C\u6216\u8BA9\u5927\u8111\u63A5\u7BA1\u4FEE\u590D\u3002","cockpit.failureTip.stalled":"{vendor}\uFF08{title}\uFF09\u5DF2 {idle} \u6CA1\u6709\u65B0\u7684\u8F93\u51FA\uFF0C\u5EFA\u8BAE\u67E5\u770B\u65E5\u5FD7\u5C3E\u786E\u8BA4\u662F\u5426\u5361\u4F4F\u3002","cockpit.failureTip.loop":"{vendor}\uFF08{title}\uFF09\u8FDE\u7EED\u591A\u8F6E\u62A5\u9519\u6216\u5DF2\u5230\u8F6E\u6B21\u4E0A\u9650\uFF0C\u5EFA\u8BAE\u67E5\u770B\u65E5\u5FD7\u5C3E\u540E\u63A5\u7BA1\u3002","cockpit.failureTip.gate":"{vendor}\uFF08{title}\uFF09\u95E8\u7981\u63D0\u9192\uFF1A{detail}\u3002","cockpit.progress.none":"\u672C\u8F6E\u6682\u65E0\u6D3B\u8DC3\u8282\u70B9 \xB7 \u968F\u65F6\u5F85\u547D","cockpit.progress.done":"\u672C\u8F6E {count} \u4E2A\u8282\u70B9 \xB7 \u5168\u90E8\u9A8C\u6536\u901A\u8FC7","cockpit.progress.tripped":"\u672C\u8F6E {count} \u4E2A\u8282\u70B9 \xB7 {bad} \u4E2A\u9700\u8981\u5904\u7406","cockpit.progress.running":"\u672C\u8F6E\u8FDB\u5EA6\uFF1A{passed}/{count} \u5DF2\u901A\u8FC7","cockpit.progress.parallel":"\u672C\u8F6E\u8FDB\u5EA6\uFF1A{passed}/{count} \u5DF2\u901A\u8FC7 \xB7 {running} \u5E76\u884C\u4E2D","ledger.ttlExpired":"\u23F1 \u7F13\u5B58\u5DF2\u8FC7\u671F","ledger.ttlRemaining":"\u23F1 \u7F13\u5B58\u5269 {minutes}m{seconds}s","ledger.turnLabel":"\u7B2C {n} \u8F6E \xB7 \u547D\u4E2D {hit}%{gap}{newInput}{cold}","ledger.gap":" \xB7 \u8DDD\u79BB\u4E0A\u8F6E {seconds}s","ledger.newInput":" \xB7 +{tokens} \u65B0\u8F93\u5165","ledger.unexpectedCold":" \xB7 \u975E\u9884\u671F\u51B7\u542F\u52A8","ledger.expectedCold":" \xB7 \u9884\u671F\u51B7\u542F\u52A8","ledger.reserveTip":"\u81EA\u52A8\u538B\u7F29\u4FDD\u7559\u533A \xB7 {pct}% \xB7 \u7EA6 {tokens} tokens","ledger.mainContext":"\u4E3B\u4F1A\u8BDD\u4E0A\u4E0B\u6587 {used} / {limit}","ledger.reserve":"\u538B\u7F29\u9884\u7559 {pct}%","ledger.remainToWarn":"\u8DDD {line} \u9884\u8B66\u7EBF\u5269 {remain}","ledger.overWarn":"\u5DF2\u8D8A\u8FC7 {line} \u9884\u8B66\u7EBF {over}","ledger.autoReserve":"\u81EA\u52A8\u538B\u7F29\u9884\u7559 {pct}%","ledger.cache":"\u7F13\u5B58 {pct}","ledger.sparkTitle":"\u6700\u8FD1 12 \u8F6E\u7F13\u5B58\u5FC3\u8DF3","ledger.sparkNoData":"\u6682\u65E0\u9010\u8F6E\u6570\u636E","ledger.sparkEmpty":"\u4EA7\u751F\u4E00\u8F6E\u5BF9\u8BDD\u540E\uFF0C\u8FD9\u91CC\u4F1A\u663E\u793A\u6BCF\u6B21\u8BF7\u6C42\u7684\u7F13\u5B58\u547D\u4E2D\u8D8B\u52BF\u3002","ledger.compactCheckpoint":"\u4E0A\u6B21 /compact \u68C0\u67E5\u70B9","ledger.sparkLatest":"\u6700\u65B0\u547D\u4E2D {pct}%{cold}{executor}","ledger.sparkUnexpectedDrop":" \xB7 \u610F\u5916\u6389\u7F13\u5B58","ledger.sparkExecutorAgg":" \xB7 \u6267\u884C\u5668\u805A\u5408","ledger.sparkHigh":"\u226580% \u9AD8\u547D\u4E2D","ledger.sparkExpected":"\u9884\u671F\u51B7\u542F\u52A8","ledger.sparkUnexpected":"\u610F\u5916\u6389\u7F13\u5B58","ledger.brain":"Antigravity \u5927\u8111","ledger.brainTurns":"{n} \u8F6E","ledger.brainSub":"\u4EC5\u627F\u62C5\u51B3\u7B56\u3001\u62C6\u5206\u4E0E\u9A8C\u6536","ledger.local":"\u6267\u884C\u5668 DSH / Claude / Codex","ledger.localTurns":"{n} \u8F6E","ledger.localSub":"\u96F6\u4E3B\u4F1A\u8BDD\u81A8\u80C0","ledger.localSubCost":"\u4F30\u7B97 {cost} \xB7 \u96F6\u4E3B\u4F1A\u8BDD\u81A8\u80C0","ledger.calloutWarn":"\u4E3B\u4F1A\u8BDD {tokens}{ttl}\uFF0C\u5EFA\u8BAE\u5148\u7626\u8EAB\u6216\u6536\u53E3\u4EA4\u63A5\u3002","ledger.calloutTtl":" \u4E14\u7F13\u5B58\u5373\u5C06\u8FC7\u671F","ledger.calloutNoTtl":" \u5DF2\u8D8A\u9884\u8B66\u7EBF","ledger.compact":"\u4E00\u952E /compact","ledger.handoff":"\u751F\u6210\u6536\u53E3\u4EA4\u63A5\u5E76\u5F00\u65B0\u4F1A\u8BDD","ledger.windowAria":"\u7528\u91CF\u7A97\u53E3","ledger.reset":"\u81EA\u91CD\u7F6E","ledger.openUsage":"\u67E5\u770B\u5B8C\u6574\u5386\u53F2 \u2197","ledger.compactPrompt":"/compact \u8BF7\u538B\u7F29\u5F53\u524D\u4F1A\u8BDD\u4E0A\u4E0B\u6587\uFF1A\u4FDD\u7559\u5173\u952E\u51B3\u7B56\u3001\u5C1A\u672A\u4EA4\u4ED8\u7684\u4EFB\u52A1\u6E05\u5355\u4E0E\u95E8\u7981\u7ED3\u679C\uFF0C\u5176\u4F59\u7EC6\u8282\u4E22\u5F03\u3002","ledger.handoffPrompt":"\u5F53\u524D\u4E3B\u4F1A\u8BDD\u4E0A\u4E0B\u6587\u5DF2\u504F\u91CD\uFF0C\u8BF7\u8F93\u51FA\u4E00\u4EFD\u7CBE\u7B80\u4EA4\u63A5\u6458\u8981\uFF08\u5DF2\u5B8C\u6210\u4E8B\u9879\u3001\u672A\u4EA4\u4ED8\u4EFB\u52A1\u3001\u95E8\u7981\u7ED3\u679C\u4E0E\u4E0B\u4E00\u6B65\u5EFA\u8BAE\uFF09\uFF0C\u65B9\u4FBF\u6211\u5F00\u542F\u65B0\u4F1A\u8BDD\u7EE7\u7EED\u3002","ledger.noPrefill":"\u5F53\u524D\u73AF\u5883\u65E0\u6CD5\u81EA\u52A8\u9884\u586B\uFF0C\u8BF7\u624B\u52A8\u590D\u5236\u5EFA\u8BAE\u6307\u4EE4\u3002","ledger.prefilled":"\u5DF2\u9884\u586B\u6307\u4EE4\u5E76\u805A\u7126\u8F93\u5165\u6846 \xB7 \u6309 \u21B5 \u53D1\u9001\uFF08\u672A\u81EA\u52A8\u53D1\u9001\uFF09","ledger.prefillFailed":"\u9884\u586B\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u8F93\u5165\u6307\u4EE4\u3002","settings.saved":"\u8BBE\u7F6E\u5DF2\u4FDD\u5B58","settings.probing":"\u6B63\u5728\u91CD\u65B0\u68C0\u6D4B\u6267\u884C\u5668\u2026","settings.probed":"\u6267\u884C\u5668\u72B6\u6001\u5DF2\u66F4\u65B0","settings.failed":"\u8BBE\u7F6E\u540C\u6B65\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002","settings.rejected":"\u8BBE\u7F6E\u672A\u4FDD\u5B58\uFF1A{error}","settings.resetNoResult":"\u6062\u590D\u9ED8\u8BA4\u5931\u8D25\uFF1A\u540E\u7AEF\u672A\u8FD4\u56DE\u6743\u5A01\u8BBE\u7F6E\uFF0C\u8BF7\u5237\u65B0\u540E\u91CD\u8BD5\u3002"},Nr={"app.name":"GeminIron","app.session":"Current session","app.currentSession":"Current session","session.switch":"Switch session","session.auto":"Follow active session (Auto)","session.recent":"Recent sessions","session.none":"No other sessions to switch to","session.jobCount":"{n} subagents","unbound.title":"Waiting to bind this session","unbound.body":"Opened manually. Send a message on the left to bind automatically, or pick a recent session below.","unbound.or":"or","unbound.pick":"Pick a recent session","unbound.listening":"Listening for activity in the left conversation\u2026","tab.cockpit":"Cockpit","tab.trajectory":"Trajectory","tab.stats":"Statistics","view.starMap":"\u25CE Star Map","view.graph":"\u2387 Graph","view.starMapShort":"Star Map","view.graphShort":"Graph","view.settings":"Settings","view.refresh":"Refresh","view.back":"\u2190 Back","live.idle":"Idle","live.running":"Running","live.pending":"Pending","pending.title":"Completed \xB7 Pending action","pending.item":"1 completed \xB7 awaiting action","pending.summary":"{n} completed \xB7 awaiting action","pending.report":"Report to Brain","pending.reportShort":"Report","pending.reportAll":"Report all","pending.dismiss":"Dismiss","pending.dismissAll":"Dismiss all","pending.dismissItem":"Dismiss this item","pending.expand":"Show pending tasks","pending.collapse":"Hide pending tasks","pending.untitled":"Completed task","pending.awaitingShort":"Pending completion awaits your action","pending.failedReport":"Report failed. Please retry.","pending.failedDismiss":"Action failed. Please retry.","live.title":"Current session status","common.on":"On","common.off":"Off","common.auto":"Auto","common.none":"None","common.unknown":"Unknown","common.loading":"Loading\u2026","common.retry":"Retry","common.refresh":"Refresh","common.close":"Close","common.cancel":"Cancel","common.save":"Save","common.recheck":"Re-check","common.minutes":"{n} min","common.tokens":"tokens","common.files":"{n} files","common.waiting":"Waiting for first task\u2026","scorecard.label":"Session scorecard","scorecard.brain":"Brain \xB7 AGY","scorecard.subagents":"Subagents","scorecard.cacheHit":"Cache hit {pct}%","scorecard.cacheHitNone":"Cache hit --","scorecard.meta":"{subagents} \xB7 {tools}","scorecard.oneSubagent":"1 subagent","scorecard.subagentCount":"{n} subagents","scorecard.oneTool":"1 tool","scorecard.tools":"{n} tools","scorecard.oneTurn":"1 turn","scorecard.turns":"{n} turns","scorecard.delegated":"{n} subagents","scorecard.delegatedOne":"1 subagent","scorecard.brainMeta":"{turns} \xB7 {delegated}","scorecard.brainMetaNoSubagents":"{turns} \xB7 no subagents","scorecard.empty":"Waiting for first task\u2026","scorecard.tip":"Main-session vs subagent tokens on the exact same scale","context.badge":"{pct}% \xB7 {tokens}","context.ttlPill":"TTL {n}m","context.used":"Used","context.limit":"Limit","context.buckets":"Breakdown","context.ttlRemaining":"Estimated cache TTL remaining","context.warnThreshold":"Warning threshold","context.criticalThreshold":"Critical threshold","context.compact":"Context is past the warning line. Run /compact to slim the session.","context.compactCritical":"Context is near the limit. Run /compact now or wrap up.","context.noData":"No context telemetry yet","context.arc":"Brain context occupancy","context.ttlExpired":"Expired","context.bucket.messages":"Messages","context.bucket.system_prompt":"System prompt","context.bucket.system_tools":"Built-in tools","context.bucket.mcp_tools":"MCP tools","context.bucket.skills":"Skills","context.bucket.rules_memory":"Rules & memory","context.bucket.memory_files":"Memory files","context.bucket.host_context":"Host context","star.settled":"Settled","star.settledCount":"Settled \xB7 {n}","star.openGraph":"Toggle graph \u203A","star.empty":"Ask for something and the Brain will dispatch subagents here","star.active":"Active","star.attention":"Needs attention","star.settledGem":"Settled","star.hoverHint":"Hover to preview \xB7 click a node to inspect the graph","status.running":"Running","status.queued":"Queued","status.verifying":"Verifying","status.succeeded":"Succeeded","status.completed":"Completed","status.cancelled":"Cancelled","status.failed":"Failed","status.attention":"Needs attention","status.resolved":"Resolved","status.archived":"Archived","status.dismissed":"Dismissed","status.superseded":"Superseded batch","status.retry":"Resolved by retry","status.downstream":"Fixed downstream","status.pendingReview":"Pending review","status.reviewing":"Reviewing","status.approved":"Review passed","status.crossApproved":"Cross-review passed","status.changesRequested":"Changes requested","status.brainFixed":"Fixed by Brain","status.brainResolved":"Resolved by Brain","status.batchProgressed":"Superseded by batch progress","status.crossRejected":"Cross-review rejected","popover.executor":"Executor","popover.model":"Model","popover.status":"Status","popover.review":"Review","popover.elapsed":"Elapsed","popover.tokens":"Tokens","popover.cache":"Cache","popover.attempts":"Runs","popover.attempt":"Run {n}","graph.runs":"{n} runs","graph.runsTitle":"Executed in {n} rounds (including follow-up/resume runs)","graph.runLabel":"Run {n}","popover.summary":"Summary","popover.noSummary":"No summary was recorded for this task.","popover.files":"Changed files","popover.filesSummary":"+{add} -{del} \xB7 {n} files","popover.noFiles":"No changed files","popover.dismiss":"Mark resolved / archive","popover.openFile":"Open in right pane","failure.duration.sec":"{n}s","failure.duration.min":"{n}m","failure.duration.hour":"{h}h {m}m","failure.timedOut":"Timed out after {duration}","failure.idleTimeout":"No output for {duration}","failure.loopGuard":"Loop guard tripped; paused","failure.failed":"Execution failed","failure.cancelled":"Task cancelled","failure.touchedFiles":"code changed","failure.noTouchedFiles":"no code changed","failure.headline":"{reason} ({touched})","failure.hint":"Ask Brain to retry, click to inspect below","failure.graphHint":"Ask Brain to retry, or mark it resolved below","popover.dependsOn":"Depends on","popover.blocks":"Blocks","popover.noLinked":"No linked tasks","popover.archived":"Archived","popover.attentionResolved":"Marked as resolved","graph.trunk":"Main session","graph.title":"Execution graph","graph.toggle":"Expand / collapse execution graph","graph.taskCount":"{n} tasks","graph.brainIdle":"Brain \xB7 Idle","graph.brainWorking":"Brain \xB7 Working","graph.brainWarning":"Brain \xB7 Warning","graph.brainError":"Brain \xB7 Attention","graph.branch":"Subagent branch","graph.depends":"Depends on","graph.review":"Cross-review","graph.lane":"Lane {n}","graph.empty":"No task lineage to show yet","graph.expand":"Expand details","graph.collapse":"Collapse details","graph.verification":"Verification","graph.files":"Changed files","graph.filesToggle":"{n} files changed","graph.noChecks":"No verification data","graph.check.tests":"Tests","graph.check.typecheck":"Typecheck","graph.check.build":"Build","graph.check.lint":"Lint","graph.check.diffScope":"Scope","graph.check.diff_scope":"Scope","settings.title":"Settings","settings.subtitle":"Applies instantly at 0 tokens \xB7 follows the host","settings.appearance.title":"Appearance","settings.appearance.auto":"Auto-following Antigravity \xB7 {theme}","settings.appearance.dark":"Dark","settings.appearance.light":"Light","settings.appearance.hint":"Theme syncs live from the host context; there is no manual switch.","settings.granularity.title":"Delegation granularity","settings.granularity.coarse":"Coarse","settings.granularity.balanced":"Balanced","settings.granularity.fine":"Fine","settings.granularity.hint.coarse":"Guides how the Brain splits tasks: hand tightly coupled work to one executor end-to-end.","settings.granularity.hint.balanced":"Guides how the Brain splits tasks: split along modules, frontend/backend, and review boundaries.","settings.granularity.hint.fine":"Guides how the Brain splits tasks: split into the smallest independent changes for maximum parallelism.","settings.env.locked":"Locked by env {env}","settings.context.title":"Context alerts","settings.context.warn":"Warning %","settings.context.critical":"Critical %","settings.context.hint":"Warning 30\u201390%, critical 40\u201398%; critical must be at least 5% above warning.","settings.ttl.title":"Cache TTL alert (Est.)","settings.ttl.enable":"Enable TTL alert","settings.ttl.minutes":"Estimated TTL window","settings.ttl.hint":"Estimated from idle time only \u2014 no extra requests are made.","settings.agents.title":"Local agents","settings.agents.available":"Available","settings.agents.unavailable":"Unavailable","settings.agents.version":"Version","settings.agents.default":"Default","settings.agents.defaultActive":"\u2713 Default","settings.agents.setDefault":"Set default","settings.agents.defaultHint":"Only detected executors can be selected.","settings.sidebar.title":"Sidebar Conversation Titles","settings.sidebar.toggle":"Show task status prefix","settings.sidebar.hint":"Shows \u26A1 while running, \u{1F534} for attention, and \u{1F514} while a completion awaits action; turning it off immediately strips managed prefixes and restores the original title.","settings.developer.title":"Developer Tools","settings.developer.showTabs":"Show Trajectory & Statistics tabs","settings.developer.hint":"Hidden by default to keep the cockpit minimal; enable to inspect trajectory and statistics.","settings.language.title":"Language","settings.language.auto":"Auto","settings.language.zh":"\u7B80\u4F53\u4E2D\u6587","settings.language.en":"English","settings.language.hint":"The entire side panel updates immediately.","settings.guards.title":"Hook Safety Guards","settings.guards.strict":"Strict delegation (deny direct AGY code edits)","settings.guards.poll":"Poll guard (block raw log reads & poll loops)","settings.guards.hint":"Saved to config.json and applied on the next hook call \u2014 no restart needed.","settings.reset.button":"Reset to defaults","settings.reset.confirm":"Confirm reset?","settings.reset.cancel":"Cancel","settings.reset.done":"Defaults restored","settings.reset.confirmHint":"Click again to confirm reset","settings.reset.hint":"Only env-unlocked settings are reset; unrelated config keys are preserved.","trajectory.kind.user":"User","trajectory.kind.assistant":"Message","trajectory.kind.tool":"Tool","trajectory.kind.subtool":"Subcall","trajectory.kind.system":"System","trajectory.kind.compaction":"Compact","trajectory.kind.error":"Error","trajectory.failed":"Trajectory request did not complete","trajectory.mode.sequence":"Equal width","trajectory.mode.duration":"Relative duration \xB7 idle compressed","trajectory.mode.time":"Points \xB7 real time","trajectory.mode.actual":"Actual duration \xB7 real time","trajectory.toolbar":"Trajectory toolbar","trajectory.duration":"Duration","trajectory.durationTitle":"Draw the timeline by recorded duration or equal-width count","trajectory.actualTime":"Actual time","trajectory.actualTimeTitle":"Keep real idle gaps between records; off compresses idle time","trajectory.toggleTurns":"Turns","trajectory.toggleTurnsTitle":"Collapse or expand all turns","trajectory.zoomOut":"Zoom timeline out","trajectory.zoomIn":"Zoom timeline in","trajectory.zoomReset":"Reset timeline zoom (or double-click)","trajectory.toggleCalls":"Calls","trajectory.toggleCallsTitle":"Collapse or expand tool results","trajectory.toggleSubcalls":"Subcalls","trajectory.toggleSubcallsTitle":"Collapse or expand subcalls","trajectory.search":"Search trajectory","trajectory.timelineOverview":"Timeline overview","trajectory.eventDetail":"Event detail","trajectory.closeDetail":"Close detail","trajectory.showingCache":"Showing cache, reading the latest trajectory\u2026","trajectory.noHostChannel":"The host has not connected the trajectory data channel","trajectory.hostNoChannel":"The host does not expose a trajectory data channel","trajectory.loadingOlder":"Loading earlier history\u2026","trajectory.loading":"Reading trajectory\u2026","trajectory.emptyEvents":"No events","trajectory.emptyTiming":"No timing data","trajectory.timeline":"Timeline","trajectory.input":"Input","trajectory.model":"Model","trajectory.toolLane":"Tools","trajectory.trackTitle":"Wheel to zoom \xB7 right-drag to pan \xB7 drag to select \xB7 double-click to reset","trajectory.eventTimeline":"Event timeline","trajectory.eventsCount":"{n} events","trajectory.zoomed":"zoomed","trajectory.zoomedBy":"zoomed {duration}","trajectory.noMatch":"No matching events","trajectory.noSession":"No readable session","trajectory.collapsedRows":"{n} rows collapsed","trajectory.thisTurn":"This turn","trajectory.betweenTurns":"Between turns","trajectory.turnNumber":"Turn {n}","trajectory.rowMeta":"{n} rows \xB7 {context} context \xB7 {output} output \xB7 \u2248{duration}","trajectory.loadingShort":"Loading\u2026","trajectory.loadOlder":"Load earlier history","trajectory.callsCount":"{n} calls","trajectory.orphanParent":"Parent call is not on this page","trajectory.thinkingChars":"{n} chars","trajectory.executor":"Executor","trajectory.executorSummary":"{n} jobs \xB7 click to view stdout/stderr","trajectory.modelNotRecorded":"Model not recorded","trajectory.executorStats":"{tokens} tok \xB7 {n} events","trajectory.inputUsage":"{n} input \xB7 {m} output","trajectory.noUsage":"No usage","trajectory.noDuration":"No recorded duration","trajectory.tab.overview":"Overview","trajectory.tab.input":"Input","trajectory.tab.output":"Output","trajectory.tab.usage":"Usage","trajectory.tab.timing":"Timing","trajectory.loadingDetail":"Reading detail\u2026","trajectory.detailUnavailable":"Detail unavailable","trajectory.status":"Status","trajectory.type":"Type","trajectory.sourceRow":"Source row","trajectory.depth":"Depth","trajectory.root":"root","trajectory.depthLevel":"level {n}","trajectory.truncated":"Content truncated","trajectory.thinking":"Thinking","trajectory.noArgs":"This row has no arguments","trajectory.noArgsShort":"No arguments","trajectory.argsTruncated":"Arguments truncated","trajectory.noOutput":"No output","trajectory.noResult":"No result","trajectory.resultTruncated":"Result truncated","trajectory.subcall":"Subcall","trajectory.cacheRead":"Cache read","trajectory.cacheHit":"Cache hit","trajectory.output":"Output","trajectory.contextUsage":"Context","trajectory.stepDuration":"Step time","trajectory.toolDuration":"Tool time","trajectory.start":"Start","trajectory.timingFallback":"This step has no native timing; durations are inferred from adjacent transcript events.","trajectory.timingNative":"Native timing comes from AGY step metadata (microsecond precision); model completion uses a separate timestamp.","trajectory.job":"Job","trajectory.project":"Project","trajectory.durationLabel":"Duration","trajectory.tokenLabel":"Token","trajectory.tokenSummary":"{n} \xB7 cached {cached}","trajectory.loadingLog":"Reading logs\u2026","trajectory.stdoutLines":"stdout \xB7 {n} lines","trajectory.stderrLines":"stderr \xB7 {n} lines","trajectory.noStdout":"No stdout","trajectory.logTruncated":"Log truncated","stats.failed":"Statistics request did not complete","stats.loading":"Reading statistics\u2026","stats.toolbar":"Statistics controls","stats.totals":"Totals row","stats.events":"Events","stats.contextDelta":"Context delta","stats.contextMode":"Context basis","stats.latest":"Latest","stats.latestTitle":"Turn rows show the last step's prompt size","stats.cumulative":"Cumulative","stats.cumulativeTitle":"Turn rows sum the prompt size of every step in the turn","stats.expandAll":"Expand all","stats.collapseAll":"Collapse all","stats.noHostChannel":"The host has not connected the statistics data channel","stats.hostNoChannel":"The host does not expose a statistics data channel","stats.older":"{n} earlier turns","stats.loadOlder":"Load earlier","stats.title":"Session statistics","stats.noProject":"Unassigned project","stats.timeEstimated":"Timing inferred from timestamps","stats.timeNative":"Native timing","stats.turns":"Turns","stats.stepsCount":"{n} steps","stats.model":"Model","stats.cache":"{pct} cached","stats.tools":"Tools","stats.calls":"{n} calls","stats.firstToken":"First token","stats.notRecorded":"Not recorded","stats.ttftAvg":"avg of {n} text steps","stats.nativeTimingUnavailable":"Native timing unavailable","stats.textGeneration":"Text generation","stats.speedUnavailable":"Speed unavailable","stats.output":"Output","stats.composition":"Time composition","stats.compositionValue":"Model {llm} \xB7 Tools {tool}","stats.estimatedNote":"AGY conversation database unavailable; timing falls back to transcript second-level timestamps, so TPS is not computed to avoid distortion.","stats.nativeNote":"Timing comes from AGY step metadata (microsecond precision); first-token and TPS count only text-answer steps, tool arguments are excluded from decode speed.","stats.range":"Range","stats.trigger":"Trigger","stats.content":"Content","stats.colContext":"Context","stats.colOutput":"Output","stats.cacheCol":"Cache","stats.colFirstToken":"First token","stats.colModel":"Model","stats.colTools":"Tools","stats.colComposition":"Time composition","stats.empty":"No statistics","stats.total":"Total","stats.totalMeta":"\xB7 {turns} turns \xB7 {steps} steps","stats.modelTools":"Model {llm} \xB7 Tools {tool}","stats.failedPill":"Failed {n}","stats.betweenEvents":"Between-turn event","stats.answer":"Answer","stats.lowCache":"Low cache","stats.lowCacheTitle":"Cache hit below 50%","stats.between":"Between turns","stats.callTotal":"{n} calls total: {calls}","stats.turnMeta":"Model {llm} \xB7 Tools {tool} \xB7 Wall {wall}","stats.stepsUsed":"{n} steps","stats.stepsFiltered":"{n} steps used {filter}","stats.clearFilter":"Clear filter","stats.tailOnly":"Only latest {n} steps","stats.showAll":"Show all {n} steps","stats.kind.compaction":"Compacted","stats.kind.error":"Error","stats.kind.system":"System","stats.eventDuration":"Event {duration}","stats.pending":"Pending {n}","stats.stepNumber":"Step #{n}","stats.stepDurationApprox":"Wall \u2248{duration}","stats.loadingDetail":"Reading detail\u2026","stats.detailUnavailable":"Detail unavailable","stats.textTruncated":"Text truncated","stats.args":"Arguments","stats.noArgs":"No arguments","stats.result":"Result","stats.noResult":"No result","stats.subcall":"Subcall","stats.stepMeta":"Step #{n} \xB7 {status}","stats.noDetail":"No detail","graph.brainTitle":"AGY Brain","labels.role.explorer":"Code exploration","labels.role.reviewer":"Code review","labels.role.tester":"Verification","labels.role.implementer":"Implementation","labels.role.default":"Collaboration task","labels.loopTripped":"Loop tripped","labels.loopWarning":"Loop warning","labels.done":"Done","labels.timedOut":"Timed out","labels.failed":"Failed","labels.thinking":"Thinking","labels.verifying":"Verifying","labels.executing":"Executing","labels.slow":"Slow","labels.stalled":"Stalled","labels.queued":"Queued","labels.pending":"Pending","labels.granularity.coarse":"Coarse","labels.granularity.fine":"Fine","labels.granularity.balanced":"Balanced","labels.phase.explore":"Explore","labels.phase.plan":"Plan","labels.phase.execute":"Execute","labels.phase.review":"Review","labels.phase.verify":"Verify","labels.phase.default":"Collaborate","labels.noSummary":"No summary yet; the task is still running.","labels.idleTimeout":"Idle timeout","labels.runtimeTimeout":"Runtime timeout","format.noTelemetry":"No telemetry","format.telemetrySummary":"{tokens} \xB7 {cache} \xB7 {turns} turns \xB7 {errors} errors","format.gate.passed":"Passed","format.gate.failed":"Failed","format.gate.warning":"Warning","format.gate.skipped":"Skipped","format.gate.pending":"Pending","format.gate.unverified":"Unverified","format.gate.unknown":"Unknown","format.review.approved":"Approved","format.review.changesRequested":"Changes requested","format.review.pending":"Pending review","format.review.none":"No review needed","format.gateUnit":"Unit","format.gateType":"Types","format.gateBuild":"Build","format.gateScope":"Scope","format.gateReview":"Review","window.sinceReset":"Since reset","window.today":"Today","window.7d":"7d","window.all":"All","monitor.untitled":"Untitled conversation","side.detail.tab.overview":"Overview","side.detail.tab.files":"Files","side.detail.tab.logs":"Logs","side.detail.processing":"Processing\u2026","side.detail.confirmAgain":"Confirm again","side.detail.back":"\u2190 Back to overview","side.detail.cancel":"Cancel","side.detail.merge":"Merge branch","side.detail.cleanup":"Clean up","side.detail.crossReview":"Cross review","side.detail.aria":"Task detail","side.detail.telemetry":"Telemetry","side.detail.verification":"Verification","side.detail.summary":"Summary","side.detail.input":"Total input","side.detail.cached":"Cache hit","side.detail.net":"Net new","side.detail.output":"Output","side.detail.turnsCalls":"Turns / calls","side.detail.errorsCost":"Errors / cost","side.detail.cacheTitle":"Cached {tokens}","side.detail.errorsOnly":"{n} times","side.detail.stageSuffix":"{phase} stage","side.detail.elapsedSuffix":"Elapsed {duration}","side.detail.noVerification":"No verification data","side.detail.noChecks":"No verification checks","side.detail.filesCount":"{n} files","side.detail.outside":"Outside scope: {paths}","side.detail.notCrossReviewed":"Not cross-reviewed","side.detail.noFiles":"No changed files","side.detail.noLogs":"No log output yet.","side.detail.unit":"Unit tests","side.detail.typeCheck":"Type check","side.detail.build":"Build","side.detail.lint":"Lint","side.detail.scope":"Scope","side.detail.review":"Review","side.detail.checks":"Verification checks","side.detail.loopTrippedReason":"Repeated errors or actions tripped loop protection; the task is paused.","side.detail.loopWarningReason":"Repeated actions or rising errors detected; keep an eye on this task.","side.detail.cockpitAria":"GeminIron cockpit","main.stage.idle":"Standby","main.stage.preparing":"Preparing\u2026","main.stage.thinking":"Thinking\u2026","main.stage.working":"Working\u2026","main.stage.verifying":"Verifying\u2026","main.stage.done":"Done","main.stage.blocked":"Needs attention","main.step":"Step {n}","main.allProjects":"All projects","main.currentProject":"Current project","main.tempTask":"Ad-hoc task","main.defaultRole":"Collaboration task","main.agyScheduler":"AGY scheduler","main.verificationTitle":"Verification: {status}","main.loopTrippedShort":"Tripped","main.loopWarningShort":"Loop","main.viewJob":"View {title}","main.collabLayer":"Collaboration layer {n}","main.noCollabTasks":"No collaboration tasks","main.collabNodes":"Agent collaboration nodes","main.drawer.processing":"Processing\u2026","main.drawer.confirmAgain":"Confirm again","main.drawer.cancel":"Cancel task","main.drawer.merge":"Merge branch","main.drawer.cleanup":"Clean worktree","main.drawer.requesting":"Requesting\u2026","main.drawer.crossReview":"Request cross-review","main.drawer.noGate":"No verification","main.drawer.retrying":"Retrying\u2026","main.drawer.retry":"Retry","main.drawer.close":"Close detail","main.allBatches":"All batches","main.health.tripped":"Tripped \xB7 {n}","main.health.warning":"Loop warning \xB7 {n}","main.health.cache":"Cache {pct} \xB7 {tokens}","main.health.jobs":"{n} tasks","main.refresh":"Refresh","main.requestFailed":"Request did not complete","main.schedulerUnavailable":"Cannot reach the scheduler right now; keeping the current canvas.","main.actionNotApplied":"The scheduler did not apply this action.","main.cancelled":"Task cancelled","main.merged":"Changes merged","main.cleaned":"Worktree cleaned","main.actionFailed":"Action failed: {error}","main.retryPrompt":'Please retry task "{title}", keeping the goal and constraints unchanged, and explain why the previous run failed.',"main.retryRequested":"Re-run requested.","main.retryFailed":"Retry failed: {error}","main.crossReviewPrompt":'Ask AGY to dispatch an executor different from {vendor} to independently cross-review the completed task "{title}" (job_id: {id}). Focus on implementation correctness, regression risk, verification evidence and diff scope, and return a structured review verdict.',"main.crossReviewRequested":"AGY has been asked to dispatch an independent cross-review.","main.crossReviewFailed":"Cross-review request failed: {error}","main.hostConnectFailed":"Cannot connect to the host: {error}","main.loopTripped":"Loop tripped","main.loopWarning":"Loop warning","toast.granularityUnsupported":"This scheduler version cannot change granularity directly; adjust it from the brain.","toast.granularityUpdated":"Granularity updated \xB7 instant, 0 tokens","toast.granularityFailed":"Granularity change did not apply. Please retry.","toast.jobCancelled":"Task cancelled","toast.reported":"Reported to the brain","toast.dismissed":"Deferred completion dismissed","toast.monitorUnsupported":"This host does not support editing monitor settings online.","toast.attentionResolved":"Marked as resolved","toast.openFileFailed":"Could not open the file automatically; check the full task list.","toast.takeoverSent":"Takeover instruction sent to the brain","toast.copyInstruction":`Copy and send this instruction:
{text}`,"cockpit.standalone":"Context monitoring only \xB7 no dsh / claude / codex CLI detected","cockpit.takeoverLabel":"Hand to the brain","cockpit.takeoverTitle":"Send diagnostics and a repair instruction to the AGY main brain","cockpit.taskDefault":"Task","cockpit.waitingDispatch":"Waiting for dispatch","cockpit.gate.unit":"Unit tests","cockpit.gate.type":"Type check","cockpit.gate.build":"Build","cockpit.gate.scope":"Scope","cockpit.reviewer":"Reviewer","cockpit.scopeOutside":"Changes outside the expected directories ({paths})","cockpit.scopeConfirm":"Change scope needs confirmation","cockpit.reviewRejected":"Review rejected","cockpit.gateConfirm":"Some verification items need your confirmation","cockpit.brainPill.tripped":"Dispatch stopped","cockpit.brainPill.warn":"Coordinating blockers","cockpit.brainPill.running":"Awaiting report \xB7 0 tokens","cockpit.brainPill.done":"Round summarized","cockpit.brainPill.idle":"Standby","cockpit.nodePill.tripped":"Tripped","cockpit.nodePill.failed":"Failed","cockpit.nodePill.gateFailed":"Verification failed","cockpit.nodePill.stalled":"Stalled","cockpit.nodePill.loopWarn":"Loop warning","cockpit.nodePill.gateWarn":"Gate warning","cockpit.nodePill.passed":"\u2713 Passed","cockpit.nodePill.verifying":"Verifying","cockpit.nodePill.running":"Running","cockpit.nodePill.queued":"Queued","cockpit.nodeActivity.tripped":"No progress across rounds; stopped and waiting for action.","cockpit.nodeActivity.stalled":"No new output for {idle}; waiting for the next step.","cockpit.nodeActivity.loopWarn":"Repeated errors or the round limit was reached; waiting for action.","cockpit.nodeActivity.gateFailed":"Verification failed: {detail}.","cockpit.nodeActivity.gateWarn":"Gate warning: {detail}.","cockpit.nodeActivity.done":"All verification items passed; results returned to the brain.","cockpit.nodeActivity.running":"Running; progress refreshes automatically.","cockpit.nodeActivity.waiting":"Waiting for upstream tasks to finish.","cockpit.brainTitle":"AGY Brain","cockpit.brainSubtitle":"Planning & summary","cockpit.brainDetail.working":"Product planning and dispatch hub \xB7 waiting for batch results in the background at zero tokens.","cockpit.brainDetail.tripped":"Dispatch stopped \xB7 waiting for you to decide whether to take over the repair.","cockpit.brainDetail.done":"This round is summarized \xB7 ready for the next batch whenever you are.","cockpit.brainDetail.idle":"Product planning and dispatch hub \xB7 standing by.","cockpit.reviewPill.pending":"Pending review","cockpit.reviewPill.rejected":"Rejected","cockpit.reviewPill.reviewing":"Reviewing","cockpit.reviewPill.approved":"\u2713 Approved","cockpit.review.title.cross":"Cross-engine review","cockpit.review.title.single":"Review","cockpit.review.subtitle.cross":"Independent re-check","cockpit.review.subtitle.single":"Same-engine re-check","cockpit.review.note":"Independently re-check correctness and regression risk.","cockpit.nodeDefault":"Execution node","cockpit.brainActivity.working":"Planning and dispatching\u2026","cockpit.brainActivity.tripped":"Dispatch stopped","cockpit.brainActivity.done":"Round summarized","cockpit.brainActivity.idle":"Standing by","cockpit.system":"System prompt","cockpit.tools":"Built-in tools","cockpit.mcp":"MCP tools","cockpit.rules":"Rules & memory","cockpit.history":"Conversation history","cockpit.checkpoint":"Compaction checkpoint","cockpit.turn":"Turn {n}","cockpit.savedShare":"Local CLI workers handled {share}% of execution-time read/write context; the main session keeps only decisions and verification.","cockpit.savedLocal":"Local CLI workers read, write and test in an isolated environment; the main session only receives verdicts.","cockpit.savedBasisShare":"Subagent total tokens / (subagent total tokens + current main-brain context tokens), as a percentage.","cockpit.savedBasisNet":"Conservative lower bound: sum of net-new input tokens from subagent telemetry (excluding output and main-brain replay cost).","cockpit.currentProject":"Current project","cockpit.completedTask":"Completed task","cockpit.pulse.failureText":"\u25B2 {n} tripped{name}","cockpit.pulse.failureTip":"{name} stopped; verification failed. Check the log tail or hand the repair to the brain.","cockpit.pulse.stalledText":"\u25B2 {n} stalled {idle}{target}","cockpit.pulse.stalledTip":"{vendor} \xB7 {title} has produced no new output for {idle}; check the log tail.","cockpit.pulse.loopText":"\u25B2 {n} loop warnings{target}","cockpit.pulse.loopTip":"{vendor} \xB7 {title} reported repeated errors or hit the round limit; check the log tail and take over.","cockpit.pulse.gateText":"\u25B2 {n} gate warnings{target}","cockpit.pulse.gateTip":"Gate warning: {detail}. Check the log tail or hand the repair to the brain.","cockpit.pulse.gateTipNone":"Some verification items need attention.","cockpit.pulse.runningText":"In progress \xB7 {n} running","cockpit.pulse.runningTip":"{n} nodes are running; gate and review results are summarized when they finish.","cockpit.pulse.doneText":"All clear \xB7 {n} completed","cockpit.pulse.doneTip":"Every node finished and passed verification; results returned to the brain.","cockpit.pulse.idleText":"Standby \xB7 ready to dispatch","cockpit.pulse.idleTip":"Describe the need and it is split and dispatched at the current granularity.","cockpit.failureReason.tripped":"No progress across rounds; execution stopped","cockpit.failureReason.gate":"Verification failed: {detail}","cockpit.failureReason.failed":"Execution failed or verification did not pass","cockpit.failureTip.failed":"{vendor} ({title}) {reason}; check the log tail or hand the repair to the brain.","cockpit.failureTip.stalled":"{vendor} ({title}) has produced no new output for {idle}; check the log tail to see whether it is stuck.","cockpit.failureTip.loop":"{vendor} ({title}) reported repeated errors or hit the round limit; check the log tail and take over.","cockpit.failureTip.gate":"{vendor} ({title}) gate warning: {detail}.","cockpit.progress.none":"No active nodes this round \xB7 standing by","cockpit.progress.done":"{count} nodes this round \xB7 all verification passed","cockpit.progress.tripped":"{count} nodes this round \xB7 {bad} need attention","cockpit.progress.running":"Round progress: {passed}/{count} passed","cockpit.progress.parallel":"Round progress: {passed}/{count} passed \xB7 {running} in parallel","ledger.ttlExpired":"\u23F1 Cache expired","ledger.ttlRemaining":"\u23F1 Cache left {minutes}m{seconds}s","ledger.turnLabel":"Turn {n} \xB7 hit {hit}%{gap}{newInput}{cold}","ledger.gap":" \xB7 {seconds}s since last turn","ledger.newInput":" \xB7 +{tokens} new input","ledger.unexpectedCold":" \xB7 unexpected cold start","ledger.expectedCold":" \xB7 expected cold start","ledger.reserveTip":"Auto-compaction reserve \xB7 {pct}% \xB7 about {tokens} tokens","ledger.mainContext":"Main session context {used} / {limit}","ledger.reserve":"Compact reserve {pct}%","ledger.remainToWarn":"{remain} left before the {line} warning line","ledger.overWarn":"{over} past the {line} warning line","ledger.autoReserve":"Auto-compaction reserve {pct}%","ledger.cache":"Cache {pct}","ledger.sparkTitle":"Last 12 turns cache heartbeat","ledger.sparkNoData":"No per-turn data","ledger.sparkEmpty":"After a turn is recorded, each request's cache-hit trend appears here.","ledger.compactCheckpoint":"Last /compact checkpoint","ledger.sparkLatest":"Latest hit {pct}%{cold}{executor}","ledger.sparkUnexpectedDrop":" \xB7 unexpected cache drop","ledger.sparkExecutorAgg":" \xB7 executor aggregate","ledger.sparkHigh":"\u226580% high hit","ledger.sparkExpected":"Expected cold start","ledger.sparkUnexpected":"Unexpected cache drop","ledger.brain":"Antigravity brain","ledger.brainTurns":"{n} turns","ledger.brainSub":"Only decisions, splitting and verification","ledger.local":"Executor CLIs DSH / Claude / Codex","ledger.localTurns":"{n} turns","ledger.localSub":"Zero main-session bloat","ledger.localSubCost":"Est. {cost} \xB7 zero main-session bloat","ledger.calloutWarn":"Main session {tokens}{ttl}; trim it or wrap up with a handoff.","ledger.calloutTtl":" and the cache is about to expire","ledger.calloutNoTtl":" is past the warning line","ledger.compact":"One-click /compact","ledger.handoff":"Generate handoff and start a new session","ledger.windowAria":"Usage window","ledger.reset":"Since reset","ledger.openUsage":"View full history \u2197","ledger.compactPrompt":"/compact compact this conversation context: keep key decisions, undelivered task list and gate results, discard other details.","ledger.handoffPrompt":"The main session context is heavy now. Produce a concise handoff summary (completed items, undelivered tasks, gate results and next steps) so I can start a new session.","ledger.noPrefill":"This environment cannot prefill automatically; copy the suggested instruction manually.","ledger.prefilled":"Instruction prefilled and input focused \xB7 press \u21B5 to send (not sent automatically)","ledger.prefillFailed":"Prefill failed; type the instruction manually.","settings.saved":"Settings saved","settings.probing":"Re-checking executors\u2026","settings.probed":"Executor status updated","settings.failed":"Could not sync settings. Please retry.","settings.rejected":"Not saved: {error}","settings.resetNoResult":"Reset failed: the backend returned no authoritative settings. Refresh and retry."},jr={zh:Di,en:Nr},zr=new Set(["messages","system_prompt","system_tools","mcp_tools","skills","rules_memory","memory_files","host_context"]);function Bi(t){return zr.has(t.key)?u(`context.bucket.${t.key}`):t.label?.trim()||t.key}function Gi(t){let e=typeof t=="string"?t.trim().toLowerCase():"";return e==="zh"||e==="zh-cn"||e==="zh-hans"||e==="chinese"?"zh":e==="en"||e==="en-us"||e==="en-gb"||e==="english"?"en":"auto"}function Fr(t){return typeof t=="string"&&/^zh\b|^zh[-_]/i.test(t.trim())}function Dr(t,e,i){let n=Gi(t);return n==="zh"||n==="en"?n:Fr(e||i||"")?"zh":"en"}function Br(t,e){return e?t.replace(/\{(\w+)\}/g,(i,n)=>{let r=e[n];return r==null?i:String(r)}):t}function Ui(t){return!Number.isFinite(t)||t<=0?"0":Math.round(t).toLocaleString("en-US")}var Yt=class{language="zh";setting="auto";hostLocale=null;listeners=new Set;getLanguage(){return this.language}getSetting(){return this.setting}setHostLocale(e){this.hostLocale=typeof e=="string"&&e.trim()?e.trim():null,this.apply(this.setting)}setLanguage(e){return this.apply(Gi(e)),this.language}apply(e){this.setting=e;let i=typeof navigator<"u"&&typeof navigator.language=="string"?navigator.language:null,n=Dr(e,this.hostLocale,i);if(n!==this.language){this.language=n;for(let r of this.listeners)try{r(n)}catch{}}}onChange(e){return this.listeners.add(e),()=>this.listeners.delete(e)}t(e,i){let n=jr[this.language][e]??Di[e]??e;return Br(n,i)}},vt=new Yt;function u(t,e){return vt.t(t,e)}function Le(t){return vt.setLanguage(t)}function Ve(){return vt.getLanguage()}function xt(t){return vt.onChange(t)}function nt(t){try{globalThis.localStorage?.setItem("geminiron:language",t)}catch{}}function M(t){return t.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;")}function Xt(t,e,i){return t+(e-t)*i}function Vi(t){return t-Math.floor(t)}function Zt(t,e){let i=Math.floor(t),n=Math.floor(e),r=t-i,o=e-n;r=r*r*(3-2*r),o=o*o*(3-2*o);let a=ge(i,n),s=ge(i+1,n),l=ge(i,n+1),d=ge(i+1,n+1);return a+(s-a)*r+(l-a)*o+(a-s-l+d)*r*o}function ge(t,e){let i=Math.sin(t*12.9898+e*78.233)*43758.5453;return i-Math.floor(i)}function ti(t,e){let i=Math.PI*(3-Math.sqrt(5)),n=1-2*(t+.5)/e,r=Math.sqrt(1-n*n),o=t*i;return[r*Math.cos(o),n,r*Math.sin(o)]}function Gr(t,e){return Math.atan2(Math.sin(t-e),Math.cos(t-e))}function Ae(t,e,i,n,r){let o=Math.sin(e),a=Math.cos(e),s=Math.sin(t),l=Math.cos(t);return(d,p,h)=>{let g=d*l+h*s,f=-d*s+h*l,m=p*a-f*o,v=p*o+f*a;return[i+g*r,n-m*r,v]}}function Ji(t,e,i,n){if(!n){let o=Math.round((i?1-t:t)*255);return`rgba(${o},${o},${o},${e})`}let r=o=>Math.round(i?o*(1-t):o+(255-o)*t);return`rgba(${r(n.r)},${r(n.g)},${r(n.b)},${e})`}function Ki(t,e,i,n=.3,r){for(let o of e){let a=o.a??1,s=Math.min(1,Math.max(0,o.white));t.fillStyle=Ji(s,a,i,r),t.beginPath(),t.arc(o.x,o.y,o.r,0,Math.PI*2),t.fill()}}function Yi(t,e,i,n){for(let r of e){let o=r.a??1,a=Math.min(1,Math.max(0,r.white));t.strokeStyle=Ji(a,o,i,n),t.lineWidth=r.w,t.beginPath(),t.moveTo(r.x1,r.y1),t.lineTo(r.x2,r.y2),t.stroke()}}function Te(t,e,i=.3){let n=[];for(let r of t)(r.a??1)<.02||(r.r=Math.max(i,r.r),n.push(r));return n.sort((r,o)=>r.z-o.z),{dots:n,lines:e.filter(r=>(r.a??1)>=.02)}}function rt(t,e,i,n){e.lines.length&&Yi(t,e.lines,i,n),Ki(t,e.dots,i,.3,n)}function Pe(t,e){return(t/300)**e}var Ur=[["latRings","lonDensity"],["rings","lonDensity"],["lanes","segs"]],qr=["orbitN","ghostN","nodeN","strandN","signals"],Wr=["iconD"],Vr=["rBase","rDepth","rActive","rDot","ghostR","partR","partRDepth","nodeR","nodeRDepth"];function Jr(t,e){let i={...t},n=new Set,r=Math.sqrt(e);for(let[o,a]of Ur){let s=i[o],l=i[a];s!=null&&l!=null&&!n.has(o)&&!n.has(a)&&(i[o]=Math.max(2,Math.round(s*r)),i[a]=Math.max(2,Math.round(l*r)),n.add(o),n.add(a))}for(let o of qr){let a=i[o];a!=null&&a!==0&&!n.has(o)&&(i[o]=Math.max(1,Math.round(a*e)))}for(let o of Wr){let a=i[o];a!=null&&(i[o]=Math.max(.02,a*e))}return i}function Kr(t,e){let i={...t};for(let n of Vr){let r=i[n];r!=null&&(i[n]=r*e)}return i.rSizeMul=(i.rSizeMul??1)*e,i}var Yr={globe:{latRings:17,lonDensity:44,rBase:.6,rDepth:1.7,rBoost:1,inkFar:.62,inkSpan:.54,rsPow:.6,rMin:.3},orbits:{orbitN:12,ghostN:40,ghostR:.9,ghostA:.5,particles:3,partR:1.2,partRDepth:1.6,rsPow:.6,rMin:.3},rubik:{latRings:15,lonDensity:40,moveCount:14,rBase:.6,rDepth:1.7,rActive:.3,inkFar:.62,inkSpan:.54,rsPow:.6,rMin:.3},wave:{rings:15,lonDensity:40,rBase:.6,rDepth:1.7,rsPow:.6,rMin:.3},web:{nodeN:30,thr:.72,signals:5,nodeR:1.4,nodeRDepth:1.8,lineW:.8,rsPow:.6,rMin:.3},braid:{strandN:52,turns:3,ghostN:150,rBase:1.2,rDepth:1.8,rsPow:.6,rMin:.3},ribbon:{lanes:5,segs:88,ghostN:150,rBase:1.1,rDepth:1.7,rsPow:.6,rMin:.3},ring:{lanes:5,segs:88,ghostN:0,faceOn:1,rBase:1.1,rDepth:1.7,rsPow:.6,rMin:.3},morph:{rDot:.021,iconD:1,rMin:.25}},Xr=(t,e,i)=>{let n=t/2,r=t/2,o=t/2*.76,a=Ae(e*.4,.3,n,r,1),s=Pe(t,i.rsPow??.6),l=[],d=i.ghostN??150;for(let g=0;g<d;g++){let f=ti(g,d),[m,v,b]=a(f[0]*o,f[1]*o,f[2]*o),C=(b/o+1)/2;l.push({x:m,y:v,z:b,r:.8*s,white:.78,a:.1+.22*C})}let p=i.strandN??52,h=i.turns??3;for(let g=0;g<3;g++){let f=g/3*2*Math.PI;for(let m=0;m<p;m++){let v=(Vi(m/p+e*.045)*2-1)*.96,b=Math.sqrt(Math.max(0,1-v*v)),C=Math.min(1,(1-Math.abs(v))/.1),x=v*Math.PI*h+f,w=1+.075*Math.sin(v*Math.PI*h*2+f*2+e*.8),y=b*o*w,[_,O,L]=a(Math.cos(x)*y,v*o*w,Math.sin(x)*y),P=(L/o+1)/2;l.push({x:_,y:O,z:L,r:((i.rBase??1.2)+(i.rDepth??1.8)*P)*s,white:.55-.45*P,a:C*(.45+.55*P)})}}return Te(l,[],i.rMin)};function Zr(t,e,i,n){let r=2*e*i+n,o=t%r,a=new Array(e).fill(0),s=-1;if(o<2*e*i){let l=Math.floor(o/i),d=(o-l*i)/i,h=1-(1-Math.min(1,d/.7))**3;if(l<e){for(let g=0;g<l;g++)a[g]=1;a[l]=h,s=l}else{let g=2*e-1-l;for(let f=0;f<g;f++)a[f]=1;a[g]=1-h,s=g}}return{amount:a,active:s}}function Qr(t,e,i){let[n,r,o]=t,a=!1;for(let s=0;s<e.length;s++){if(i.amount[s]<=0)continue;let l=e[s],d=l.axis===0?n:l.axis===1?r:o;if(d<l.lo||d>=l.hi)continue;s===i.active&&(a=!0);let p=l.ang*i.amount[s],h=Math.cos(p),g=Math.sin(p);if(l.axis===0){let f=r*h-o*g;o=r*g+o*h,r=f}else if(l.axis===1){let f=n*h+o*g;o=-n*g+o*h,n=f}else{let f=n*h-r*g;r=n*g+r*h,n=f}}return[n,r,o,a]}function eo(t){let e=[];for(let i=0;i<t;i++){let n=Math.min(2,Math.floor(ge(i,2.3)*3)),r=-1+.5*Math.min(3,Math.floor(ge(i,5.9)*4)),o=ge(i,7.7)<.5?1:-1;e.push({axis:n,lo:r,hi:r+.5,ang:o*Math.PI/2})}return e}var to=(t,e,i)=>{let r=t/2,o=t/2,a=t/2*.82,s=.4+.06*Math.sin(e*.35),l=Ae(e*.5,s,r,o,a),d=e*(.5+(1.7-.5)*(i.scanMul??1)),p=Pe(t,i.rsPow??.6),h=i.dimBase??1,g=[],f=i.latRings??17,m=i.lonDensity??44;for(let v=0;v<=f;v++){let b=-Math.PI/2+v/f*Math.PI,C=Math.cos(b),x=Math.sin(b),w=Math.max(1,Math.round(Math.abs(C)*m));for(let y=0;y<w;y++){let _=y/w*2*Math.PI,[O,L,P]=l(C*Math.cos(_),x,C*Math.sin(_)),S=(P+1)/2,A=Gr(_+e*.5,d),R=Math.exp(-(A*A)/.18)*Math.max(0,P);g.push({x:O,y:L,z:P,r:((i.rBase??.6)+(i.rDepth??1.7)*S+(i.rBoost??1)*R)*p,white:(i.inkFar??.62)-(i.inkSpan??.54)*S,a:h+(1-h)*Math.min(1,R)})}}return Te(g,[],i.rMin)},io=(t,e,i)=>{let n=t/2,r=t/2,o=t/2*.82,a=Ae(e*.55,.35+.1*Math.sin(e*.9),n,r,o),s=Pe(t,i.rsPow??.6),l=i.moveCount??14,d=eo(l),p=Zr(e,l,.42,1.2),h=[],g=i.latRings??15,f=i.lonDensity??40;for(let m=0;m<=g;m++){let v=-Math.PI/2+m/g*Math.PI,b=Math.cos(v),C=Math.sin(v),x=Math.max(1,Math.round(Math.abs(b)*f));for(let w=0;w<x;w++){let y=w/x*2*Math.PI,[_,O,L,P]=Qr([b*Math.cos(y),C,b*Math.sin(y)],d,p),[S,A,R]=a(_,O,L),E=(R+1)/2;h.push({x:S,y:A,z:R,r:((i.rBase??.6)+(i.rDepth??1.7)*E+(P?i.rActive??.3:0))*s,white:(i.inkFar??.62)-(i.inkSpan??.54)*E-(P?.14:0)})}}return Te(h,[],i.rMin)},no=(t,e,i)=>{let n=t/2,r=t/2,o=t/2*.874,a=Ae(e*.18,.38,n,r,1),s=Pe(t,i.rsPow??.6),l=[],d=i.rings??15,p=i.lonDensity??40;for(let h=0;h<=d;h++){let g=-Math.PI/2+h/d*Math.PI,f=Math.cos(g),m=Math.sin(g),v=.62*Math.sin(e*2.1-h*.52)+.38*Math.sin(e*1.27+h*.83),b=o*(.88+.105*v),C=Math.max(1,Math.round(Math.abs(f)*p));for(let x=0;x<C;x++){let w=x/C*2*Math.PI,[y,_,O]=a(f*Math.cos(w)*b,m*b,f*Math.sin(w)*b),L=(O/o+1)/2,P=Math.max(0,v);l.push({x:y,y:_,z:O,r:((i.rBase??.6)+(i.rDepth??1.7)*L)*(1+.4*P)*s,white:.66-.56*L-.1*P})}}return Te(l,[],i.rMin)};function ro(t){return t*t*(3-2*t)}function Xi(t){let e=t.length,i=[],n=0;for(let r=0;r<e;r++){let o=t[r],a=t[(r+1)%e],s=Math.hypot(a[0]-o[0],a[1]-o[1]);i.push(s),n+=s}return r=>{let o=r*n,a=0;for(;o>i[a]&&a<e-1;)o-=i[a],a++;let s=t[a],l=t[(a+1)%e],d=i[a]?Math.min(1,o/i[a]):0;return[s[0]+(l[0]-s[0])*d,s[1]+(l[1]-s[1])*d]}}var oo=t=>{let e=-Math.PI/2+t*2*Math.PI;return[Math.cos(e)*.24,Math.sin(e)*.24]},ao=Xi([[0,-.26],[.24,.16],[-.24,.16]]),so=Xi([[0,-.2],[.2,-.2],[.2,.2],[-.2,.2],[-.2,-.2]]),Qt=[oo,ao,so];function lo(t){return Math.max(6,Math.round(34*t))}var ei=1.4,Zi=.9,kt=ei+Zi,co=(t,e,i)=>{let n=Qt.length,r=e%(kt*n),o=i.shape!=null&&i.shape>=0&&i.shape<n?Math.floor(i.shape):-1,a=o>=0?o:Math.floor(r/kt),s=o>=0?e%kt:r-a*kt,l=o>=0?0:s>ei?ro((s-ei)/Zi):0,d=i.spread??1,p=Qt[a],h=o>=0?p:Qt[(a+1)%n],g=160,f=[];for(let L=0;L<g;L++){let P=L/g,S=p(P),A=h(P);f.push([(S[0]+(A[0]-S[0])*l)*d,(S[1]+(A[1]-S[1])*l)*d])}let m=[],v=0;for(let L=0;L<g;L++){let P=f[L],S=f[(L+1)%g],A=Math.hypot(S[0]-P[0],S[1]-P[1]);m.push(A),v+=A}let b=lo(i.iconD??1),C=(i.rDot??.021)*1.35*d,x=1+.02*Math.sin(s*3.1),w=[],y=t/2,_=0,O=0;for(let L=0;L<b;L++){let P=L/b*v;for(;O+m[_]<P&&_<g-1;)O+=m[_],_++;let S=f[_],A=f[(_+1)%g],R=m[_]?Math.min(1,(P-O)/m[_]):0,E=(S[0]+(A[0]-S[0])*R)*x,H=(S[1]+(A[1]-S[1])*R)*x;w.push({x:y+E*t,y:y+H*t,z:0,r:Math.max(.35,C*t),white:.1})}return Te(w,[],i.rMin)},po=(t,e,i)=>{let n=t/2,r=t/2,o=t/2*.82,a=Ae(e*.12,.3,n,r,1),s=Pe(t,i.rsPow??.6),l=[],d=i.orbitN??12,p=i.ghostN??40,h=i.particles??3;for(let g=0;g<d;g++){let f=ge(g,1.7),m=ge(g,5.2),v=ge(g,8.9),b=o*(.45+.52*f),C=f*2*Math.PI,x=Math.acos(2*m-1),w=Math.sin(x)*Math.cos(C),y=Math.cos(x),_=Math.sin(x)*Math.sin(C),O=-y,L=w,P=0,S=Math.max(1e-6,Math.sqrt(O*O+L*L));O/=S,L/=S;let A=y*P-_*L,R=_*O-w*P,E=w*L-y*O,H=(.25+.55*v)*(v>.5?1:-1);for(let F=0;F<p;F++){let z=F/p*2*Math.PI,[G,K,j]=a((O*Math.cos(z)+A*Math.sin(z))*b,(L*Math.cos(z)+R*Math.sin(z))*b,(P*Math.cos(z)+E*Math.sin(z))*b),U=(j/b+1)/2;l.push({x:G,y:K,z:j,r:(i.ghostR??.9)*s,white:.72,a:(i.ghostA??.5)*(.4+.6*U)})}for(let F=0;F<h;F++){let z=e*H+F/h*2*Math.PI+m*6,[G,K,j]=a((O*Math.cos(z)+A*Math.sin(z))*b,(L*Math.cos(z)+R*Math.sin(z))*b,(P*Math.cos(z)+E*Math.sin(z))*b),U=(j/b+1)/2;l.push({x:G,y:K,z:j,r:((i.partR??1.2)+(i.partRDepth??1.6)*U)*s,white:.3-.22*U})}}return Te(l,[],i.rMin)},qi=(t,e,i)=>{let n=t/2,r=t/2,o=t/2*.78,a=i.spin??1,s=.3,l=Ae(e*.1*a,s,n,r,1),d=Pe(t,i.rsPow??.6),p=[],h=i.ghostN??150;for(let E=0;E<h;E++){let H=ti(E,h),[F,z,G]=l(H[0]*o,H[1]*o,H[2]*o),K=(G/o+1)/2;p.push({x:F,y:z,z:G,r:.8*d,white:.78,a:.1+.22*K})}let g=e*.24*a,f=i.faceOn?-s:.55+.3*Math.sin(e*.18)*a,m=Math.cos(g),v=0,b=Math.sin(g),C=-b*Math.sin(f),x=Math.cos(f),w=m*Math.sin(f),y=v*w-b*x,_=b*C-m*w,O=m*x-v*C,L=.23*(i.wobMul??1),P=i.faceOn?o/(1+.85*L):o,S=i.lanes??5,A=i.segs??88,R=Math.max(1,Math.round(S*(i.bandMul??1)));for(let E=0;E<R;E++){let H=(E-(R-1)/2)*.075,F=Math.abs(E-(R-1)/2)/Math.max(1,(R-1)/2);for(let z=0;z<A;z++){let G=z/A*2*Math.PI,K=(.16*Math.sin(G*3-e*1.7+E*.22)+.07*Math.sin(G*5+e*1.1))*(i.wobMul??1),j=i.faceOn?1+K:1,U=i.faceOn?H:H+K,D=m*Math.cos(G)+C*Math.sin(G)+y*U,ee=v*Math.cos(G)+x*Math.sin(G)+_*U,N=b*Math.cos(G)+w*Math.sin(G)+O*U,V=Math.sqrt(D*D+ee*ee+N*N),Y=P*j,[X,re,oe]=l(D/V*Y,ee/V*Y,N/V*Y),ne=(oe/o+1)/2;p.push({x:X,y:re,z:oe,r:((i.rBase??1.1)+(i.rDepth??1.7)*ne)*(1-.25*F)*d,white:.52-.44*ne+.18*F,a:.4+.6*ne})}}return Te(p,[],i.rMin)},go=(t,e,i)=>{let n=t/2,r=t/2,o=t/2*.8*(i.spread??1),a=Ae(e*.12,.32,n,r,o),s=Pe(t,i.rsPow??.6),l=i.nodeN??30,d=i.thr??.72,p=i.nodeR??1.4,h=i.nodeRDepth??1.8,g=[];for(let b=0;b<l;b++){let C=ti(b,l),x=C[0]+.3*(Zt(b*.31+9,e*.24)-.5)*2,w=C[1]+.3*(Zt(b*.53+27,e*.21)-.5)*2,y=C[2]+.3*(Zt(b*.77+55,e*.27)-.5)*2,_=Math.sqrt(x*x+w*w+y*y);g.push([x/_,w/_,y/_])}let f=[],m=[];for(let b=0;b<l;b++)for(let C=b+1;C<l;C++){let x=g[b][0]-g[C][0],w=g[b][1]-g[C][1],y=g[b][2]-g[C][2],_=Math.sqrt(x*x+w*w+y*y);if(_>=d)continue;let[O,L,P]=a(g[b][0],g[b][1],g[b][2]),[S,A,R]=a(g[C][0],g[C][1],g[C][2]),E=((P+R)/2+1)/2;f.push({x1:O,y1:L,x2:S,y2:A,white:.42,a:(1-_/d)*(.3+.55*E),w:Math.max(.6,(i.lineW??.8)*s)})}for(let b=0;b<l;b++){let[C,x,w]=a(g[b][0],g[b][1],g[b][2]),y=(w+1)/2,_=1+.25*Math.sin(e*1.4+b*2.7);m.push({x:C,y:x,z:w,r:(p+h*y)*_*s,white:.55-.45*y})}let v=i.signals??5;for(let b=0;b<v;b++){let C=Math.floor(e*.55+b*7.31),x=Math.floor(ge(C,b*3.1+1.7)*l),w=Math.floor(ge(C,b*5.7+4.2)*l);if(x===w)continue;let y=Vi(e*.55+b*7.31),_=Xt(g[x][0],g[w][0],y),O=Xt(g[x][1],g[w][1],y),L=Xt(g[x][2],g[w][2],y),P=Math.max(1e-6,Math.sqrt(_*_+O*O+L*L)),[S,A,R]=a(_/P,O/P,L/P),E=(R+1)/2;m.push({x:S,y:A,z:R,r:(p*1.5+h*E)*s,white:.05,a:.5+.5*E})}return Te(m,f,i.rMin)},ot={orbits:po,globe:to,rubik:io,wave:no,web:go,braid:Xr,ribbon:qi,ring:qi,morph:co},uo=Object.fromEntries(Object.entries(ot).map(([t,e])=>[t,(i,n,r,o,a)=>rt(i,e(n,r,a),o)])),Qi={working:"orbits",searching:"globe",solving:"rubik",listening:"wave",connecting:"web",weaving:"braid",composing:"ribbon",breathing:"ring",shaping:"morph"},ho={orbits:{64:{speed:1.885,count:1,size:1},32:{speed:2.9072,count:.4251,size:1.6849},20:{speed:3.9,count:.238,size:2.4}},globe:{64:{speed:2.015,count:.42,size:1.15,extra:{scanMul:4.08,dimBase:.45}},32:{speed:2.3803,count:.1839,size:1.4769,extra:{scanMul:4.2301,dimBase:.45}},20:{speed:2.665,count:.105,size:1.75,extra:{scanMul:4.335,dimBase:.45}}},rubik:{64:{speed:1.82,count:.35,size:1.05},32:{speed:1.8964,count:.1537,size:1.4951},20:{speed:1.95,count:.088,size:1.9}},wave:{64:{speed:4.388,count:.341,size:1},32:{speed:4.1512,count:.169,size:1.3232},20:{speed:3.998,count:.105,size:1.6}},web:{64:{speed:3.315,count:1.35,size:.95},32:{speed:5.0104,count:.4942,size:1.2571},20:{speed:6.63,count:.25,size:1.52}},braid:{64:{speed:1.625,count:.5,size:1},32:{speed:2.2234,count:.2056,size:1.2011},20:{speed:2.75,count:.1125,size:1.36}},ribbon:{64:{speed:2.34,count:.25,size:.85,extra:{spin:0,bandMul:3.9,wobMul:1}},32:{speed:2.7776,count:.0969,size:.9766,extra:{spin:0,bandMul:4.49,wobMul:1}},20:{speed:3.12,count:.051,size:1.073,extra:{spin:0,bandMul:4.94,wobMul:1}}},ring:{64:{speed:3.24,count:.25,size:.956,extra:{spin:0,bandMul:3.627,wobMul:.368}},32:{speed:3.5517,count:.0678,size:1.31,extra:{spin:0,bandMul:3.8265,wobMul:.4751}},20:{speed:3.78,count:.028,size:1.622,extra:{spin:0,bandMul:3.968,wobMul:.565}}},morph:{64:{speed:2.405,count:.702,size:.395,extra:{spread:1.45}},32:{speed:2.2057,count:.5937,size:.6916,extra:{spread:1.45}},20:{speed:2.08,count:.53,size:1.011,extra:{spread:1.45}}}},Wi=new Map;function yt(t,e){let i=`${t}-${e}`,n=Wi.get(i);if(n)return n;let r=Qi[t],o=ho[r][e],a={...Yr[r]};o.count!==1&&(a=Jr(a,o.count)),o.size!==1&&(a=Kr(a,o.size)),o.extra&&(a={...a,...o.extra});let s={mode:r,speed:o.speed,opts:a};return Wi.set(i,s),s}var mo={idle:{state:"idle",hue:"#9fb0c4",accent:"#e4edf7",glow:"rgba(174, 192, 212, 0.34)",arc:"#9aafc5"},working:{state:"working",hue:"#5b5cf0",accent:"#a78bfa",glow:"rgba(99, 102, 241, 0.54)",arc:"#818cf8"},warning:{state:"warning",hue:"#d97706",accent:"#fbbf24",glow:"rgba(245, 158, 11, 0.48)",arc:"#f59e0b"},error:{state:"error",hue:"#dc2626",accent:"#fb7185",glow:"rgba(225, 29, 72, 0.5)",arc:"#f43f5e"}};function lt(t){let e=typeof t=="string"?t.trim().toLowerCase():"";return e==="working"||e==="warning"||e==="error"?e:"idle"}function St(t){return mo[lt(t)]}var fo={dsh:{hue:Q.dsh.hue,accent:Q.dsh.accent},claude:{hue:Q.claude.hue,accent:Q.claude.accent},codex:{hue:Q.codex.hue,accent:Q.codex.accent},agy:{hue:Q.agy.hue,accent:Q.agy.accent}},ln={anthropic:{hue:Q.claude.hue,accent:Q.claude.accent,short:"C"},openai:{hue:Q.codex.hue,accent:Q.codex.accent,short:"O"},google:{hue:Q.agy.hue,accent:Q.agy.accent,short:"G"},deepseek:{hue:Q.dsh.hue,accent:Q.dsh.accent,short:"D"}},cn={slow:"#FFB020",stalled:"#9C936B",failed:"#FF453A"},bo={queued:{dim:.5,core:.58},thinking:{dim:.88,core:.82},executing:{dim:1,core:1},verifying:{dim:.94,core:.9},completed:{dim:.82,core:.92}},dn={normal:{mix:0,dim:1,core:1},slow:{mix:.9,dim:.92,core:.9},stalled:{mix:.95,dim:.62,core:.5},failed:{mix:1,dim:.85,core:.45}},vo={queued:{lifecycle:"queued",health:"normal"},thinking:{lifecycle:"thinking",health:"normal"},executing:{lifecycle:"executing",health:"normal"},verifying:{lifecycle:"verifying",health:"normal"},slow_warn:{lifecycle:"thinking",health:"slow"},stalled:{lifecycle:"thinking",health:"stalled"},failed:{lifecycle:"executing",health:"failed"},completed:{lifecycle:"completed",health:"normal"}},xo={queued:"weaving",thinking:"composing",executing:"solving",verifying:"searching"},Me=Math.PI*2,en=6.2,wt=.84,ko=.29,yo={anthropic:.62,openai:.56,google:.55,deepseek:.58},ue=(t,e,i)=>Math.max(e,Math.min(i,t)),pn=t=>{let e=ue(t,0,1);return e*e*(3-2*e)},tn=(t,e,i)=>pn((i-t)/(e-t)),ve=t=>{let e=Math.sin(t*127.1+311.7)*43758.5453;return e-Math.floor(e)},gn=[[8.5,.783,.07],[47.5,.812,.122],[80.3,.787,.076],[116.8,.9,.104],[146.3,.846,.087],[180.2,.827,.047],[213.8,.781,.076],[238,.814,.058],[266.2,.801,.058],[300,.783,.081],[318.5,.802,.058],[347.2,.795,.064]];function xe(t){let e=Number.parseInt(t.slice(1),16);return[e>>16&255,e>>8&255,e&255]}function Je(t,e,i){return[t[0]+(e[0]-t[0])*i,t[1]+(e[1]-t[1])*i,t[2]+(e[2]-t[2])*i]}function J(t,e,i){let n=r=>Math.round(r*(1-e)+255*e);return`rgba(${n(t[0])},${n(t[1])},${n(t[2])},${i})`}function wo(t,e=0){let i=fo[t];return Je(xe(i.hue),xe(i.accent),ue((e+1)/2,0,1))}function un(t,e=0){let i=ln[t];return Je(xe(i.hue),xe(i.accent),ue((e+1)/2,0,1))}function hn(t,e){return e==="normal"?t:Je(t,xe(cn[e]),dn[e].mix)}function ai(t,e,i=0){return hn(wo(t,i),e)}function So(t,e,i=0){return e==="normal"?un(t,i):xe(cn[e])}function nn(t,e,i=0){return hn(un(t,i),e)}function Co(t){return t*.18}function si(t){return .92+.06*Math.sin(t*11.7)+.03*Math.sin(t*7.3+1.4)}function mn(t,e){let i=bo[t],n=dn[e];return{clock:e==="stalled"?()=>2.8:e==="slow"?Co:o=>o,dim:i.dim*n.dim,core:i.core*n.core,failed:e==="failed",stalled:e==="stalled"}}function To(t){return Ce(t)}function Mo(t,e){let i=t.trim().toLowerCase();return/deepseek/.test(i)?"deepseek":/google|gemini|gemma/.test(i)?"google":/openai|gpt|^o\d/.test(i)?"openai":/anthropic|claude/.test(i)||e==="claude"?"anthropic":e==="agy"?"google":e==="dsh"?"deepseek":"openai"}function fn(t,e,i=""){let n=t.trim().toLowerCase().replace(/[\s-]+/g,"_"),r=To(e),o=vo[n]??{lifecycle:"queued",health:"normal"};return{harness:r,model:Mo(i,r),lifecycle:o.lifecycle,health:o.health}}function ri(t,e,i,n,r){let o=Math.cos(n),a=Math.sin(n),s=t*o+i*a,l=-t*a+i*o,d=Math.cos(r),p=Math.sin(r);return{x:s,y:e*d-l*p,z:e*p+l*d}}var rn=t=>en/(en-t);function li(t,e,i,n,r,o,a,s,l,d){let p=Math.hypot(n,r,o)||1;return{x:t,y:e,z:i,tx:n/p,ty:r/p,tz:o/p,flow:a,arm:s,seed:l,spine:d}}function oi(t,{count:e=3e3,scale:i=.96,seedBase:n=1,edge:r=!1,edgeGain:o=1,fillRule:a="nonzero"}={}){if(typeof document>"u")return[];let s=192,l=document.createElement("canvas");l.width=l.height=s;let d=l.getContext("2d");if(!d)return[];d.translate(s/2,s/2),d.scale(s/24*i,s/24*i),d.translate(-12,-12),d.fillStyle="#fff",d.fill(new Path2D(t),a);let p=d.getImageData(0,0,s,s).data,h=[];for(let v=0;v<s;v++)for(let b=0;b<s;b++){let C=(y,_)=>p[(_*s+y)*4+3]??0;if(C(b,v)<=110||r&&!(C(b-1,v)<=110||C(b+1,v)<=110||C(b,v-1)<=110||C(b,v+1)<=110))continue;let x=(b+.5-s/2)/(s/2),w=-(v+.5-s/2)/(s/2);x*x+w*w>.94*.94||h.push([x,w])}if(!h.length)return[];let g=[],f=Math.min(e,h.length),m=7919;for(let v=0;v<f;v++){let[b,C]=h[v*m%h.length],x=Math.hypot(b,C)||1e-6,w=Math.sqrt(Math.max(0,1-x*x)),y=ve(n*131.7+v*7.13),_=ue(x/.96,0,1),O=li(b,C,w,b/x,C/x,w/x,_,v%12,y,x>.7||v%37===0);r&&(O.edgeGain=o),g.push(O)}return g}function _o(){let t=[];return gn.forEach(([e,i,n],r)=>{let o=e*Math.PI/180,a=Math.cos(o),s=Math.sin(o),l=.2*i,d=430;for(let p=0;p<d;p++){let h=(p+ve(r*13.7+p*.61))/d,g=Math.sqrt((l*l+h*(i*i-l*l))/(i*i)),f=(.62+.38*tn(.22,.34,g))*(1-.2*tn(.8,1,g)),m=ve(r*31.7+p*7.3)*2-1,v=(ve(r*53.1+p*11.9)-.5)*.004,b=n*f*m+v,C=g*i,x=a*C-s*b,w=s*C+a*b,y=Math.sqrt(Math.max(0,1-x*x-w*w));t.push(li(x,w,y,-s,a,0,g,r,ve(r*71.3+p*17.1),Math.abs(m)>.88||g>.94))}}),t}var st={anthropic:"m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z",openai:"M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z",google:"M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81",deepseek:"M23.748 4.651c-.254-.124-.364.113-.512.233-.051.04-.094.09-.137.137-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.155-.708-.311-.955-.65-.172-.24-.219-.509-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.094.172.187.129.323-.082.28-.18.553-.266.833-.055.179-.137.218-.328.14a5.5 5.5 0 0 1-1.737-1.179c-.857-.828-1.631-1.743-2.597-2.46a12 12 0 0 0-.689-.47c-.985-.957.13-1.743.387-1.836.27-.098.094-.433-.778-.428-.872.003-1.67.295-2.687.685a3 3 0 0 1-.465.136 9.6 9.6 0 0 0-2.883-.101c-1.885.21-3.39 1.1-4.497 2.622C.082 8.776-.231 10.854.152 13.02c.403 2.284 1.568 4.175 3.36 5.653 1.857 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.132-.284 4.994-1.86.47.234.962.328 1.78.398.629.058 1.235-.031 1.705-.129.735-.155.684-.836.418-.961-2.155-1.004-1.682-.595-2.112-.926 1.095-1.295 2.768-3.598 3.284-6.733.05-.346.115-.834.108-1.114-.004-.171.035-.238.23-.257a4.2 4.2 0 0 0 1.545-.475c1.397-.763 1.96-2.016 2.093-3.517.02-.23-.004-.467-.247-.588M11.58 18.168c-2.088-1.642-3.101-2.183-3.52-2.16-.39.024-.32.472-.234.763.09.288.207.487.371.74.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.168-1.361-.801-2.5-1.86-3.301-3.306-.775-1.393-1.225-2.888-1.299-4.482-.02-.385.094-.522.477-.592a4.7 4.7 0 0 1 1.53-.038c2.131.311 3.946 1.264 5.467 2.774.868.86 1.525 1.887 2.202 2.89.72 1.066 1.494 2.082 2.48 2.915.348.291.626.513.892.677-.802.09-2.14.109-3.055-.615zm1.001-6.44a.306.306 0 0 1 .415-.287.3.3 0 0 1 .113.074.3.3 0 0 1 .086.214c0 .17-.136.307-.308.307a.303.303 0 0 1-.306-.307m3.11 1.596c-.2.081-.4.151-.591.16a1.25 1.25 0 0 1-.798-.254c-.274-.23-.47-.358-.551-.758a1.7 1.7 0 0 1 .015-.588c.07-.327-.007-.537-.238-.727-.188-.156-.426-.199-.689-.199a.6.6 0 0 1-.254-.078.253.253 0 0 1-.114-.358 1 1 0 0 1 .192-.21c.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.392.451.462.576.685.915.176.264.336.536.446.848.066.194-.02.353-.25.45"},Oe={scale:.93,edgeCount:1500,bodyCount:2200,edgeGain:1.4,bodyGain:.55,underlayAlpha:.27,underlayRadius:.8};function bn(t){return`<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${st[t]}" fill="currentColor" fill-rule="evenodd"/></svg>`}function $e(t){return{anthropic:"Claude",openai:"OpenAI",google:"Gemini",deepseek:"DeepSeek"}[t]}function Ro(){return oi(st.openai,{count:3200,scale:.97,seedBase:7,edge:!0,edgeGain:1.55})}function Eo(){let t=oi(st.deepseek,{count:Oe.edgeCount,scale:Oe.scale,seedBase:11,edge:!0,fillRule:"evenodd"}),e=oi(st.deepseek,{count:Oe.bodyCount,scale:Oe.scale,seedBase:29,edge:!1,fillRule:"evenodd"});for(let i of t)i.edgeGain=Oe.edgeGain;for(let i of e)i.edgeGain=Oe.bodyGain;return[...t,...e]}function Lo(t,e,i,n,r,o,a){let s=ci("deepseek");if(!s)return;let d=n*Oe.underlayRadius*2/24,p=ue(Oe.underlayAlpha*o*a,0,1);if(p<=.005)return;t.save(),t.translate(e,i),t.scale(d,d),t.translate(-12,-12),t.globalAlpha=p;let h=t.createLinearGradient(3.5,2.5,20.5,22);h.addColorStop(0,J(r,.22,1)),h.addColorStop(.62,J(r,.12,1)),h.addColorStop(1,J(r,.06,1)),t.fillStyle=h,t.fill(s,"evenodd"),t.globalAlpha=p,t.strokeStyle=J(r,.34,1),t.lineWidth=.65,t.stroke(s),t.restore()}function ii(t,e,i){let n=(t*2-1)*.87,r=1.14*Math.exp(-Math.pow((t*2-1)/.56,2))-.56,o=.16*Math.sin(t*Math.PI*2+.6);return ri(n,r,o,e,i)}function Ao(){let t=[];for(let i=0;i<1600;i++){let n=(i+.5)/1600,r=ii(n,0,0),o=n<.998?ii(n+.002,0,0):ii(n-.002,0,0),a=ve(i*97.1),s=.014+.034*ve(i*7.3);t.push(li(r.x+(ve(i*23.1)*2-1)*s,r.y+(ve(i*41.9)*2-1)*s,r.z+(ve(i*61.7)*2-1)*s,o.x-r.x,o.y-r.y,o.z-r.z,n,i<1600/2?0:1,a,i%17===0))}return t}var on=new Map;function Po(t){let e=on.get(t);return e||(e=t==="claude"?_o():t==="codex"?Ro():t==="dsh"?Eo():Ao(),on.set(t,e)),e}var at;function Oo(){if(at!==void 0)return at;if(typeof document>"u")return at=null,null;let t=document.createElement("canvas");t.width=t.height=32;let e=t.getContext("2d");if(!e)return at=null,null;let i=e.createRadialGradient(16,16,0,16,16,16);return i.addColorStop(0,"rgba(255,255,255,1)"),i.addColorStop(.18,"rgba(255,255,255,.92)"),i.addColorStop(.42,"rgba(255,255,255,.46)"),i.addColorStop(.72,"rgba(255,255,255,.12)"),i.addColorStop(1,"rgba(255,255,255,0)"),e.fillStyle=i,e.fillRect(0,0,32,32),at=t,t}function $o(t,e,i,n,r){let o=e/2,a=e*.47,s=r??ai(i,n),l=o-a*.18,d=o-a*.2,p=t.createRadialGradient(l,d,0,l,d,a*1.26);p.addColorStop(0,J(s,0,.03)),p.addColorStop(.46,J(s,0,.013)),p.addColorStop(.78,J(s,0,.004)),p.addColorStop(1,J(s,0,0)),t.globalCompositeOperation="source-over",t.fillStyle=p,t.beginPath(),t.arc(l,d,a*1.26,0,Me),t.fill();let h=o+a*.24,g=o+a*.28,f=t.createRadialGradient(h,g,0,h,g,a*1.1);f.addColorStop(0,J(s,.1,.014)),f.addColorStop(.64,J(s,.1,.005)),f.addColorStop(1,J(s,.1,0)),t.fillStyle=f,t.beginPath(),t.arc(h,g,a*1.1,0,Me),t.fill()}function Io(t,e){let i={...t},n=new Set,r=Math.sqrt(e),o=[["latRings","lonDensity"],["rings","lonDensity"],["lanes","segs"]];for(let[a,s]of o){let l=i[a],d=i[s];l!=null&&d!=null&&!n.has(a)&&!n.has(s)&&(i[a]=Math.max(2,Math.round(l*r)),i[s]=Math.max(2,Math.round(d*r)),n.add(a),n.add(s))}for(let a of["orbitN","ghostN","nodeN","strandN","signals"]){let s=i[a];s!=null&&s!==0&&!n.has(a)&&(i[a]=Math.max(1,Math.round(s*e)))}for(let a of["iconD"]){let s=i[a];s!=null&&(i[a]=Math.max(.02,s*e))}return i}function Ho(t,e){let i={...t};for(let n of["rBase","rDepth","rActive","rDot","ghostR","partR","partRDepth","nodeR","nodeRDepth"]){let r=i[n];r!=null&&(i[n]=r*e)}return i.rSizeMul=(i.rSizeMul??1)*e,i}function vn(t,e){return t<=96?e:Ho(Io(e,Math.pow(t/96,.78)),.62)}function No(t,e,i,n,r,o){if(r==="completed")return;let a=e>=96?64:e>=40?32:20,s=yt(xo[r],a),l=vn(e,s.opts),d=n.failed?.35:o*s.speed,p=ot[s.mode](e,d,l),h=p;if(n.failed){let m=pn(ue(o/1.4,0,1)),v=1-.035*m,b=p.dots.map(C=>{let x=C.x-e/2,w=C.y-e/2;return{...C,x:e/2+x*v,y:e/2+w*v,a:(C.a??1)*(.52+.48*m)}});h={...p,dots:b}}let g={r:Math.round(i[0]),g:Math.round(i[1]),b:Math.round(i[2])};t.save();let f=n.failed?si(o):1;t.globalAlpha=ue(n.dim*(n.failed?.72*f:1),0,1),rt(t,h,!0,g),t.restore()}function jo(t,e,i,n){let r=e>=96?64:e>=40?32:20,o=yt("searching",r),a=vn(e,{...o.opts,dimBase:1,scanMul:0,rBoost:0}),s=ot.globe(e,.35,a);t.save(),t.globalAlpha=ue(.62*n,0,1),rt(t,s,!0,{r:Math.round(i[0]),g:Math.round(i[1]),b:Math.round(i[2])}),t.restore()}function xn(t,e,i,n,r,o=1,a){let s=e/2,l=e/2,d=e*(i==="codex"&&e<80?.362:.342),p=a??ai(i,n);i==="dsh"&&Lo(t,s,l,d,p,r,o);let h=Po(i);if(!h.length)return;let g=e>=300?4:e>=150?5:e>=80?6:e>=44?9:15,m=Math.max(1,Math.round(g*(i==="agy"?.35:i==="codex"?.6:i==="dsh"?.78:1))),v=n==="normal";if(i==="codex"&&e<80){let x=ci("openai");if(x){let w=d*wt;t.save(),t.translate(s,l);let y=w*2/24;t.scale(y,y),t.translate(-12,-12),t.fillStyle=J(p,.24,.38*r*o),t.fill(x),t.fillStyle=J(p,.48,.16*r*o),t.fill(x),t.lineWidth=.7,t.strokeStyle=J(p,.42,.34*r*o),t.stroke(x),t.restore()}}if(i==="claude")for(let[x,w,y]of gn){let _=x*Math.PI/180,O=[];for(let A of[.2,.52,.84,1]){let R=A*w,E=Math.cos(_)*R,H=Math.sin(_)*R,F=Math.sqrt(Math.max(0,1-R*R)),z=ri(E*.93,H*.93,F*.93,.035,.025),G=rn(z.z);O.push({x:s+z.x*d*G,y:l-z.y*d*G})}let L=Math.max(.55,y*d*.12),P=O[0],S=O[3];!P||!S||(t.save(),t.lineCap="round",t.globalCompositeOperation="source-over",t.strokeStyle=J(p,.42,.3*r*o),t.lineWidth=L,t.beginPath(),t.moveTo(P.x,P.y),t.lineTo(S.x,S.y),t.stroke(),t.restore())}let b=[];for(let x=0;x<h.length;x+=m){let w=h[x];if(!w)continue;let y=ri(w.x*wt,w.y*wt,w.z*wt,.035,.025),_=ue((y.z+1)/2,0,1),O=rn(y.z);b.push({x:s+y.x*d*O,y:l-y.y*d*O,z:y.z,r:Math.max(.42,e*(.0014+.0016*_)*(i==="agy"?1.28:i==="codex"?e<80?1.5:1.16:i==="dsh"?e<80?1.4:1.12:1)),a:(.12+.29*_)*r*(v?1:.96)*(w.edgeGain??1)*o,w:v?.24+.3*_:.1})}b.sort((x,w)=>x.z-w.z);let C=e>=120?Oo():null;for(let x of b)if(!(x.a<=.008)&&(t.fillStyle=J(p,x.w,ue(x.a,0,1)),t.beginPath(),t.arc(x.x,x.y,x.r,0,Me),t.fill(),C&&x.z>.55&&x.a>.17)){let w=x.r*3;t.globalAlpha=ue(x.a*.24,0,.12),t.drawImage(C,x.x-w,x.y-w,w*2,w*2),t.globalAlpha=1}}var Be=new Map,an=32*1024*1024,ni=0;function zo(t,e,i,n,r,o,a){if(typeof document>"u")return null;let s=ue(o,1,3),l=Math.max(1,Math.round(r)),d=Math.max(1,Math.round(l*s)),p=`${t}|${e}|${i}|${d}|${a?.join(",")??""}`,h=Be.get(p);if(h)return Be.delete(p),Be.set(p,h),h;let g=document.createElement("canvas");g.width=d,g.height=d;let f=g.getContext("2d");if(!f)return null;f.setTransform(s,0,0,s,0,0),xn(f,r,t,i,n,1,a);let m={canvas:g,bytes:d*d*4};if(m.bytes>an)return m;for(;ni+m.bytes>an;){let v=Be.keys().next().value;if(typeof v!="string")break;let b=Be.get(v);Be.delete(v),b&&(ni-=b.bytes)}return Be.set(p,m),ni+=m.bytes,m}function Fo(t,e,i,n,r,o,a,s,l){let d=zo(i,n,r,o,e,s,l),p=r==="failed"?si(a):1;if(!d){xn(t,e,i,r,o,p,l);return}t.save(),p!==1&&(t.globalAlpha=p),t.drawImage(d.canvas,0,0,e,e),t.restore()}var sn=new Map;function ci(t){let e=sn.get(t);return e===void 0&&(e=typeof document>"u"?null:new Path2D(st[t]),sn.set(t,e)),e}function Do(t,e,i,n,r,o,a,s){if(r<=2.4||o<=.02)return;let l=ci(e),d=s??nn(e,a,0),p=s?Je(s,[255,255,255],.24):nn(e,a,1);if(t.save(),t.translate(i,n),l){let h=r*2/24;t.scale(h,h),t.translate(-12,-12);let g=t.createLinearGradient(3,2,21,22);g.addColorStop(0,J(d,.3,o)),g.addColorStop(.58,J(p,.14,o*.92)),g.addColorStop(1,J(d,.2,o*.78)),t.fillStyle=g,t.fill(l)}else{let h=ln[e].short;t.fillStyle=J(d,.36,o),t.font=`650 ${Math.max(7,Math.round(r*1.35))}px ui-monospace, Menlo, monospace`,t.textAlign="center",t.textBaseline="middle",t.fillText(h,0,r*.04)}t.restore()}function Bo(t,e,i,n,r,o,a){if(e<22)return;let s=e/2,l=e/2,d=mn(n,r),p=d,h=d.clock(o),g=r==="failed"?.82:.9+.1*Math.sin(h*(n==="executing"?2.6:1.25)),f=a??So(i,r),m=e*.47*ko,v=r==="failed"?si(h):1;t.save(),t.globalCompositeOperation="source-over";let b=t.createRadialGradient(s-m*.1,l-m*.12,0,s,l,m);b.addColorStop(0,"rgba(8,10,14,.72)"),b.addColorStop(.52,"rgba(5,7,11,.58)"),b.addColorStop(.86,"rgba(4,5,9,.34)"),b.addColorStop(1,"rgba(6,7,11,0)"),t.fillStyle=b,t.beginPath(),t.arc(s,l,m,0,Me),t.fill(),t.globalCompositeOperation="lighter";let C=t.createRadialGradient(s,l,0,s,l,m*1.42);C.addColorStop(0,J(f,.04,.034*p.core*g*v)),C.addColorStop(.32,J(f,.04,.019*p.core*g*v)),C.addColorStop(.7,J(f,.04,.008*p.core*v)),C.addColorStop(1,J(f,.04,0)),t.fillStyle=C,t.beginPath(),t.arc(s,l,m*1.42,0,Me),t.fill();let x=t.createRadialGradient(s-m*.18,l-m*.2,0,s,l,m);x.addColorStop(0,"rgba(185,205,225,.11)"),x.addColorStop(.44,"rgba(70,80,100,.055)"),x.addColorStop(.82,"rgba(20,24,34,.02)"),x.addColorStop(1,"rgba(255,255,255,0)"),t.fillStyle=x,t.beginPath(),t.arc(s,l,m,0,Me),t.fill();let w=t.createRadialGradient(s,l,m*.76,s,l,m*1.06);w.addColorStop(0,J(f,.18,0)),w.addColorStop(.68,J(f,.18,.005*p.core*v)),w.addColorStop(.9,J(f,.34,.03*p.core*g*v)),w.addColorStop(1,J(f,.34,0)),t.fillStyle=w,t.beginPath(),t.arc(s,l,m*1.06,0,Me),t.fill(),t.strokeStyle=J(f,.58,.13*p.core*v),t.lineWidth=Math.max(.8,e*.0018),t.beginPath(),t.arc(s,l,m*1.005,0,Me),t.stroke(),t.globalCompositeOperation="source-over";let y=m*yo[i]*(e>=120?1:.94);if(e>=36?Do(t,i,s,l,y,.6*p.core*g*v,r,a):(t.fillStyle=J(f,.38,.78*p.core),t.beginPath(),t.arc(s,l,Math.max(1.2,m*.22),0,Me),t.fill()),e>=72){t.globalCompositeOperation="lighter";let _=t.createLinearGradient(s-m*.72,l-m*.78,s+m*.24,l+m*.34);_.addColorStop(0,"rgba(255,255,255,0)"),_.addColorStop(.55,"rgba(255,255,255,.055)"),_.addColorStop(1,"rgba(255,255,255,0)"),t.strokeStyle=_,t.lineWidth=Math.max(.8,e*.0022),t.beginPath(),t.arc(s,l,m*.91,Math.PI*1.02,Math.PI*1.48),t.stroke()}t.globalCompositeOperation="source-over",t.restore()}function kn(t,e,i,n,r=1){if(e<=0)return;let o=mn(i.lifecycle,i.health),a=o.clock(n),s=i.palette?Je(xe(i.palette.hue),xe(i.palette.accent),.42):ai(i.harness,i.health);t.clearRect(0,0,e,e);let l=i.palette?Je(xe(i.palette.hue),xe(i.palette.accent),.42):void 0;$o(t,e,i.harness,i.health,l),i.lifecycle==="completed"&&jo(t,e,s,o.dim),Fo(t,e,i.harness,i.lifecycle,i.health,o.dim,a,r,l),No(t,e,s,o,i.lifecycle,a),Bo(t,e,i.model,i.lifecycle,i.health,n,l)}var Ul={agy:Q.agy.hue,dsh:Q.dsh.hue,claude:Q.claude.hue,codex:Q.codex.hue},Go=["queued","thinking","executing","verifying","slow_warn","stalled","failed","completed"];function Ye(t){let e=t.trim().toLowerCase().replace(/[\s-]+/g,"_");return Go.includes(e)?e:e==="running"||e==="working"||e==="active"||e==="edit"?"executing":e==="queued"||e==="pending"||e==="starting"||e==="idle"?"queued":e==="done"||e==="success"||e==="succeeded"||e==="complete"?"completed":e==="error"||e==="blocked"||e==="cancelled"||e==="canceled"?"failed":e==="timeout"||e==="timed_out"||e==="freeze"?"stalled":e==="warn"||e==="warning"||e==="slow"?"slow_warn":e==="verify"||e==="checking"?"verifying":e==="think"||e==="reasoning"?"thinking":null}function Ge(t){return Ce(t)}function Tt(t){let e=t.trim().toLowerCase();return e?/deepseek/.test(e)?"deepseek":/google|gemini|gemma/.test(e)?"google":/openai|gpt|^o\d/.test(e)?"openai":/anthropic|claude/.test(e)?"anthropic":"":""}function Uo(t){return t.replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;")}function pi(t){let e=t.size??38,i=t.provider?Tt(t.provider):"",n=t.key?` data-orb-key="${Uo(t.key)}"`:"",r=i?` data-orb-provider="${i}"`:"",o=t.brainState?` data-orb-brain-state="${t.brainState}"`:"";return`<span class="orb" style="--orb-size:${e}px" aria-hidden="true"><canvas class="orb-canvas" data-orb data-orb-state="${t.state}" data-orb-vendor="${t.vendor}"${r}${o}${n} data-orb-size="${e}"></canvas></span>`}function Mt(t,e){let i=!1;if(e.orbState&&t.dataset.orbState!==e.orbState&&(t.dataset.orbState=e.orbState,i=!0),e.vendor&&t.dataset.orbVendor!==e.vendor&&(t.dataset.orbVendor=e.vendor,i=!0),e.modelProvider!==void 0){let n=Tt(e.modelProvider);n&&t.dataset.orbProvider!==n?(t.dataset.orbProvider=n,i=!0):!n&&t.dataset.orbProvider&&(delete t.dataset.orbProvider,i=!0)}if(e.brainState){let n=lt(e.brainState);t.dataset.orbBrainState!==n&&(t.dataset.orbBrainState=n,i=!0)}if(i){for(let n of Xe)if(n.canvas===t){n.redraw();break}dt()}}var ct=new Map;function qo(t){return t?ct.get(t)??null:null}function yn(t,e){if(t&&(ct.set(t,e),ct.size>240)){let i=ct.keys().next().value;typeof i=="string"&&i!==t&&ct.delete(i)}}var di=class{canvas;ctx;key;state;vendor;provider="";brainState=null;size=38;dpr=0;time=0;constructor(e,i,n){this.canvas=e,this.ctx=i,this.key=e.dataset.orbKey??"",this.state=Ye(e.dataset.orbState??"")??"queued",this.vendor=Ge(e.dataset.orbVendor??"dsh"),this.provider=e.dataset.orbProvider??"",this.brainState=e.dataset.orbBrainState?lt(e.dataset.orbBrainState):null,this.time=qo(this.key)??(n?.6:0)}readState(){let e=Ye(this.canvas.dataset.orbState??""),i=Ge(this.canvas.dataset.orbVendor??this.vendor),n=this.canvas.dataset.orbProvider??"",r=this.canvas.dataset.orbBrainState?lt(this.canvas.dataset.orbBrainState):null;e===this.state&&i===this.vendor&&n===this.provider&&r===this.brainState||(this.state=e??this.state,this.vendor=i,this.provider=n,this.brainState=r)}measure(){let e=this.canvas.getBoundingClientRect(),i=Number(this.canvas.dataset.orbSize??38),n=Math.max(16,Math.min(512,Math.round(e.width||i))),r=Math.min(3,Math.max(1,window.devicePixelRatio||1));n===this.size&&r===this.dpr||(this.size=n,this.dpr=r,this.canvas.width=Math.round(n*r),this.canvas.height=Math.round(n*r))}draw(){let e=this.ctx;e.setTransform(this.dpr,0,0,this.dpr,0,0),e.clearRect(0,0,this.size,this.size);let i=this.brainState?St(this.brainState):null;kn(e,this.size,{...fn(this.state,this.vendor,this.provider),...i?{palette:{hue:i.hue,accent:i.accent}}:{}},this.time,this.dpr)}prime(){this.measure(),this.draw(),yn(this.key,this.time)}step(e){this.readState(),this.measure(),this.time+=e,this.draw(),yn(this.key,this.time)}redraw(){this.readState(),this.measure(),this.draw()}},Xe=new Set,wn=new WeakSet,_e=0,Ke=0,Sn=!1,Ct=typeof window<"u"&&typeof window.matchMedia=="function"?window.matchMedia("(prefers-reduced-motion: reduce)"):null;function dt(){_e!==0||document.hidden||Ct?.matches||(_e=window.requestAnimationFrame(Wo))}function Wo(t){_e=0;let e=Ke===0?1/60:Math.min(.05,(t-Ke)/1e3);Ke=t;let i=!1;for(let n of Xe){if(!n.canvas.isConnected){Xe.delete(n);continue}i=!0,n.step(e)}i&&dt()}function Vo(){Sn||typeof window>"u"||(Sn=!0,window.addEventListener("resize",()=>{for(let t of Xe)t.redraw()}),document.addEventListener("visibilitychange",()=>{document.hidden?(_e!==0&&window.cancelAnimationFrame(_e),_e=0,Ke=0):(Ke=0,dt())}),Ct?.addEventListener("change",()=>{if(Ct.matches){_e!==0&&window.cancelAnimationFrame(_e),_e=0;for(let t of Xe)t.redraw()}else Ke=0,dt()}))}function Ze(t){Vo();let e=t.querySelectorAll("canvas[data-orb]");for(let i of e){if(wn.has(i))continue;let n=i.getContext("2d");if(!n)continue;wn.add(i);let r=new di(i,n,Ct?.matches??!1);Xe.add(r),r.prime()}dt()}var Xl=u("cockpit.takeoverLabel"),Zl=u("cockpit.takeoverTitle");function $(t){return t!==null&&typeof t=="object"&&!Array.isArray(t)?t:{}}function ie(t){return Array.isArray(t)?t:[]}function c(t,...e){for(let i of e)if(t[i]!==void 0&&t[i]!==null)return t[i]}function q(t,e=""){return typeof t=="string"?t.trim():typeof t=="number"&&Number.isFinite(t)?String(t):e}function k(t){if(typeof t=="number"&&Number.isFinite(t))return t;if(typeof t=="string"&&t.trim()){let e=Number(t);return Number.isFinite(e)?e:null}return null}function ke(t){let e=k(t);if(e!==null)return e;if(typeof t=="string"&&t.trim()){let i=Date.parse(t);if(Number.isFinite(i))return i/1e3}return null}function B(t,e=!1){if(typeof t=="boolean")return t;if(typeof t=="string"){let i=t.trim();return i?/^(1|true|yes|on)$/i.test(i):e}return e}function se(t){let e=k(t);return e===null?null:e>0&&e<=1?e*100:e}function he(t,e,i){return Math.min(i,Math.max(e,t))}function Ie(t){let e=k(t);return e===null?null:he(e,0,100)}var Tn=30,Mn=90,Jo=40,gi=98,Ko=5;function At(t,e){let i=he(Math.trunc(Number.isFinite(t)?t:60),Tn,Mn),n=Math.min(gi,Math.max(Jo,i+Ko)),r=he(Math.trunc(Number.isFinite(e)?e:gi),n,gi);return{warn:i,critical:r}}function T(...t){for(let e of t){let i=q(e);if(i)return i}return""}function _n(t){let e=q(t).toLowerCase();return e==="coarse"||e==="\u7EC6"||e==="\u7C97"?e==="\u7EC6"?"fine":"coarse":e==="fine"?"fine":"balanced"}function Rn(t){let e=q(t).toLowerCase();return e==="timed_out"||e==="timeout"?"timed_out":e==="idle_timeout"||e==="idle"?"idle_timeout":e==="loop_guard"||e==="loop"||e==="tripped"?"loop_guard":e==="cancelled"||e==="canceled"||e==="cancel"?"cancelled":e==="failed"||e==="failure"||e==="error"?"failed":null}function ui(t){let e=q(t).toLowerCase();return e==="tripped"||e==="trip"||e==="fault"||e==="p0"?"tripped":e==="warn"||e==="warning"||e==="stalled"||e==="p1"?"warn":e==="running"||e==="busy"||e==="p2"?"running":e==="done"||e==="ready"||e==="complete"||e==="p3"?"done":e==="idle"||e==="quiet"||e==="p4"?"idle":null}function bi(t){let e=Math.max(0,Math.floor(t));return e>=3600?`${Math.floor(e/3600)}h${Math.floor(e%3600/60)}m`:e>=60?`${Math.floor(e/60)}m${String(e%60).padStart(2,"0")}s`:`${e}s`}var Yo=/running|active|executing|working|in_progress|in-progress|started|queued|pending|dispatching/;function Xo(t){return ie(t).map(e=>{let i=$(e),n=T(c(i,"label","title","name","key","id"));return n?{name:T(c(i,"name","key","id"),n),label:n,status:q(c(i,"status","state"),"unknown").toLowerCase(),detail:T(c(i,"detail","message","reason","note"))}:null}).filter(e=>e!==null)}var Zo=/^[\sMADRCU?!]{1,3}\s+/;function Qo(t){if(typeof t=="string"){let n=t.trim();if(!n)return null;n=n.replace(Zo,"").trim();let r=n.includes(" -> ")?n.split(" -> ").pop()??n:n;return n=Et(r.replace(/^"|"$/g,"").trim()),n?{path:n,additions:0,deletions:0,outside:!1}:null}let e=$(t),i=Et(T(c(e,"path","file","name")));return i?{path:i,additions:Math.max(0,k(c(e,"additions","added","add","insertions"))??0),deletions:Math.max(0,k(c(e,"deletions","deleted","del","removed"))??0),outside:B(c(e,"outside","outside_allowed_paths"))}:null}function Rt(t,e,i){return ie(t).map(n=>{let r=Qo(n);if(!r)return null;r.outside=r.outside||e.includes(r.path);let o=i?.get(r.path);return o&&r.additions===0&&r.deletions===0&&(r.additions=Math.max(0,o.additions),r.deletions=Math.max(0,o.deletions)),r}).filter(n=>n!==null)}function Et(t){let e=t.trim().replace(/^"|"$/g,"");return e.includes(" => ")&&(e=e.replace(/\{([^{}]*) => ([^{}]*)\}/g,"$2"),e.includes(" => ")&&(e=e.split(" => ").pop()??e)),e.trim()}function vi(t,e){let i=new Map,n=c(t,"changed_file_stats","changedFileStats","file_stats","fileStats");for(let r of ie(n)){let o=$(r),a=Et(T(c(o,"path","file","name")));a&&i.set(a,{additions:Math.max(0,k(c(o,"additions","added","add","insertions"))??0),deletions:Math.max(0,k(c(o,"deletions","deleted","del","removed"))??0)})}if(i.size===0&&e)for(let r of e.split(/\r?\n/)){let o=/^\s*(.+?)\s*\|\s*(\d+)\s*([+-]*)\s*$/.exec(r);if(!o)continue;let a=Et(o[1]);if(!a||/^\d+\s+files?\s+changed/.test(a))continue;let s=o[3]??"";i.set(a,{additions:(s.match(/\+/g)??[]).length,deletions:(s.match(/-/g)??[]).length})}return i}var ea=[/codex_core::tools::router:\s*error=unsupported call:?\s*update_plan/i,/codex_core::tools::router:\s*error=failed to parse function arguments/i,/\[claude-code:unrecognized_model\]/i];function ta(t,e){return e?t.filter(i=>!ea.some(n=>n.test(i))):[...t]}function Qe(t){if(Array.isArray(t))return t.map(i=>q(i)).filter(Boolean).slice(-40);let e=q(t);return e?e.split(/\r?\n/).filter(Boolean).slice(-40):[]}function ia(t){let e=$(t),i=T(c(e,"id","job_id","task_id","subtask_id"));if(!i)return null;let n=q(c(e,"status","state"),"unknown").toLowerCase(),r=$(c(e,"verification","verification_gate")),o=$(c(e,"telemetry","usage")),a=$(e.logs),s=$(c(r,"diff_scope","diffScope")),l=ie(c(s,"outside_allowed_paths","outsideAllowedPaths")).map(P=>q(P)).filter(Boolean),d=k(c(s,"files_changed","filesChanged")),p=d!==null?{filesChanged:d,insertions:k(c(s,"insertions","added"))??0,deletions:k(c(s,"deletions","deleted"))??0,outside:l}:null,h=$(c(r,"review")),g=q(c(h,"status"),"not_required").toLowerCase(),f=k(c(e,"idle_sec","idleSec"))??0,m=T(c(e,"activity_label","activityLabel","activity"),c(e,"status_text","statusText")),v=Object.keys(h).length>0?{status:g,crossReviewed:B(c(h,"cross_reviewed","crossReviewed")),reviewer:T(c(h,"reviewer_executor","reviewerExecutor")),summary:T(c(h,"summary"))}:null,b=Rt(c(e,"changed_files","changedFiles","files"),l),C=T(c(e,"diff_stat","diffStat")),x=vi(e,C),w=Rt(c(e,"changed_files","changedFiles","files"),l,x),y=[...w.length?w:b];for(let[P,S]of x){let A=y.find(R=>R.path===P);if(A){A.additions===0&&A.deletions===0&&(A.additions=S.additions,A.deletions=S.deletions);continue}y.push({path:P,additions:S.additions,deletions:S.deletions,outside:l.includes(P)})}let _=k(c(e,"exit_code","exitCode")),O=/(^|_)(done|completed|complete|success|succeeded)($|_)/.test(n)&&(_===null||_===0),L=[...Qe(c(e,"stdout_tail","stdoutTail")),...Qe(a.stdout),...Qe(c(e,"stderr_tail","stderrTail")),...Qe(a.stderr)].slice(-40);return{id:i,parentJobId:T(c(e,"parent_job_id","parentJobId","parent_id","parentId")),rootJobId:T(c(e,"root_job_id","rootJobId")),attemptCount:Math.max(1,k(c(e,"attempt_count","attemptCount"))??1),attemptIndex:k(c(e,"attempt_index","attemptIndex")),dependsOn:ie(c(e,"depends_on","dependsOn","dependencies")).map(P=>typeof P=="string"?P:T(c($(P),"job_id","jobId","id"))).filter(Boolean),title:T(c(e,"task_title","taskTitle","title"),u("cockpit.taskDefault")),batchId:T(c(e,"batch_id","batchId")),executor:(q(c(e,"executor","agent"))||"dsh").toLowerCase(),vendor:Ge(q(c(e,"vendor","executor","agent"))),modelProvider:T(c(e,"model_provider","modelProvider","provider","model_vendor")),model:T(c(e,"resolved_model","resolvedModel","model","model_name")),status:n,stage:q(c(e,"stage"),""),orbState:Ye(q(c(e,"orb_state","orbState"))),loopHealth:q(c(e,"loop_health","loopHealth"),"ok").toLowerCase(),idleSec:f,idleState:q(c(e,"idle_state","idleState"),"").toLowerCase(),summary:T(c(e,"summary","summary_preview","summaryPreview","last_message","lastMessage","message")),activity:m||(n==="unknown"?u("cockpit.waitingDispatch"):""),startedAt:ke(c(e,"started_at","startedAt","created_at","createdAt")),finishedAt:ke(c(e,"finished_at","finishedAt","ended_at","endedAt")),checks:Xo(r.checks),gateStatus:q(c(r,"gate_status","gateStatus")).toLowerCase(),diffStat:C,elapsedSec:Math.max(0,k(c(e,"elapsed_sec","elapsedSec"))??0),exitCode:_,diffScope:p,review:v,files:y,logTail:ta(L,O).slice(-40),tokens:k(c(o,"total_tokens","totalTokens"))??(k(c(o,"input_tokens","inputTokens"))??0)+(k(c(o,"output_tokens","outputTokens"))??0),netNewInput:Math.max(0,k(c(o,"net_new_input_tokens","netNewInputTokens"))??0),cachedTokens:Math.max(0,k(c(o,"cached_input_tokens","cachedInputTokens"))??0),inputTokens:Math.max(0,k(c(o,"input_tokens","inputTokens"))??0),toolCalls:Math.max(0,k(c(o,"tool_calls","toolCalls"))??0),turns:k(c(o,"turns"))??0,cost:k(c(o,"cost_usd","costUsd")),cacheHit:se(c(o,"cache_hit_rate","cacheHitRate")),effectiveCwd:T(c(e,"effective_cwd","effectiveCwd","cwd")),projectRoot:T(c(e,"project_root","projectRoot")),failureCode:Rn(c(e,"failure_code","failureCode")),failureDurationSec:k(c(e,"failure_duration_sec","failureDurationSec"))??k(c(e,"elapsed_sec","elapsedSec"))??null,failureTouchedFiles:c(e,"failure_touched_files","failureTouchedFiles")===void 0?y.length>0:B(c(e,"failure_touched_files","failureTouchedFiles")),failureDetail:T(c(e,"failure_detail","failureDetail","failure_reason","loop_warning_reason"))||null}}var En=[{key:"unit",name:"tests",labelKey:"cockpit.gate.unit",re:/unit|test|spec|vitest|jest|pytest|单测|测试/i},{key:"type",name:"typecheck",labelKey:"cockpit.gate.type",re:/type|tsc|类型/i},{key:"build",name:"build",labelKey:"cockpit.gate.build",re:/build|bundle|compile|构建/i},{key:"scope",name:"diff_scope",labelKey:"cockpit.gate.scope",re:/scope|path|diff|range|范围/i}];function ut(t){let e=t.toLowerCase();return e==="passed"||e==="pass"||e==="ok"||e==="success"?"pass":e==="failed"||e==="fail"||e==="error"?"fail":e==="warning"||e==="warn"?"warn":e==="pending"||e==="unknown"?"pending":"missing"}function et(t){let e=En.map(n=>{let r=t.checks.find(o=>n.re.test(o.name)||n.re.test(o.label));return{key:n.key,name:r?.name||n.name,label:u(n.labelKey),status:r?ut(r.status):"missing"}}),i=e.find(n=>n.key==="scope");return i&&i.status==="missing"&&t.diffScope&&(i.status=t.diffScope.outside.length?"warn":"pass"),e}function pt(t){if(!t.review)return null;let e=t.review.status,i=e==="approved"?"approved":e==="changes_requested"||e==="rejected"?"rejected":e==="pending"?"pending":"none";if(i==="none"&&!t.review?.crossReviewed&&!t.review?.reviewer)return null;let n=ye(t.vendor),r=t.review.reviewer?na(t.review.reviewer):u("cockpit.reviewer");return{status:i,summary:t.review.summary,implementer:n,reviewer:r,crossReviewed:t.review.crossReviewed===!0}}function na(t){let e=t.trim().toLowerCase();return e.includes("deepseek")||e==="dsh"?De("dsh"):e.includes("claude")||e.includes("anthropic")?De("claude"):e.includes("codex")||e.includes("openai")||e.includes("gpt")?De("codex"):e.includes("agy")||e.includes("gemini")||e.includes("google")?De("agy"):t}function ye(t){return De(t)}function ra(t){let e=t.map(n=>n.review?.reviewer).find(n=>!!n);if(e)return Ce(e);let i=new Set(t.map(n=>Ce(n.executor)));return i.has("dsh")?i.has("codex")?"claude":"codex":i.has("claude")?"codex":(i.has("codex"),"dsh")}function Re(t){return Yo.test(t.status)||t.orbState==="executing"||t.orbState==="thinking"||t.orbState==="verifying"}function je(t){return/(^|_)(done|completed|complete|success|succeeded|passed|finished)($|_)/.test(t.status)||t.orbState==="completed"}function we(t){return t.loopHealth==="tripped"||/fail|error|cancel|timeout|blocked|tripped/.test(t.status)||t.orbState==="failed"}function He(t){return!Re(t)||!(t.idleSec>0)?!1:t.idleState==="warn"||t.idleState==="stalled"||t.idleState==="slow"||t.orbState==="stalled"||t.orbState==="slow_warn"}function Ne(t){return t.loopHealth==="warning"}function Ln(t){return He(t)||Ne(t)}function Se(t){return t.gateStatus==="failed"||t.review?.status==="changes_requested"||t.review?.status==="rejected"?!0:et(t).some(e=>e.status==="fail")}function Ue(t){return t.gateStatus==="warning"?!0:et(t).some(e=>e.status==="warn")}function gt(t){let e=t.checks.find(n=>n.status==="warning")??t.checks.find(n=>n.status==="failed");if(!!(e&&(/scope|diff|range/i.test(e.name)||/scope|diff|range/i.test(e.label)))){let n=t.diffScope?.outside??[];return n.length?u("cockpit.scopeOutside",{paths:n.slice(0,3).join(", ")}):u("cockpit.scopeConfirm")}return e?.detail?e.detail:t.review?.status==="rejected"?u("cockpit.reviewRejected"):u("cockpit.gateConfirm")}function An(t){return It(t).chains.map(e=>e.latest)}function oa(t){let e=An(t);return e.some(i=>i.loopHealth==="tripped"||we(i)||Se(i))?"tripped":e.some(i=>Ln(i)||Ue(i))?"warn":e.some(Re)?"running":e.length>0&&e.every(je)?"done":"idle"}var aa=new Set(["run","verify"]);function xi(t){return t.loopHealth==="tripped"||we(t)||Se(t)?"fail":He(t)||Ne(t)||Ue(t)?"warn":je(t)?"pass":t.orbState==="verifying"||t.stage==="verify"?"verify":Re(t)?"run":"queued"}function Pt(t){return t.orbState?t.orbState:t.loopHealth==="tripped"||we(t)||Se(t)?"failed":He(t)?"stalled":Ne(t)?"slow_warn":je(t)?"completed":t.stage==="verify"||t.status.includes("verif")?"verifying":Re(t)?"executing":"queued"}function ki(t){let e=Tt(`${t.modelProvider} ${t.model}`);if(e==="anthropic"||e==="openai"||e==="google"||e==="deepseek")return e;let i=Ce(t.vendor);return i==="claude"?"anthropic":i==="agy"?"google":i==="dsh"?"deepseek":"openai"}function Ot(t){return ki(t)}function Pn(t,e,i){return ki({vendor:Ge(i),modelProvider:t,model:e})}function On(t){return u(`cockpit.brainPill.${t}`)}function $t(t){return t.loopHealth==="tripped"?u("cockpit.nodePill.tripped"):we(t)?u("cockpit.nodePill.failed"):Se(t)?u("cockpit.nodePill.gateFailed"):He(t)?u("cockpit.nodePill.stalled"):Ne(t)?u("cockpit.nodePill.loopWarn"):Ue(t)?u("cockpit.nodePill.gateWarn"):je(t)?u("cockpit.nodePill.passed"):t.orbState==="verifying"||t.stage==="verify"?u("cockpit.nodePill.verifying"):Re(t)?u("cockpit.nodePill.running"):u("cockpit.nodePill.queued")}function $n(t){return t.activity?t.activity:t.loopHealth==="tripped"?u("cockpit.nodeActivity.tripped"):He(t)?u("cockpit.nodeActivity.stalled",{idle:bi(t.idleSec)}):Ne(t)?u("cockpit.nodeActivity.loopWarn"):Se(t)?u("cockpit.nodeActivity.gateFailed",{detail:gt(t)}):Ue(t)?u("cockpit.nodeActivity.gateWarn",{detail:gt(t)}):je(t)?u("cockpit.nodeActivity.done"):Re(t)?u("cockpit.nodeActivity.running"):u("cockpit.nodeActivity.waiting")}function In(t,e){let i=t,n=new Set([t.id]);for(;i.parentJobId&&!n.has(i.parentJobId);){let o=e.get(i.parentJobId);if(!o)break;n.add(o.id),i=o}let r=i.rootJobId||t.rootJobId;return r&&e.has(r)?r:i.id}function sa(t){return[...t].sort((e,i)=>{let n=e.attemptIndex??-1,r=i.attemptIndex??-1;if(n!==r)return n-r;let o=(e.startedAt??0)-(i.startedAt??0);return o!==0?o:e.id.localeCompare(i.id)})}function It(t){let e=new Map(t.map(o=>[o.id,o])),i=new Map;for(let o of t){let a=In(o,e),s=i.get(a)??[];s.push(o),i.set(a,s)}let n=[],r=new Map;for(let[o,a]of i){let s=sa(a),l=s[s.length-1],d=s.reduce((p,h)=>Math.max(p,h.attemptCount),0);for(let p of s)r.set(p.id,o);n.push({root:o,attempts:s,latest:l,attemptCount:Math.max(s.length,d,1)})}return{chains:n,originalToRoot:r}}function la(t,e){return{jobId:t.id,attemptIndex:t.attemptIndex??e,status:t.status,tone:xi(t),pill:$t(t),orbState:Pt(t),vendor:t.vendor,provider:Ot(t),model:t.model,elapsedSec:t.elapsedSec,startedAt:t.startedAt,finishedAt:t.finishedAt,activity:$n(t),summary:t.summary,gateStatus:ut(t.gateStatus),diffStat:t.diffStat,gates:et(t),review:pt(t),files:t.files,logTail:t.logTail.slice(-8),tokens:t.tokens,cacheHit:t.cacheHit,failure_code:t.failureCode,failure_duration_sec:t.failureDurationSec,failure_touched_files:t.failureTouchedFiles,failure_detail:t.failureDetail}}function yi(t){return t?t.attempts.map((e,i)=>la(e,i)):[]}function ca(t,e){if(t.length===0)return{nodes:[],edges:[]};let{chains:i,originalToRoot:n}=It(t),r=i.slice().sort((x,w)=>{let y=_=>{let O=_.latest;return we(O)||Ln(O)?0:Re(O)?1:2};return y(x)-y(w)}).slice(0,4),o=new Set(r.map(x=>x.root)),a=e==="tripped"?"failed":e==="warn"?"stalled":e==="running"?"queued":e==="done"?"completed":"queued",s=e==="tripped"?"fail":e==="warn"?"warn":e==="running"?"queued":e==="done"?"pass":"queued",l=On(e),d=[{id:"brain",title:u("cockpit.brainTitle"),subtitle:u("cockpit.brainSubtitle"),vendor:"agy",provider:"google",model:"gemini",orbState:a,tone:s,pill:l,col:0,row:0,jobId:"",status:e,gateStatus:"missing",diffStat:"",elapsedSec:0,tokens:0,cacheHit:null,attemptCount:1,attempts:[],activity:"",note:u(`cockpit.brainDetail.${e}`),gates:[],review:null,files:[],logTail:[],summary:"",effectiveCwd:"",projectRoot:"",attention:Lt(),dependsOn:[],createdAt:null,startedAt:null,finishedAt:null,endedAt:null,batchId:"",failure_code:null,failure_duration_sec:null,failure_touched_files:!1,failure_detail:null}];r.forEach((x,w)=>{let y=x.latest,_=yi(x);d.push({id:x.root,title:`${ye(y.vendor)} \xB7 ${y.title}`,subtitle:De(y.executor),vendor:y.vendor,provider:Ot(y),model:y.model,orbState:Pt(y),tone:xi(y),pill:$t(y),col:1,row:w,jobId:y.id,status:y.status,gateStatus:ut(y.gateStatus),diffStat:y.diffStat,elapsedSec:y.elapsedSec,tokens:y.tokens,cacheHit:y.cacheHit,attemptCount:x.attemptCount,attempts:_,activity:$n(y),note:"",gates:et(y),review:pt(y),files:y.files,logTail:y.logTail.length?y.logTail.slice(-8):[],summary:y.summary,effectiveCwd:y.effectiveCwd,projectRoot:y.projectRoot,attention:jn(y),dependsOn:y.dependsOn,createdAt:y.startedAt,startedAt:y.startedAt,finishedAt:y.finishedAt,endedAt:y.finishedAt,batchId:y.batchId||"",failure_code:y.failureCode,failure_duration_sec:y.failureDurationSec,failure_touched_files:y.failureTouchedFiles,failure_detail:y.failureDetail})});let p=r.map(x=>pt(x.latest)),h=p.some(x=>x!==null),g="queued",f=u("cockpit.reviewPill.pending"),m="queued";if(h){let x=p.some(L=>L?.status==="rejected"),w=p.some(L=>L?.status==="pending"),y=p.every(L=>L===null||L.status==="approved");x?(g="fail",f=u("cockpit.reviewPill.rejected"),m="failed"):w?(g="verify",f=u("cockpit.reviewPill.reviewing"),m="verifying"):y&&(g="pass",f=u("cockpit.reviewPill.approved"),m="completed");let _=ra(r.map(L=>L.latest)),O=p.some(L=>L?.crossReviewed===!0);d.push({id:"review",title:O?u("cockpit.review.title.cross"):u("cockpit.review.title.single"),subtitle:O?u("cockpit.review.subtitle.cross"):u("cockpit.review.subtitle.single"),vendor:_,provider:ki({vendor:_,modelProvider:"",model:""}),model:"",orbState:m,tone:g,pill:f,col:2,row:0,jobId:"",status:"review",gateStatus:"missing",diffStat:"",elapsedSec:0,tokens:0,cacheHit:null,attemptCount:1,attempts:[],activity:"",note:p.find(L=>L?.summary)?.summary||u("cockpit.review.note"),gates:[],review:null,files:[],logTail:[],summary:"",effectiveCwd:r[0]?.latest.effectiveCwd??"",projectRoot:r[0]?.latest.projectRoot??"",attention:Lt(),dependsOn:r.map(L=>L.root),createdAt:null,startedAt:null,finishedAt:null,endedAt:null,batchId:"",failure_code:null,failure_duration_sec:null,failure_touched_files:!1,failure_detail:null})}let v=[],b=new Set,C=(x,w,y)=>{if(!x||!w||x===w)return;let _=`${x}\0${w}`;b.has(_)||(b.add(_),v.push({from:x,to:w,tone:y}))};for(let x of r){let w=d.find(_=>_.id===x.root);if(!w)continue;let y=[...new Set(x.latest.dependsOn.map(_=>n.get(_)??_).filter(_=>_!==w.id&&o.has(_)))];y.length===0&&C("brain",w.id,w.tone);for(let _ of y){let O=d.find(L=>L.id===_);C(_,w.id,O?.tone==="fail"?"fail":w.tone)}h&&C(w.id,"review",g)}return{nodes:d,edges:v}}function da(t){let e=new Map;for(let a of t){let s=e.get(a.col)??[];s.push(a),e.set(a.col,s)}let i=[],n=e.get(0)??[],r=e.get(1)??[],o=e.get(2)??[];for(let a of r){for(let s of n)i.push({from:s.id,to:a.id,tone:a.tone});for(let s of o)i.push({from:a.id,to:s.id,tone:s.tone})}return i}function Hn(t,e,i){return t==="pass"||t==="run"||t==="warn"||t==="fail"||t==="queued"||t==="verify"?t:e==="failed"?"fail":e==="completed"?"pass":e==="stalled"||e==="slow_warn"?"warn":e==="verifying"?"verify":e==="executing"||e==="thinking"?"run":i?xi(i):"queued"}function Nn(t,e){let i=Rn(c(t,"failure_code","failureCode"))??e?.failureCode??null;return i===null?{failure_code:null,failure_duration_sec:null,failure_touched_files:!1,failure_detail:null}:{failure_code:i,failure_duration_sec:k(c(t,"failure_duration_sec","failureDurationSec"))??e?.failureDurationSec??null,failure_touched_files:c(t,"failure_touched_files","failureTouchedFiles")===void 0?e?.failureTouchedFiles??!1:B(c(t,"failure_touched_files","failureTouchedFiles")),failure_detail:T(c(t,"failure_detail","failureDetail"))||e?.failureDetail||null}}function pa(t,e,i){let n=T(c(t,"job_id","jobId","id"),e?.id);if(!n)return null;let r=Ye(q(c(t,"orb_state","orbState","state"))),o=r??(e?Pt(e):"queued"),a=Hn(q(c(t,"tone")).toLowerCase(),r,e),s=T(c(t,"status","state"),e?.status,"unknown"),l=T(c(t,"diff_stat","diffStat"),e?.diffStat),d=e?.diffScope?.outside??[],p=Rt(c(t,"changed_files","changedFiles","files"),d,vi(t,l)),h=p.length?p:e?.files??[],g=k(c(t,"attempt_index","attemptIndex")),f=T(c(t,"model_provider","modelProvider","provider")),m=T(c(t,"resolved_model","model","model_name"),e?.model),v=Ge(T(c(t,"vendor","executor"),e?.executor));return{jobId:n,attemptIndex:g??i,status:s,tone:a,pill:T(c(t,"pill","status_label","statusLabel"),e?$t(e):""),orbState:o,vendor:v,provider:e?Ot(e):Pn(f,m,T(c(t,"vendor","executor"))),model:m,elapsedSec:Math.max(0,k(c(t,"elapsed_sec","elapsedSec"))??e?.elapsedSec??0),startedAt:ke(c(t,"started_at","startedAt","created_at","createdAt"))??e?.startedAt??null,finishedAt:ke(c(t,"finished_at","finishedAt","ended_at","endedAt"))??e?.finishedAt??null,activity:T(c(t,"activity"),e?.activity),summary:T(c(t,"summary","summary_excerpt","summaryExcerpt"),e?.summary),gateStatus:ut(T(c(t,"gate_status","gateStatus"),e?.gateStatus)),diffStat:l,gates:e?et(e):[],review:e?pt(e):null,files:h,logTail:(()=>{let b=Qe(c(t,"log_tail","logTail")).slice(-8);return b.length?b:e?.logTail.slice(-8)??[]})(),tokens:e?.tokens??Math.max(0,k(c(t,"tokens","total_tokens"))??0),cacheHit:e?.cacheHit??se(c(t,"cache_hit_rate","cacheHitRate")),...Nn(t,e)}}function ga(t,e,i){let{chains:n,originalToRoot:r}=It(e),o=new Map(n.map(a=>[a.root,a]));return ie(t).map(a=>{let s=$(a),l=T(c(s,"id","node_id","key"));if(!l)return null;let d=T(c(s,"job_id","jobId")),p=l==="brain"||l==="review",h=l.startsWith("job:")?l.slice(4):l,g=p?void 0:e.find(j=>j.id===d)??e.find(j=>j.id===h),f=p?void 0:(g?o.get(r.get(g.id)??g.id):void 0)??o.get(l),m=f?.latest??g,v=f?.root??l,b=m?.id??d,C=q(c(s,"state","orb_state","orbState")),x=k(c(s,"col","column")),w=q(c(s,"kind")).toLowerCase(),y=x===0?0:x===1?1:x===2?2:w==="brain"||v==="brain"?0:w==="reviewer"?2:1,_=q(c(s,"tone")).toLowerCase(),O=Ye(C),L=Hn(_,O,m),P=Rt(c(s,"changed_files","changedFiles","files"),m?.diffScope?.outside??[],vi(s,T(c(s,"diff_stat","diffStat"),m?.diffStat))),S=P.length?P:m?.files??[],A=v==="brain"||w==="brain"&&y===0,R=A&&i==="running",E=R?"queued":O??(m?Pt(m):"queued"),H=R?"queued":L,F=ie(c(s,"attempts")),z=F.length?F.map((j,U)=>{let D=$(j),ee=T(c(D,"job_id","jobId","id")),N=e.find(V=>V.id===ee)??void 0;return pa(D,N,U)}).filter(j=>j!==null):yi(f),G=k(c(s,"attempt_count","attemptCount")),K=Math.max(1,z.length,G??0,f?.attemptCount??0);return{id:v,title:T(c(s,"title","name"),m?.title,u("cockpit.nodeDefault")),subtitle:T(c(s,"subtitle","cap"),m?ye(m.vendor):T(c(s,"executor"),"")),vendor:Ge(T(c(s,"vendor"),c(s,"executor"),m?.executor)),provider:m?Ot(m):Pn(T(c(s,"model_provider","modelProvider","provider")),T(c(s,"model"),c(s,"resolved_model")),T(c(s,"vendor"),c(s,"executor"))),model:T(c(s,"resolved_model","model","model_name"),m?.model),orbState:E,tone:H,pill:A?On(i):T(c(s,"pill","status_label","statusLabel"),m?$t(m):""),col:y,row:k(c(s,"row"))??0,jobId:b,status:T(c(s,"status"),m?.status),gateStatus:ut(T(c(s,"gate_status","gateStatus"),m?.gateStatus)),diffStat:T(c(s,"diff_stat","diffStat"),m?.diffStat),elapsedSec:Math.max(0,k(c(s,"elapsed_sec","elapsedSec"))??m?.elapsedSec??0),tokens:m?.tokens??Math.max(0,k(c(s,"tokens","total_tokens"))??0),cacheHit:m?.cacheHit??se(c(s,"cache_hit_rate","cacheHitRate")),attemptCount:K,attempts:z,activity:R?u("cockpit.brainActivity.working"):T(c(s,"activity"),m?.activity),note:T(c(s,"note","detail"),""),gates:m?et(m):[],review:m?pt(m):null,files:S,summary:T(c(s,"summary"),m?.summary,c(s,"summary_excerpt","summaryExcerpt")),logTail:(()=>{let j=Qe(c(s,"log_tail","logTail")).slice(-8);return j.length?j:m?.logTail.slice(-8)??[]})(),effectiveCwd:T(c(s,"effective_cwd","effectiveCwd","cwd"),m?.effectiveCwd),projectRoot:T(c(s,"project_root","projectRoot"),m?.projectRoot),attention:A?Lt():c(s,"attention")!==void 0?Sa(c(s,"attention")):jn(m),dependsOn:(()=>{let j=ie(c(s,"depends_on","dependsOn","dependencies")).map(U=>typeof U=="string"?U:T(c($(U),"job_id","jobId","id"))).filter(Boolean);return j.length?j:m?.dependsOn??[]})(),createdAt:ke(c(s,"created_at","createdAt"))??m?.startedAt??null,startedAt:ke(c(s,"started_at","startedAt"))??m?.startedAt??null,finishedAt:ke(c(s,"finished_at","finishedAt","ended_at","endedAt"))??m?.finishedAt??null,endedAt:ke(c(s,"ended_at","endedAt","finished_at","finishedAt"))??m?.finishedAt??null,batchId:T(c(s,"batch_id","batchId"),m?.batchId??""),...Nn(s,m)}}).filter(a=>a!==null)}function ua(t,e){let{chains:i,originalToRoot:n}=It(e),r=new Map(i.map(l=>[l.root,l])),o=new Map;for(let l of e){let d=n.get(l.id)??l.id;o.set(l.id,d),o.set(`job:${l.id}`,d)}let a=new Map;for(let l of t){let p=l.id==="brain"||l.id==="review"?l.id:o.get(l.jobId)??r.get(l.id)?.root??l.id;o.set(l.id,p);let h=a.get(p)??[];h.push(l),a.set(p,h)}let s=[];for(let[l,d]of a){let p=r.get(l),h=p?.latest.id,g=d.find(v=>v.jobId===h)??d[d.length-1],f=new Map;for(let v of d)for(let b of v.attempts)f.set(b.jobId,b);if(f.size===0)for(let v of yi(p))f.set(v.jobId,v);let m=[...f.values()].sort((v,b)=>v.attemptIndex!==b.attemptIndex?v.attemptIndex-b.attemptIndex:(v.startedAt??0)-(b.startedAt??0));s.push({...g,id:l,attemptCount:Math.max(1,g.attemptCount,m.length,d.length,p?.attemptCount??0),attempts:m})}return{nodes:s,alias:o}}var ha={system:"cockpit.system",tools:"cockpit.tools",mcp:"cockpit.mcp",rules:"cockpit.rules",history:"cockpit.history"};function hi(t){return u(ha[t])}var ma=["system","tools","mcp","rules","history"];function fa(t,e){let i=`${t} ${e}`.toLowerCase();return/system[_\s-]*prompt|系统提示|系统指令/.test(i)?"system":/system[_\s-]*tool|内置工具|工具定义/.test(i)?"tools":/mcp|skill|工具服务|技能/.test(i)?"mcp":/memor|rule|规则|记忆|memory[_\s-]*file/.test(i)?"rules":/message|history|conversation|对话|历史/.test(i)?"history":null}function ba(t){let e=new Map;for(let i of t){let n=e.get(i.key);n?(n.pct+=i.pct,n.tokens+=i.tokens):e.set(i.key,{...i})}return ma.map(i=>e.get(i)).filter(i=>i!==void 0)}function va(t,e,i){let n=[];for(let o of ie(t.buckets)){let a=$(o),s=fa(q(c(a,"key")),q(c(a,"label")));if(!s)continue;let l=k(c(a,"tokens"))??0,d=Ie(c(a,"pct"))??(i>0?l/i*100:0);n.push({key:s,label:hi(s),pct:d,tokens:l})}let r=$(c(t,"segments","segs"));if(n.length===0&&Object.keys(r).length>0){let o={sys:"system",system:"system",tools:"tools",mcp:"mcp",rules:"rules",history:"history"};for(let[a,s]of Object.entries(r)){let l=o[a.toLowerCase()];if(!l)continue;let d=se(s)??0;n.push({key:l,label:hi(l),pct:d,tokens:Math.round(e*d/100)})}}return n.length===0&&e>0&&n.push({key:"history",label:hi("history"),pct:i>0?e/i*100:0,tokens:e}),ba(n)}function xa(t){return ie(t.turns).map(e=>{let i=$(e);if(q(i.kind).toLowerCase()==="checkpoint")return{hit:0,gapSec:k(c(i,"gap_sec","gapSec")),newTokens:0,cold:!1,expected:!0,label:T(c(i,"label"),u("cockpit.checkpoint"))};let n=se(c(i,"cache_hit_rate","cacheHitRate","hit"));if(n===null)return null;let r=q(i.kind).toLowerCase(),o=k(c(i,"cache_read_tokens","cacheReadTokens"))??0,a=k(c(i,"input_tokens","inputTokens")),s=k(c(i,"total_prompt_tokens","totalPromptTokens"));return{hit:he(n,0,100),gapSec:k(c(i,"gap_sec","gapSec")),newTokens:Math.max(0,a??(s===null?0:s-o)),cold:B(c(i,"is_cold_start","isColdStart")),expected:r==="checkpoint"||B(c(i,"expected")),label:T(c(i,"label"),u("cockpit.turn",{n:k(c(i,"turn_number","turnNumber"))??0}))}}).filter(e=>e!==null).slice(-12)}function ka(t){return t.filter(e=>e.cacheHit!==null&&e.turns>0).slice(0,12).reverse().map(e=>({hit:he(e.cacheHit??0,0,100),gapSec:null,newTokens:e.tokens,cold:!1,expected:!1,label:e.title}))}function ya(t){let e=0,i=0;for(let n of t)n.cacheHit===null||n.tokens<=0||(e+=n.cacheHit*n.tokens,i+=n.tokens);return i>0?e/i:null}function wa(t){let e=k(c(t,"compact_at","compactAt","checkpoint_index"));if(e!==null)return e;let i=ie(t.turns).findIndex(n=>q($(n).kind).toLowerCase()==="checkpoint");return i>=0&&ie(t.turns).length<=12?i:null}function Lt(){return{active:!1,code:"",sourceJobId:"",resolved:!1,resolvedBy:"",resolvedByJobId:"",resolvedAt:null}}function Sa(t){let e=$(t),i=T(c(e,"code","reason","kind"));return{active:B(c(e,"active","open","unresolved")),code:i,sourceJobId:T(c(e,"source_job_id","sourceJobId","job_id","jobId")),resolved:B(c(e,"resolved")),resolvedBy:T(c(e,"resolved_by","resolvedBy")),resolvedByJobId:T(c(e,"resolved_by_job_id","resolvedByJobId")),resolvedAt:k(c(e,"resolved_at","resolvedAt"))}}function jn(t){if(!t)return Lt();let e=we(t)||Se(t);return{active:e&&!je(t),code:e?t.loopHealth==="tripped"?"loop":"failed":"",sourceJobId:e?t.id:"",resolved:!1,resolvedBy:"",resolvedByJobId:"",resolvedAt:null}}function Ca(t){let e=$(t);if(Object.keys(e).length===0)return null;let i=T(c(e,"key","id","kind")),n=T(c(e,"label","name","title"),i);return!i&&!n?null:{key:i||n,label:n||i,tokens:Math.max(0,k(c(e,"tokens","token_count","tokenCount"))??0),pct:he(Ie(c(e,"pct","percent"))??0,0,100),kind:T(c(e,"kind","type"),"bucket")}}function fi(t){let e=$(t),i=Math.max(0,k(c(e,"total_tokens","totalTokens"))??0),n=Math.max(0,k(c(e,"cached_tokens","cachedTokens"))??0),r=Math.max(0,k(c(e,"uncached_input_tokens","uncachedInputTokens"))??Math.max(0,i-n)),o=Math.max(0,k(c(e,"output_tokens","outputTokens"))??Math.max(0,i-n-r)),a=Math.max(0,k(c(e,"calls","call_count","callCount"))??0),s=se(c(e,"cache_hit_rate","cacheHitRate")),l=n+r;return{totalTokens:i||n+r+o,cachedTokens:n,uncachedInputTokens:r,outputTokens:o,cacheHitRate:s??(l>0?n/l*100:null),calls:a,hasData:B(c(e,"has_data","hasData"))||i>0||a>0}}function Ta(t){let e=$(t),i=Math.max(0,k(c(e,"total_tokens","totalTokens"))??0),n=Math.max(0,k(c(e,"cached_tokens","cachedTokens"))??0),r=Math.max(0,k(c(e,"uncached_input_tokens","uncachedInputTokens"))??Math.max(0,i-n)),o=Math.max(0,k(c(e,"output_tokens","outputTokens"))??Math.max(0,i-n-r)),a=se(c(e,"cache_hit_rate","cacheHitRate")),s=n+r;return{totalTokens:i||n+r+o,cachedTokens:n,uncachedInputTokens:r,outputTokens:o,cacheHitRate:a??(s>0?n/s*100:null),jobCount:Math.max(0,k(c(e,"job_count","jobCount"))??0),toolCalls:Math.max(0,k(c(e,"tool_calls","toolCalls"))??0),hasData:B(c(e,"has_data","hasData"))||i>0}}function Ma(){return{totalTokens:0,cachedTokens:0,uncachedInputTokens:0,outputTokens:0,cacheHitRate:null,calls:0,hasData:!1}}function _a(t,e){let i=$(c(e,"env_overrides","envOverrides")),n=$(c(t,"env_overrides","envOverrides")),r=Object.keys(i).length>0?i:n,o=T(c(r,"delegation_granularity","delegationGranularity")),a=T(c(r,"default_executor","defaultExecutor")),s=T(c(r,"strict_delegate","strictDelegate")),l=T(c(r,"poll_guard_enabled","pollGuardEnabled")),d=T(c(r,"sidebar_title_status","sidebarTitleStatus"));return{...o?{delegationGranularity:o}:{},...a?{defaultExecutor:a}:{},...s?{strictDelegate:s}:{},...l?{pollGuardEnabled:l}:{},...d?{sidebarTitleStatus:d}:{}}}function Ra(t,e){let i=$(c(t,"settings")),n=k(c(i,"context_warn_pct","contextWarnPct"))??e.warnPct,r=he(n>0&&n<=1?n*100:n,30,90),o=k(c(i,"context_critical_pct","contextCriticalPct"))??e.criticalPct,a=At(r,o>0&&o<=1?o*100:o),s=k(c(i,"ttl_warning_minutes","ttlWarningMinutes"))??5,l=q(c(i,"language")).toLowerCase(),d=q(c(i,"theme")).toLowerCase();return{delegationGranularity:_n(c(i,"delegation_granularity","delegationGranularity")??c(t,"delegation_granularity","delegationGranularity","granularity")),defaultExecutor:T(c(i,"default_executor","defaultExecutor"),c(t,"default_executor","defaultExecutor"),"dsh").toLowerCase(),strictDelegate:i.strict_delegate===void 0?!0:B(c(i,"strict_delegate","strictDelegate"),!0),pollGuardEnabled:i.poll_guard_enabled===void 0?!0:B(c(i,"poll_guard_enabled","pollGuardEnabled"),!0),contextWarnPct:Math.round(a.warn),contextCriticalPct:Math.round(a.critical),ttlWarningEnabled:i.ttl_warning_enabled===void 0?!0:B(c(i,"ttl_warning_enabled","ttlWarningEnabled")),ttlWarningMinutes:Math.round(he(s,1,30)),language:l==="zh"||l==="en"?l:"auto",theme:d==="light"||d==="dark"?d:"auto",developerToolsEnabled:i.developer_tools_enabled===void 0?B(c(t,"developer_tools_enabled","developerToolsEnabled")):B(c(i,"developer_tools_enabled","developerToolsEnabled")),sidebarTitleStatus:i.sidebar_title_status===void 0?B(c(t,"sidebar_title_status","sidebarTitleStatus"),!0):B(c(i,"sidebar_title_status","sidebarTitleStatus"),!0),envOverrides:_a(t,i)}}function zn(t){let e=$(t),i={},n=q(c(e,"delegation_granularity","delegationGranularity"));(n==="coarse"||n==="balanced"||n==="fine")&&(i.delegationGranularity=n);let r=T(c(e,"default_executor","defaultExecutor"));r&&(i.defaultExecutor=r.toLowerCase());let o=c(e,"strict_delegate","strictDelegate");typeof o=="boolean"&&(i.strictDelegate=o);let a=c(e,"poll_guard_enabled","pollGuardEnabled");typeof a=="boolean"&&(i.pollGuardEnabled=a);let s=k(c(e,"context_warn_pct","contextWarnPct"));s!==null&&(i.contextWarnPct=Math.round(s));let l=k(c(e,"context_critical_pct","contextCriticalPct"));l!==null&&(i.contextCriticalPct=Math.round(l));let d=c(e,"ttl_warning_enabled","ttlWarningEnabled");typeof d=="boolean"&&(i.ttlWarningEnabled=d);let p=k(c(e,"ttl_warning_minutes","ttlWarningMinutes"));p!==null&&(i.ttlWarningMinutes=Math.round(p));let h=q(c(e,"language"));(h==="auto"||h==="zh"||h==="en")&&(i.language=h);let g=c(e,"developer_tools_enabled","developerToolsEnabled");typeof g=="boolean"&&(i.developerToolsEnabled=g);let f=c(e,"sidebar_title_status","sidebarTitleStatus");typeof f=="boolean"&&(i.sidebarTitleStatus=f);let m=q(c(e,"theme"));return(m==="auto"||m==="light"||m==="dark")&&(i.theme=m),i}var Ea=new Set(["idle","working","warning","error"]);function La(t,e){let i=$(c(t,"brain","brain_state","brainState")),n=q(c(i,"state")).toLowerCase(),r=Ea.has(n)?n:null,o=i.brain_active!==void 0?B(c(i,"brain_active","brainActive")):e.lifecycle==="running",a=Math.max(0,k(c(i,"active_subagents","activeSubagents"))??e.activeSubagents),s=o||a>0?"working":e.usedPct>=e.warnPct?"warning":"idle",l=o||a>0?"working":r??s,d=c(i,"cache_ttl_alert","cacheTtlAlert")===void 0?e.ttlRisk:B(c(i,"cache_ttl_alert","cacheTtlAlert")),p=$(c(i,"health_summary","healthSummary")),h={context_used_pct:k(c(p,"context_used_pct","contextUsedPct"))??e.usedPct,context_warn_pct:k(c(p,"context_warn_pct","contextWarnPct"))??e.warnPct,context_critical_pct:k(c(p,"context_critical_pct","contextCriticalPct"))??e.warnPct,cache_ttl_alert:d,cache_ttl_warning_enabled:c(p,"cache_ttl_warning_enabled","cacheTtlWarningEnabled")===void 0?!0:B(c(p,"cache_ttl_warning_enabled","cacheTtlWarningEnabled")),active_subagents:k(c(p,"active_subagents","activeSubagents"))??a,attention_open_count:k(c(p,"attention_open_count","attentionOpenCount"))??e.attentionOpenCount,pending_completions_count:k(c(p,"pending_completions_count","pendingCompletionsCount"))??e.pendingCount};return{state:l,brain_active:o,brainActive:o,active_subagents:a,activeSubagents:a,source:T(c(i,"source"),o?"brain_active":a>0?"subagents":"idle"),reason:T(c(i,"reason"))||null,cache_ttl_alert:d,health_summary:h}}function Aa(t,e){let i=e||"dsh";return ie(t).map(n=>{let r=$(n),o=T(c(r,"name","executor","id")).toLowerCase();return o?{name:o,available:B(c(r,"available","ok","found")),path:T(c(r,"path","bin","binary")),version:T(c(r,"version","ver")),isDefault:B(c(r,"is_default","isDefault","default"))||o===i&&!ie(t).some(a=>B(c($(a),"is_default","isDefault","default")))}:null}).filter(n=>n!==null)}function Pa(t,e,i){let n=$(t),r=$(c(n,"settings")),o=Math.max(1,k(c(n,"window_limit","windowLimit","context_window","contextWindow"))??512e3),a=Math.max(0,k(c(n,"total_tokens","totalTokens","total_used_tokens","totalUsedTokens","used_tokens","usedTokens","tokens"))??0),s=Ie(c(n,"used_pct","usedPct"))??he(a/o*100,0,100),l=Math.max(1,k(c(n,"warn_tokens","warnTokens","warn_line","warnLine","compact_warn_tokens","compactWarnTokens"))??k(c(r,"compact_warn_tokens","compactWarnTokens"))??15e4),d=he(Ie(c(n,"autocompact_buffer_pct","autocompactBufferPct","reserve_pct","reservePct"))??5,0,40),p=$(c(n,"turn_summary","turnSummary")),h=se(c(n,"cache_hit_rate","cacheHitRate"))??se(c(p,"latest_cache_hit_rate","latestCacheHitRate"))??ya(i),g=xa({...n,turns:c(n,"turns","recent_turns","recentTurns")}),f=g.length===0?ka(i):[],m=g.length>0?g:f,v=k(c(n,"idle_sec","idleSec")),b=B(c(n,"is_latest_cold_start","isLatestColdStart")),C=B(c(n,"ttl_risk","ttlRisk","cache_ttl_risk","cacheTtlRisk"))||B(c(e,"ttl_risk","ttlRisk")),x=k(c(n,"ttl_remaining_sec","ttlRemainingSec","ttl_left_sec","ttlLeftSec","ttl_left","ttlLeft")),w=C&&v!==null?Math.max(0,300-v):0,y=x??w,_=B(c(n,"cache_drop","cacheDrop"))||B(c(p,"latest_is_cold_start","latestIsColdStart"))&&B(c(n,"unexpected_drop","unexpectedDrop")),O=ie(n.buckets).length>0||Object.keys($(c(n,"segments","segs"))).length>0,L=ie(n.buckets).map(Ca).filter(j=>j!==null),P=k(c(n,"warn_pct","warnPct","context_warn_pct","contextWarnPct")),S=k(c(n,"critical_pct","criticalPct","context_critical_pct","contextCriticalPct")),A=At(he(Ie(P)??60,Tn,Mn),Ie(S)??80),R=A.warn,E=A.critical,H=n.ttl_warning_enabled===void 0?!0:B(c(n,"ttl_warning_enabled","ttlWarningEnabled")),F=Math.max(60,k(c(n,"ttl_window_sec","ttlWindowSec"))??300),z=Math.max(0,k(c(n,"ttl_remaining_sec","ttlRemainingSec"))??Math.max(0,F-(v??0))),G=fi(c(n,"main_session_usage","mainSessionUsage","session_usage","sessionUsage")),K=fi(c(n,"session_usage","sessionUsage"));return{conversationId:T(c(n,"conversation_id","conversationId")),hasData:a>0||O||g.length>0||i.length>0,tokens:a,windowLimit:o,usedPct:s,warnLine:l,reservePct:d,cacheHit:h,cacheDrop:_,latestColdStart:b,ttlRisk:C,ttlLeftSec:y,idleSec:v,segments:va(n,a,o),turns:m,turnSource:g.length>0?"session":f.length>0?"executors":"none",compactAt:m===g?wa(n):null,compactionCount:Math.max(0,k(c(n,"compaction_count","compactionCount"))??0),settings:r,totalUsedTokens:Math.max(0,k(c(n,"total_used_tokens","totalUsedTokens"))??a),buckets:L,turnSummary:p,ttlWarningEnabled:H,ttlWindowSec:F,ttlRemainingSec:z,warnPct:R,criticalPct:E,activeProjectRoot:T(c(n,"active_project_root","activeProjectRoot")),sessionUsage:K.hasData?K:G,mainSessionUsage:G}}function Oa(t,e,i){let n=$(c(t,"ledger","savings_ledger","savingsLedger")),r=$(c(t,"context")),o=k(c(n,"local_tokens","localTokens","executor_tokens","executorTokens"))??k(c(r,"local_tokens","localTokens"))??e.reduce((v,b)=>v+b.tokens,0),a=k(c(n,"local_turns","localTurns","executor_turns","executorTurns"))??k(c(r,"local_turns","localTurns"))??e.reduce((v,b)=>v+b.turns,0),s=e.map(v=>v.cost).filter(v=>v!==null),l=k(c(n,"local_cost_usd","localCostUsd","executor_cost_usd","executorCostUsd"))??k(c(r,"local_cost_usd","localCostUsd"))??(s.length?s.reduce((v,b)=>v+b,0):null),d=k(c(n,"brain_tokens","brainTokens","antigravity_tokens","antigravityTokens"))??k(c(r,"brain_tokens","brainTokens"))??k(c(t,"brain_tokens","brainTokens"))??(i.hasData?i.tokens:null),p=k(c(n,"brain_turns","brainTurns","antigravity_turns","antigravityTurns"))??k(c(r,"brain_turns","brainTurns"))??k(c($(r.turn_summary),"all_turns","allTurns"))??null,h=se(c(n,"offload_pct","offloadPct"))??se(c(r,"offload_pct","offloadPct"))??null,g=k(c(n,"saved_tokens_estimate","savedTokensEstimate","saved_tokens","savedTokens"))??k(c(r,"saved_tokens_estimate","savedTokensEstimate","saved_tokens","savedTokens"))??null,m=T(c(n,"saved_note","savedNote","callout"));if(!m)if(d!==null&&o>0&&d+o>0){let v=Math.round(o/(d+o)*100);m=u("cockpit.savedShare",{share:v})}else m=u("cockpit.savedLocal");return{brainTokens:d,brainTurns:p,localTokens:o,localTurns:a,localCost:l,offloadPct:h,savedTokens:g,savedNote:m}}function _t(t){let e=$(t);return{tokens:Math.max(0,k(c(e,"tok","tokens","total_tokens","totalTokens"))??0),cost:k(c(e,"cost","cost_usd","costUsd","local_cost_usd","localCostUsd")),inputTokens:k(c(e,"input_tokens","inputTokens"))??void 0,outputTokens:k(c(e,"output_tokens","outputTokens"))??void 0,cacheHitRate:se(c(e,"cache_hit_rate","cacheHitRate")),coldStartCount:k(c(e,"cold_start_count","coldStartCount"))??void 0,localTokens:k(c(e,"local_tokens","localTokens"))??void 0,localCost:k(c(e,"local_cost_usd","localCostUsd"))??void 0,totalJobs:k(c(e,"total_jobs","totalJobs"))??void 0}}function $a(t,e,i){let n=$(c(t,"usage","usage_windows","usageWindows"))||$(c(e,"usage")),r=_t(c(n,"5h","five_hour","fiveHour")),o=_t(c(n,"reset","since_reset","sinceReset")),a=_t(c(e,"usage_5h","usage5h")),s=_t(c(e,"usage_since_reset","usageSinceReset")),l=i.reduce((f,m)=>f+m.tokens,0),d=i.map(f=>f.cost).filter(f=>f!==null),p=d.length?d.reduce((f,m)=>f+m,0):null,h=c(e,"usage_5h","usage5h")!==void 0,g=c(e,"usage_since_reset","usageSinceReset")!==void 0;return{fiveHour:h?a:r.tokens||r.cost!==null?r:{tokens:l,cost:p},sinceReset:g?s:o.tokens||o.cost!==null?o:{tokens:l,cost:p}}}function Ia(t,e,i){let n=i.filter(a=>a.col===1),r=e.find(a=>a.loopHealth==="tripped")??e.find(we)??e.find(He)??e.find(Ne)??e.find(Ue)??e[0],o=r?`${ye(r.vendor)} \xB7 ${r.title}`:"";if(t==="tripped"){let a=Math.max(1,e.filter(s=>s.loopHealth==="tripped"||we(s)||Se(s)).length);return{text:u("cockpit.pulse.failureText",{n:a,name:o?` \xB7 ${r?.title??""}`:""}),tip:u("cockpit.pulse.failureTip",{name:o})}}if(t==="warn"){let a=e.filter(He);if(a.length>0){let h=a[0],g=bi(h.idleSec);return{text:u("cockpit.pulse.stalledText",{n:a.length,idle:g,target:h?` \xB7 ${h.title}`:""}),tip:u("cockpit.pulse.stalledTip",{vendor:ye(h.vendor),title:h.title,idle:g})}}let s=e.filter(Ne);if(s.length>0){let h=s[0];return{text:u("cockpit.pulse.loopText",{n:s.length,target:h?` \xB7 ${h.title}`:""}),tip:u("cockpit.pulse.loopTip",{vendor:ye(h.vendor),title:h.title})}}let l=e.filter(Ue),d=Math.max(1,l.length),p=l[0]??r;return{text:u("cockpit.pulse.gateText",{n:d,target:p?` \xB7 ${p.title}`:""}),tip:p?u("cockpit.pulse.gateTip",{detail:gt(p)}):u("cockpit.pulse.gateTipNone")}}if(t==="running"){let a=e.filter(Re).length||n.length;return{text:u("cockpit.pulse.runningText",{n:a}),tip:u("cockpit.pulse.runningTip",{n:a})}}if(t==="done"){let a=e.filter(je).length||n.length;return{text:u("cockpit.pulse.doneText",{n:a}),tip:u("cockpit.pulse.doneTip")}}return{text:u("cockpit.pulse.idleText"),tip:u("cockpit.pulse.idleTip")}}function Cn(t,e){let i=An(t),n=i;if(e&&e.length>0){let l=new Map(t.map(p=>[p.id,p])),d=p=>{let h=In(p,l);return e.find(g=>g.id===h||g.jobId===p.id)};n=i.filter(p=>d(p)?.attention.active!==!1)}let r=n.find(l=>l.loopHealth==="tripped")??n.find(we)??n.find(Se);if(r){let l=r.loopHealth==="tripped"?u("cockpit.failureReason.tripped"):Se(r)?u("cockpit.failureReason.gate",{detail:gt(r)}):u("cockpit.failureReason.failed");return{jobId:r.id,danger:!0,title:r.title,text:u("cockpit.failureTip.failed",{vendor:ye(r.vendor),title:r.title,reason:l})}}let o=n.find(He);if(o)return{jobId:o.id,danger:!1,title:o.title,text:u("cockpit.failureTip.stalled",{vendor:ye(o.vendor),title:o.title,idle:bi(o.idleSec)})};let a=n.find(Ne);if(a)return{jobId:a.id,danger:!1,title:a.title,text:u("cockpit.failureTip.loop",{vendor:ye(a.vendor),title:a.title})};let s=n.find(Ue);return s?{jobId:s.id,danger:!1,title:s.title,text:u("cockpit.failureTip.gate",{vendor:ye(s.vendor),title:s.title,detail:gt(s)})}:null}function Ha(t,e,i){let n=$(c(t,"hotspot")),r=T(c(n,"job_id","jobId"));if(!r)return Cn(e,i);let o=i?.find(l=>l.id===r||l.jobId===r);if(o&&o.attention.resolved&&!o.attention.active)return Cn(e,i);let a=T(c(n,"title"),e.find(l=>l.id===r)?.title,r),s=q(c(n,"severity")).toLowerCase();return{jobId:r,danger:s==="critical"||s==="danger",title:a,text:T(c(n,"message","text","detail"))}}function Na(t,e){let i=e.filter(o=>o.col===1);if(i.length===0)return u("cockpit.progress.none");let n=i.filter(o=>o.tone==="pass").length,r=i.filter(o=>aa.has(o.tone)).length;return t==="done"?u("cockpit.progress.done",{count:i.length}):t==="tripped"?u("cockpit.progress.tripped",{count:i.length,bad:i.length-n}):r?u("cockpit.progress.parallel",{passed:n,count:i.length,running:r}):u("cockpit.progress.running",{passed:n,count:i.length})}function ja(t,e){let i=$(c(t,"session")),n=T(c(i,"conversation_id","conversationId"),e.conversationId),r=T(c(i,"title"),c($(c(t,"context")),"title")),o=q(c(i,"source")).toLowerCase(),a=o==="explicit"||o==="host"||o==="hook_active"||o==="monitor"||o==="bound"||o==="unbound"?o:"none",s=B(c(i,"unbound"))||a==="unbound",l=ie(c(i,"recent_sessions","recentSessions")).map(d=>{let p=$(d),h=T(c(p,"conversation_id","conversationId","id"));return h?{conversationId:h,title:T(c(p,"title"),h.slice(0,8)),updatedAt:ke(c(p,"updated_at","updatedAt"))??0,jobCount:Math.max(0,k(c(p,"job_count","jobCount"))??0),active:B(c(p,"active")),projectRoot:T(c(p,"project_root","projectRoot")),projectName:T(c(p,"project_name","projectName"))}:null}).filter(d=>d!==null).slice(0,10);return{conversationId:s?"":n,title:s?"":r,scoped:i.scoped===!0,source:a,pinned:!s&&(B(c(i,"pinned"))||a==="explicit"||a==="host"),unbound:s,openedAt:s?ke(c(i,"opened_at","openedAt")):null,recentSessions:l}}function za(t){return ie(c(t,"pending_completions","pendingCompletions")).map(e=>{let i=$(e),n=T(c(i,"job_id","jobId","id"));return n?{id:T(c(i,"id"),n),jobId:n,title:T(c(i,"task_title","taskTitle","title"),u("cockpit.completedTask")),executor:T(c(i,"executor","agent")),completedAt:k(c(i,"completed_at","completedAt","finished_at","finishedAt")),wakeDeferredAt:k(c(i,"wake_deferred_at","wakeDeferredAt"))}:null}).filter(e=>e!==null)}function mi(t){let e=$(t);return{tasks:Math.max(0,k(c(e,"tasks","count"))??0),tokens:Math.max(0,k(c(e,"tokens","tok"))??0),tokenShare:se(c(e,"token_share","tokenShare","share"))??0}}function Fa(t,e,i){let n=0,r=0,o=0,a=0,s=0,l=0,d=0,p=0,h=0,g={dsh:{tasks:0,tokens:0,tokenShare:0},claude:{tasks:0,tokens:0,tokenShare:0},codex:{tasks:0,tokens:0,tokenShare:0}};for(let m of t)je(m)?n+=1:Re(m)?r+=1:(we(m)||Se(m))&&(o+=1),a+=m.tokens,s+=m.cachedTokens,l+=m.inputTokens,d+=m.toolCalls,p+=Math.round(m.elapsedSec*1e3),h+=m.netNewInput,(m.executor==="dsh"||m.executor==="claude"||m.executor==="codex")&&(g[m.executor].tasks+=1,g[m.executor].tokens+=m.tokens);for(let m of Object.keys(g))g[m].tokenShare=a>0?Math.round(g[m].tokens/a*1e3)/10:0;let f=a+e.tokens;return{tasksTotal:t.length,tasksCompleted:n,tasksRunning:r,tasksFailed:o,subagentTokensTotal:a,subagentCachedTokens:s,subagentCacheHitRate:l>0?Math.round(s/l*1e4)/100:0,subagentToolCalls:d,subagentWallMs:p,byExecutor:g,brainContextTokens:e.tokens,brainContextLimit:e.windowLimit,brainUsedPct:e.usedPct,offloadRatio:f>0?Math.round(a/f*1e3)/10:0,offloadRatioBasis:u("cockpit.savedBasisShare"),estimatedBrainTokensSaved:h,estimatedBrainTokensSavedBasis:u("cockpit.savedBasisNet"),pendingCompletionsCount:i,comparison:{main:e.mainSessionUsage.hasData?{...e.mainSessionUsage}:Ma(),subagents:{totalTokens:a,cachedTokens:s,uncachedInputTokens:Math.max(0,l-s),outputTokens:Math.max(0,a-l),cacheHitRate:l>0?Math.round(s/l*1e4)/100:null,jobCount:t.length,toolCalls:d,hasData:t.length>0&&a>0}}}}function Da(t,e,i,n){let r=Fa(e,i,n),o=$(c(t,"session_scorecard","sessionScorecard","scorecard"));if(Object.keys(o).length===0)return r;let a=$(c(o,"by_executor","byExecutor"));return{tasksTotal:Math.max(0,k(c(o,"tasks_total","tasksTotal"))??r.tasksTotal),tasksCompleted:Math.max(0,k(c(o,"tasks_completed","tasksCompleted"))??r.tasksCompleted),tasksRunning:Math.max(0,k(c(o,"tasks_running","tasksRunning"))??r.tasksRunning),tasksFailed:Math.max(0,k(c(o,"tasks_failed","tasksFailed"))??r.tasksFailed),subagentTokensTotal:k(c(o,"subagent_tokens_total","subagentTokensTotal"))??r.subagentTokensTotal,subagentCachedTokens:k(c(o,"subagent_cached_tokens","subagentCachedTokens"))??r.subagentCachedTokens,subagentCacheHitRate:se(c(o,"subagent_cache_hit_rate","subagentCacheHitRate"))??r.subagentCacheHitRate,subagentToolCalls:k(c(o,"subagent_tool_calls","subagentToolCalls"))??r.subagentToolCalls,subagentWallMs:k(c(o,"subagent_wall_ms","subagentWallMs"))??r.subagentWallMs,byExecutor:{dsh:Object.keys($(c(a,"dsh"))).length?mi(c(a,"dsh")):r.byExecutor.dsh,claude:Object.keys($(c(a,"claude"))).length?mi(c(a,"claude")):r.byExecutor.claude,codex:Object.keys($(c(a,"codex"))).length?mi(c(a,"codex")):r.byExecutor.codex},brainContextTokens:k(c(o,"brain_context_tokens","brainContextTokens"))??r.brainContextTokens,brainContextLimit:k(c(o,"brain_context_limit","brainContextLimit"))??r.brainContextLimit,brainUsedPct:Ie(c(o,"brain_used_pct","brainUsedPct"))??r.brainUsedPct,offloadRatio:Ie(c(o,"offload_ratio","offloadRatio"))??r.offloadRatio,offloadRatioBasis:T(c(o,"offload_ratio_basis","offloadRatioBasis"))||r.offloadRatioBasis,estimatedBrainTokensSaved:k(c(o,"estimated_brain_tokens_saved","estimatedBrainTokensSaved"))??r.estimatedBrainTokensSaved,estimatedBrainTokensSavedBasis:T(c(o,"estimated_brain_tokens_saved_basis","estimatedBrainTokensSavedBasis"))||r.estimatedBrainTokensSavedBasis,pendingCompletionsCount:k(c(o,"pending_completions_count","pendingCompletionsCount"))??n,comparison:(()=>{let s=$(c(o,"comparison"));return Object.keys(s).length===0?r.comparison:{main:Object.keys($(c(s,"main"))).length?fi(c(s,"main")):r.comparison.main,subagents:Object.keys($(c(s,"subagents"))).length?Ta(c(s,"subagents")):r.comparison.subagents}})()}}function tt(t){let e=$(t),i=$(c(e,"dashboard_state","dashboardState","dashboard","state","data")),n=Object.keys(i).length?{...i,...e}:e,r=ie(c(n,"jobs","tasks","workers")).map(ia).filter(N=>N!==null),o=T(c(n,"focus_batch_id","focusBatchId"),c($(c(n,"topology")),"batch_id","batchId"));for(let N of r)N.batchId||(N.batchId=o);let a=$(c(n,"priority_state","priorityState")),l=ui(c(n,"priority_state","priorityState"))??ui(c(a,"lifecycle","state","tone","level"))??ui(c(n,"lifecycle","status"))??oa(r),d=$(c(n,"topology","topology_state","topologyState")),p=ga(d.nodes,r,l),h=ua(p,r),g=h.nodes,f=ca(r,l),m=g.length>0?g:f.nodes,v=ie(d.edges),b;if(v.length){let N=new Set;b=[];for(let V of v){let Y=$(V),X=T(c(Y,"from","source","source_id","sourceId")),re=T(c(Y,"to","target","target_id","targetId"));if(!X||!re)continue;let oe=h.alias.get(X)??X,ne=h.alias.get(re)??re;if(oe===ne)continue;let fe=`${oe}\0${ne}`;if(N.has(fe))continue;N.add(fe);let W=q(c(Y,"tone","state")).toLowerCase(),pe=W==="pass"||W==="run"||W==="warn"||W==="fail"||W==="queued"||W==="verify"?W:m.find(le=>le.id===ne)?.tone??"queued";b.push({from:oe,to:ne,tone:pe})}}else g.length>0?b=da(m):b=f.edges;let C=c(n,"pulse","priority_pulse","priorityPulse"),x=$(C),w=Ia(l,r,m),y=w.text,_=w.tip,O=$(c(n,"context","context_breakdown","contextBreakdown")),L=Pa(O,n,r),P=Oa(n,r,L),S=ja(n,L),A=za(n),R=Math.max(0,k(c(n,"pending_completions_count","pendingCompletionsCount"))??A.length),E=Da(n,r,L,R),H=Ra(n,L),F=La(n,{lifecycle:l,activeSubagents:m.filter(N=>N.id!=="brain"&&N.tone==="run").length,usedPct:L.usedPct,warnPct:L.warnPct,ttlRisk:L.ttlRisk,pendingCount:R,attentionOpenCount:Math.max(k(c(n,"attention_open_count","attentionOpenCount"))??0,m.filter(N=>N.attention.active).length)}),z=Aa(c(n,"executors"),T(c(n,"default_executor","defaultExecutor"),H.defaultExecutor)),G=k(c(n,"attention_open_count","attentionOpenCount"))??m.filter(N=>N.attention.active).length,K=$(c(n,"active_project","activeProject","project")),j=T(c(K,"project_name","projectName"),c(n,"project_name","projectName"))||u("cockpit.currentProject"),U=$(c(n,"capabilities")),D=Object.keys(U).length>0,ee={dsh:D?B(c(U,"dsh")):!0,claude:D?B(c(U,"claude")):!0,codex:D?B(c(U,"codex")):!0,agentapi:D?B(c(U,"agentapi")):!0};return{lifecycle:l,pulseText:y,pulseTip:_,granularity:_n(c(n,"delegation_granularity","delegationGranularity","granularity")),projectName:j,progress:T(c(n,"progress"),Na(l,m)),capabilities:ee,nodes:m,edges:b,hotspot:Ha(x,r,m),context:L,ledger:P,usage:$a(n,O,r),degraded:B(c(n,"degraded","offline")),session:S,pendingCompletions:A,pendingCompletionsCount:R,scorecard:E,brain:F,settings:H,executors:z,attentionOpenCount:Math.max(0,G),projectRoot:T(c(n,"project_root","projectRoot"),L.activeProjectRoot)}}var Ql={system:u("cockpit.system"),tools:u("cockpit.tools"),mcp:u("cockpit.mcp"),rules:u("cockpit.rules"),history:u("cockpit.history")},ec=En.map(t=>({key:t.key,label:u(t.labelKey)}));function Ba(t){let e=Math.max(0,t?.main.totalTokens??0),i=Math.max(0,t?.subagents.totalTokens??0);return Math.max(e,i,1)}function wi(t,e){return!Number.isFinite(t)||t<=0||e<=0?0:Math.min(100,Math.max(0,t/e*100))}function Fn(t,e){let i=Math.max(0,t?.totalTokens??0),n=Math.min(i,Math.max(0,t?.cachedTokens??0)),r=Math.max(0,i-n);return{totalPct:wi(i,Math.max(1,e)),cachedSharePct:wi(n,i),netSharePct:wi(r,i),visible:i>0,cachedTokens:n,netTokens:r}}function Ga(t){if(!Number.isFinite(t)||t<=0)return"0";if(t>=1e6){let e=t/1e6;return`${e.toFixed(e>=10?0:1).replace(/\.0$/,"")}M`}if(t>=1e3){let e=t/1e3;return`${e.toFixed(e>=100?0:1).replace(/\.0$/,"")}k`}return String(Math.round(t))}function Ua(t){return t==null||!Number.isFinite(t)?u("scorecard.cacheHitNone"):u("scorecard.cacheHit",{pct:Math.round(t)})}function Ht(t,e,i){let n=Math.max(0,Math.round(t));return n===1?u(e):u(i,{n:Ui(n)})}function qa(t){return u("scorecard.meta",{subagents:Ht(t.jobCount,"scorecard.oneSubagent","scorecard.subagentCount"),tools:Ht(t.toolCalls,"scorecard.oneTool","scorecard.tools")})}function Wa(t,e){let i=Ht(t.calls,"scorecard.oneTurn","scorecard.turns");if(e.jobCount<=0)return u("scorecard.brainMetaNoSubagents",{turns:i});let n=Ht(e.jobCount,"scorecard.delegatedOne","scorecard.delegated");return u("scorecard.brainMeta",{turns:i,delegated:n})}function Va(t){let e=t.visible?t.totalPct:0,i=t.visible?`<span class="gi-dual-cached" style="width:${t.cachedSharePct.toFixed(3)}%"></span><span class="gi-dual-net" style="width:${t.netSharePct.toFixed(3)}%"></span>`:"";return`<span class="gi-dual-track" aria-hidden="true"><span class="gi-dual-bar${t.visible?"":" is-empty"}" role="img" style="width:${e.toFixed(3)}%">${i}</span></span>`}function Dn(t,e,i,n,r){return`<div class="gi-dual-row is-${t}" data-score-row="${t}" title="${u("scorecard.tip")}">
    <div class="gi-dual-head">
      <span class="gi-dual-identity">
        <span class="gi-dual-label">${u(t==="brain"?"scorecard.brain":"scorecard.subagents")}</span>
        <span class="gi-dual-value mono">${Ga(e)}</span>
      </span>
      <span class="gi-dual-cache mono">${Ua(i)}</span>
    </div>
    ${Va(n)}
    ${r?`<div class="gi-dual-meta mono">${r}</div>`:""}
  </div>`}function Bn(t){let e=Ba(t),i=Fn(t.main,e),n=Fn(t.subagents,e);return t.main.hasData||t.subagents.hasData||t.main.totalTokens>0||t.subagents.totalTokens>0?`<section class="gi-dual-scorecard" data-page-scorecard aria-label="${u("scorecard.label")}" data-scale-max="${e}">
    ${Dn("brain",t.main.totalTokens,t.main.cacheHitRate,i,Wa(t.main,t.subagents))}
    ${Dn("subagents",t.subagents.totalTokens,t.subagents.cacheHitRate,n,qa(t.subagents))}
  </section>`:`<section class="gi-dual-scorecard is-empty" data-page-scorecard aria-label="${u("scorecard.label")}">
      <span class="gi-dual-empty">${u("scorecard.empty")}</span>
    </section>`}function Gn(){let t={totalTokens:0,cachedTokens:0,uncachedInputTokens:0,outputTokens:0,cacheHitRate:null,calls:0,hasData:!1};return{tasksTotal:0,tasksCompleted:0,tasksRunning:0,tasksFailed:0,subagentTokensTotal:0,subagentCachedTokens:0,subagentCacheHitRate:0,subagentToolCalls:0,subagentWallMs:0,byExecutor:{dsh:{tasks:0,tokens:0,tokenShare:0},claude:{tasks:0,tokens:0,tokenShare:0},codex:{tasks:0,tokens:0,tokenShare:0}},brainContextTokens:0,brainContextLimit:512e3,brainUsedPct:0,offloadRatio:0,offloadRatioBasis:"",estimatedBrainTokensSaved:0,estimatedBrainTokensSavedBasis:"",pendingCompletionsCount:0,comparison:{main:{...t},subagents:{...t,jobCount:0,toolCalls:0}}}}function Ja(t){if(t==null||!Number.isFinite(t)||t<0)return"";let e=Math.max(0,Math.round(t));if(e>=3600){let i=Math.floor(e/3600),n=Math.floor(e%3600/60);return u("failure.duration.hour",{h:i,m:n})}return e>=60?u("failure.duration.min",{n:Math.floor(e/60)}):u("failure.duration.sec",{n:e})}var Ka={timed_out:"failure.timedOut",idle_timeout:"failure.idleTimeout",loop_guard:"failure.loopGuard",failed:"failure.failed",cancelled:"failure.cancelled"};function Ya(t){let e=t.failure_code;if(!e)return"";let i=Ka[e];if(!i)return"";let n=Ja(t.failure_duration_sec),r=u(i,{duration:n}),o=u(t.failure_touched_files?"failure.touchedFiles":"failure.noTouchedFiles");return u("failure.headline",{reason:r,touched:o})}function Nt(t,e="popover"){let i=t.failure_code;if(!i)return"";let n=Ya(t);if(!n)return"";let r=u(e==="graph"?"failure.graphHint":"failure.hint"),o=t.failure_detail?`<div class="gi-failure-detail">${M(t.failure_detail)}</div>`:"";return`<div class="gi-failure-banner is-${i}" data-failure-code="${i}" role="status">
    <div class="gi-failure-head"><span class="gi-failure-icon" aria-hidden="true">!</span><strong>${M(n)}</strong></div>
    <div class="gi-failure-hint">${M(r)}</div>
    ${o}
  </div>`}var Xa=16,Yn=68,Ti=58,Za=.72,Qa=Math.round(Ti*Za),it=14,zt=16,Si=4,es=26,ts=34,Un=30,is=8,qn=12,ns=34,rs=12;var os=24,as=22,ss=24,ls=28,Wn=38,cs=4,ds=380,Vn=7,jt=84,ps=/running|active|executing|working|in_progress|in-progress|started|dispatching|verifying|review/;function Mi(t){let e=(t.id||"").trim();if(e==="brain"||e==="agy")return"brain";if(!t.jobId){let o=(t.tone||"").trim().toLowerCase();return o==="pass"?"settled":o==="fail"||o==="warn"?"alert":"active"}let i=t.attention??{};if(i.active===!0)return"alert";if(i.resolved===!0)return"settled";let n=(t.status||"").trim().toLowerCase(),r=(t.tone||"").trim().toLowerCase();return/^(completed|succeeded|success|done|cancelled|canceled|skipped|archived)$/.test(n)||r==="pass"||r==="fail"?"settled":r==="warn"?"alert":r==="run"||r==="verify"||r==="queued"||ps.test(n)?"active":n?"settled":"active"}function Jn(t){return t==="brain"?Yn:t==="alert"?Qa:t==="bridge"?zt:t==="settled"?it:Ti}function _i(t){let e=new Map(t.map(g=>[g.id,g])),i=[],n=[],r=[];for(let g of t){let f=(g.id||"").trim();if(f==="brain"||f==="agy")continue;let m=Mi(g);m==="settled"?r.push({id:g.id,tier:"settled"}):m==="alert"?n.push({id:g.id,tier:"alert",dependsOn:g.dependsOn??[]}):i.push({id:g.id,tier:"active",dependsOn:g.dependsOn??[]})}let o=new Set,a=[...i,...n].map(g=>g.id);for(;a.length>0;){let g=a.shift(),f=e.get(g);for(let m of f?.dependsOn??[])m===g||o.has(m)||(o.add(m),a.push(m))}let s=r.filter(g=>o.has(g.id)).map(g=>({id:g.id,tier:"bridge",dependsOn:e.get(g.id)?.dependsOn??[]})),l=r.filter(g=>!o.has(g.id)),d=new Set(s.map(g=>g.id)),p=new Map,h=(g,f)=>{let m=p.get(g);if(m!==void 0)return m;if(f.has(g))return 0;f.add(g);let v=0;for(let b of e.get(g)?.dependsOn??[])d.has(b)&&(v=Math.max(v,h(b,f)+1));return f.delete(g),p.set(g,v),v};for(let g of s)g.layer=h(g.id,new Set);return s.sort((g,f)=>(g.layer??0)-(f.layer??0)),{active:i,alerts:n,bridges:s,settled:l}}function Ci(t,e,i,n,r=0,o=i/2){let a=Math.max(i/2,o);return{left:t-a-n,right:t+a+n,top:e-i/2-n,bottom:e+i/2+n+r}}function gs(t){return Number.isFinite(t)&&t>0?t:360}function Kn(t){return t.tier==="bridge"?0:t.tier==="active"?1:2}function us(t){let e=new Map,i=[];for(let d of t)e.has(d.id)||(e.set(d.id,d),i.push(d.id));let n=new Map(i.map((d,p)=>[d,p])),r=new Map(i.map(d=>[d,[]])),o=new Map(i.map(d=>[d,0])),a=new Map(i.map(d=>[d,0]));for(let d of i){let p=new Set;for(let h of e.get(d)?.dependsOn??[])h===d||!e.has(h)||p.has(h)||(p.add(h),r.get(h)?.push(d),o.set(d,(o.get(d)??0)+1))}let s=(d,p)=>{if(p===null)return!0;let h=Kn(e.get(d)),g=Kn(e.get(p));return h!==g?h<g:(n.get(d)??0)<(n.get(p)??0)},l=new Set(i);for(;l.size>0;){let d=null;for(let h of i)!l.has(h)||(o.get(h)??0)!==0||s(h,d)&&(d=h);if(d===null)for(let h of i)l.has(h)&&s(h,d)&&(d=h);if(d===null)break;l.delete(d);let p=a.get(d)??0;for(let h of r.get(d)??[])l.has(h)&&(a.set(h,Math.max(a.get(h)??0,p+1)),o.set(h,(o.get(h)??0)-1))}return a}function Xn(t){let e=gs(t.width),i=Xa,n=[],r=[],o=i;if(t.brain){let R=Yn,E=Vn,H=e/2,F=i+E+R/2;r.push({id:t.brain.id,tier:"brain",x:H,y:F,size:R,halo:E,bounds:Ci(H,F,R,E,Wn)}),o=F+R/2+E+Wn}let a=t.active??[],s=t.alerts??[],l=t.bridges??[],d=Vn,p=[...l,...a,...s],h=o;if(p.length>0){let R=new Map(p.map(D=>[D.id,D])),E=us(p),H=new Map;for(let D of p){let ee=E.get(D.id)??0,N=H.get(ee)??[];N.push(D),H.set(ee,N)}let z=[...H.keys()].sort((D,ee)=>D-ee).map(D=>{let ee=H.get(D)??[],N=0,V=0,Y=0;for(let ne of ee){let fe=Jn(ne.tier),W=ne.tier==="bridge"?Si:d,pe=ne.tier==="bridge"?0:ne.tier==="alert"?30:32;N=Math.max(N,fe/2+W),V=Math.max(V,fe/2+W+pe),Y=Math.max(Y,ne.tier==="bridge"?fe/2+W:jt/2+d)}let re=ee.some(ne=>ne.tier!=="bridge")?Math.max(jt+8,Ti+ss):Math.max(es,zt+Si*2+4),oe=Math.max(0,e-2*(i+Y));return{depth:D,items:ee,topOffset:N,bottomOffset:V,halfWidth:Y,minSpacing:re,capacity:Math.max(1,Math.floor(oe/re)+1)}}),G=z[0],K=G.items.some(D=>D.tier!=="bridge"),j=o+(K?ls:is)+G.topOffset,U=new Map;z.forEach((D,ee)=>{let N=D.items.map((W,pe)=>{let le=(W.dependsOn??[]).filter(ae=>ae!==W.id&&R.has(ae)).map(ae=>U.get(ae)).filter(ae=>ae!==void 0);return{item:W,order:pe,barycenter:le.length>0?le.reduce((ae,zi)=>ae+zi,0)/le.length:null}});N.sort((W,pe)=>{let le=W.barycenter??e/2,ae=pe.barycenter??e/2;return le!==ae?le-ae:W.order-pe.order});let V=[];for(let W=0;W<N.length;W+=D.capacity)V.push(N.slice(W,W+D.capacity));let Y=D.items.some(W=>W.tier!=="bridge"),X=Y?D.bottomOffset+D.topOffset+qn:Un,re=i+D.halfWidth,oe=e-i-D.halfWidth,ne=Math.max(0,oe-re);V.forEach((W,pe)=>{let le=j+pe*X,ae=[];if(W.every(Z=>Z.barycenter===null)){let Z=Y?jt+16:ts,te=W.length>1?Math.min(Z,ne/(W.length-1)):0,ce=te*(W.length-1),be=Math.max(re,Math.min(oe-ce,(e-ce)/2));W.forEach((Wt,Vt)=>ae.push(be+Vt*te))}else{let Z=W.map(te=>Math.max(re,Math.min(oe,te.barycenter??e/2)));for(let te=1;te<Z.length;te+=1)Z[te]=Math.max(Z[te],Z[te-1]+D.minSpacing);if(Z[Z.length-1]>oe){Z[Z.length-1]=oe;for(let te=Z.length-2;te>=0;te-=1)Z[te]=Math.min(Z[te],Z[te+1]-D.minSpacing)}if(Z[0]<re-1e-9){let te=(Z.length-1)*D.minSpacing,ce=Math.max(re,Math.min(oe-te,(e-te)/2));for(let be=0;be<Z.length;be+=1)Z[be]=ce+be*D.minSpacing}ae.push(...Z)}W.forEach((Z,te)=>{let ce=Z.item,be=Jn(ce.tier),Wt=ce.tier==="bridge"?Si:d,Vt=ce.tier==="bridge"?0:ce.tier==="alert"?30:32,_r=ce.tier==="bridge"?be/2:jt/2,Jt=ae[te];U.set(ce.id,Jt);let Fi={id:ce.id,tier:ce.tier,x:Jt,y:le,size:be,halo:Wt,bounds:Ci(Jt,le,be,Wt,Vt,_r)};r.push(Fi),h=Math.max(h,Fi.bounds.bottom)})});let fe=z[ee+1];if(fe){let W=fe.items.some(le=>le.tier!=="bridge"),pe=!Y&&!W?Un:D.bottomOffset+fe.topOffset+qn;j+=(V.length-1)*X+pe}})}let g=t.settled??[],f=g.length>0,m=h+(f?15:0),v=f?m+os:h,b=Math.max(0,e-i*2-8),C=Math.max(1,Math.min(rs,Math.floor(b/(it+8)))),x=Math.min(30,b/C),w=x*C,y=(e-w)/2,_=v,O=(R,E)=>{let H=Math.floor(E/C),F=E%C,z=y+x*(F+.5),G=v+it/2+H*as,K=4,j={id:R.id,tier:"settled",x:z,y:G,size:it,halo:K,bounds:Ci(z,G,it,K)};r.push(j),n.push(j),_=Math.max(_,G+it/2+K)};g.forEach(O);let L=Math.ceil(g.length/C),P=[],S=null,A=Math.max(ds,Math.ceil((f?_:h)+i));if(f){let R=Math.max(0,A-i-_);if(R>0){m+=R,v+=R,_+=R;for(let E of r)E.tier==="settled"&&(E.y+=R,E.bounds={...E.bounds,top:E.bounds.top+R,bottom:E.bounds.bottom+R})}}return{width:e,height:A,margin:i,primaryBottom:h,settledHeaderY:m,settledTop:v,settledBottom:_,gemRows:L,gemColumns:C,nodes:r,overflow:P,cluster:S,maxGems:g.length,safe:{left:i,right:e-i,top:i,bottom:A-i}}}function hs(t){return t==="active"||t==="alert"||t==="bridge"}function ms(t,e){return hs(e)?t==="active"||t==="alert"?e==="bridge"?"lineage":"primary":t==="bridge"?"lineage":t==="settled"?e==="bridge"?null:"lineage":null:null}function Zn(t,e){let i=new Map(e.nodes.map(o=>[o.id,o])),n=[],r=new Set;for(let o of t){let a=i.get(o.id);if(a)for(let s of o.dependsOn??[]){let l=i.get(s);if(!l||l.id===a.id)continue;let d=ms(l.tier,a.tier);if(!d)continue;let p=`${l.id}\0${a.id}`;r.has(p)||(r.add(p),n.push({from:l.id,to:a.id,kind:d}))}}return n}function Qn(t,e=cs){return t.bounds.bottom+Math.max(0,e)}function fs(t,e){return t<e?"down":"up"}function er(t,e,i=!1){if(fs(t.y,e.y)==="down"){let l=t.y+t.size/2+(t.tier==="bridge"?4:ns),d=e.y-e.size/2-4,p=l;if(d<=p){let g=(p+d)/2;p=g-.5,d=g+.5}let h=(p+d)/2;return`M${t.x.toFixed(1)},${p.toFixed(1)} C${t.x.toFixed(1)},${h.toFixed(1)} ${e.x.toFixed(1)},${h.toFixed(1)} ${e.x.toFixed(1)},${d.toFixed(1)}`}let r=t.y-t.size/2-3,o=e.y+e.size/2+4,a=r;if(o>=a){let l=(a+o)/2;a=l+.5,o=l-.5}let s=(a+o)/2;return`M${t.x.toFixed(1)},${a.toFixed(1)} C${t.x.toFixed(1)},${s.toFixed(1)} ${e.x.toFixed(1)},${s.toFixed(1)} ${e.x.toFixed(1)},${o.toFixed(1)}`}function tr(t,e){let i=new Map(t.map(s=>[s.id,s]));if(!i.has(e))return new Set;let n=new Map,r=(s,l)=>{if(s===l||!i.has(s)||!i.has(l))return;let d=n.get(s)??new Set;d.add(l),n.set(s,d);let p=n.get(l)??new Set;p.add(s),n.set(l,p)};for(let s of t)for(let l of s.dependsOn??[])r(s.id,l);let o=new Set([e]),a=[e];for(;a.length>0;){let s=a.shift();for(let l of n.get(s)??[])o.has(l)||(o.add(l),a.push(l))}return o}var bs=150,vs=2e3,xs=.35,ks=90,ys=1e5;function I(t){return M(t)}function Ri(t){let e=Math.max(0,Math.floor(t)),i=Math.floor(e/3600),n=Math.floor(e%3600/60),r=e%60,o=String(n).padStart(2,"0"),a=String(r).padStart(2,"0");return i>0?`${i}:${o}:${a}`:`${o}:${a}`}function ws(t,e=7,i=12){let n=t.split(" \xB7 ").slice(-1)[0]?.trim()||t.trim();if(!n)return u("common.unknown");let o=/[\u3400-\u9fff]/.test(n)?e:i,a=Array.from(n);return a.length<=o?n:`${a.slice(0,Math.max(1,o-1)).join("").trimEnd()}\u2026`}function nr(t,e={}){if(t.length===0)return"";let i=t.length>1&&e.expanded===!0,n=e.busy??new Set,r=n.size>0?" disabled":"",o=h=>h.title.trim()||u("pending.untitled"),a=t[0],s=t.length===1?u("pending.item"):u("pending.summary",{n:t.length}),l='<span class="gi-star-pending-pulse" aria-hidden="true">\u{1F514}</span>',d;if(t.length===1)d=`<div class="gi-star-pending-single" data-star-pending-single>
      <div class="gi-star-pending-single-head">
        ${l}
        <span class="gi-star-pending-title" title="${I(s)}">${I(s)}</span>
        <button class="gi-star-pending-dismiss" type="button" data-pending-act="dismiss" data-pending-id="${I(a.id)}" aria-label="${I(u("pending.dismissItem"))}" title="${I(u("pending.dismissItem"))}"${r}>${n.has(`${a.id}:dismiss`)?"\u2026":"\xD7"}</button>
      </div>
      <div class="gi-star-pending-single-body">
        <span class="gi-star-pending-name" title="${I(o(a))}">${I(o(a))}</span>
        <button class="gi-btn is-primary gi-star-pending-report" type="button" data-pending-act="report" data-pending-id="${I(a.id)}"${r}>${I(n.has(`${a.id}:report`)?"\u2026":u("pending.report"))}</button>
      </div>
    </div>`;else{let h=`<span class="gi-star-pending-copy"><span class="gi-star-pending-title">${I(s)}</span></span>`;d=`<div class="gi-star-pending-bar"><button class="gi-star-pending-summary" type="button" data-pending-toggle aria-expanded="${i}" aria-label="${I(i?u("pending.collapse"):u("pending.expand"))}" title="${I(i?u("pending.collapse"):u("pending.expand"))}">${l}${h}<span class="gi-star-pending-chevron" aria-hidden="true">${i?"\u25B4":"\u25BE"}</span></button></div>`}let p="";return i&&(p=`<div class="gi-star-pending-list" role="list">${t.map(g=>`<div class="gi-star-pending-item" role="listitem">
            <span class="gi-star-pending-item-title" title="${I(o(g))}">${I(o(g))}</span>
            <span class="gi-star-pending-item-actions">
              <button class="gi-btn quiet" type="button" data-pending-act="report" data-pending-id="${I(g.id)}"${r}>${I(n.has(`${g.id}:report`)?"\u2026":u("pending.reportShort"))}</button>
              <button class="gi-star-pending-dismiss" type="button" data-pending-act="dismiss" data-pending-id="${I(g.id)}" aria-label="${I(u("pending.dismissItem"))}" title="${I(u("pending.dismissItem"))}"${r}>${n.has(`${g.id}:dismiss`)?"\u2026":"\xD7"}</button>
            </span>
          </div>`).join("")}</div>
      <div class="gi-star-pending-foot">
        <button class="gi-btn quiet" type="button" data-pending-act="report" data-pending-all="1"${r}>${I(n.has("all:report")?"\u2026":u("pending.reportAll"))}</button>
        <button class="gi-btn quiet" type="button" data-pending-act="dismiss" data-pending-all="1"${r}>${I(n.has("all:dismiss")?"\u2026":u("pending.dismissAll"))}</button>
      </div>`),`<div class="gi-star-pending${n.size>0?" is-busy":""}${t.length===1?" is-single":" is-multi"}" data-star-pending-card role="region" aria-label="${I(u("pending.title"))}" aria-busy="${n.size>0}" aria-live="polite">
    ${d}
    ${p}
  </div>`}var Ss=/running|active|executing|working|in_progress|in-progress|started|dispatching|verifying/;function Ei(t){return t.tone==="run"||t.tone==="verify"||Ss.test(t.status)}function ht(t){return!Number.isFinite(t)||t<=0?"0":t>=1e6?`${(t/1e6).toFixed(t>=1e7?0:1)}M`:t>=1e3?`${(t/1e3).toFixed(t>=1e5?0:1)}k`:String(Math.round(t))}function Cs(t){return t===null?"--":`${Math.round(t)}%`}function qe(t){let e=t.attention;if(e.active)return e.code==="stalled"?u("status.attention"):u("status.attention");if(e.resolved)return e.resolvedBy==="superseded"?u("status.superseded"):e.resolvedBy==="dismissed"?u("status.archived"):e.resolvedBy==="retry"?u("status.retry"):e.resolvedBy==="downstream"?u("status.downstream"):u("status.resolved");if(t.review?.status==="approved")return t.review.crossReviewed?u("status.crossApproved"):u("status.approved");if(t.review?.status==="rejected")return t.review.crossReviewed?u("status.crossRejected"):u("status.changesRequested");if(t.review?.status==="pending")return u("status.pendingReview");if(t.tone==="run")return u("status.running");if(t.tone==="verify")return u("status.verifying");if(t.tone==="queued")return u("status.queued");if(t.tone==="pass")return u("status.succeeded");if(t.tone==="fail")return u("status.failed");if(t.tone==="warn")return u("status.attention");let i=t.status.toLowerCase();return/cancel/.test(i)?u("status.cancelled"):/fail|error/.test(i)?u("status.failed"):/done|complete|success/.test(i)?u("status.succeeded"):t.status||u("common.unknown")}function Ts(t){switch(t){case"anthropic":return"var(--gi-terracotta, #d97757)";case"openai":return"var(--gi-emerald, #10b981)";case"deepseek":return"var(--gi-sky, #38bdf8)";case"google":return"var(--gi-accent, #60a5fa)";default:return"var(--gi-ink-faint, #94a3b8)"}}function ir(t){return t==="fail"?"fail":t==="warn"?"warn":t==="pass"?"pass":t==="queued"?"queued":t==="verify"?"verify":"run"}function Li(){return{id:"brain",title:u("graph.brainTitle"),subtitle:"AGY",vendor:"agy",provider:"google",model:"gemini",orbState:"queued",tone:"queued",pill:u("status.queued"),col:0,row:0,jobId:"",status:"idle",gateStatus:"missing",diffStat:"",elapsedSec:0,tokens:0,cacheHit:null,attemptCount:1,attempts:[],activity:"",note:"",gates:[],review:null,files:[],logTail:[],summary:"",effectiveCwd:"",projectRoot:"",attention:{active:!1,code:"",sourceJobId:"",resolved:!1,resolvedBy:"",resolvedByJobId:"",resolvedAt:null},dependsOn:[],createdAt:null,startedAt:null,endedAt:null,batchId:"",finishedAt:null,failure_code:null,failure_duration_sec:null,failure_touched_files:!1,failure_detail:null}}function Ms(t){let e=new Set;for(let i of t)i.id&&e.add(i.id),i.jobId&&e.add(i.jobId);return e}var Ft=class{root;onOpenFull;compact;onReportPending;onDismissPending;onNotify;pendingCompletionsOption;canvasEl;svg;primaryEl;settledEl;gemsEl;settledLabel;settledHint;emptyEl;pendingEl;brainButton;brainCanvas;brainArc;brainBadge;brainTtl;popover;state=null;layout=null;nodeRefs=new Map;gemRefs=new Map;pendingJobIds=new Set;pendingSignature="";pendingOpen=!1;pendingBusy=new Set;tiers=new Map;stageTiers=new Map;justSettled=new Set;hoverId=null;hoverHighlightId=null;hoverRelated=new Set;hoverTimer;closeTimer;haloTimers=new Map;timerInterval;timerAnchor=0;frame=0;layoutFrame=0;disposed=!1;measuredWidth=0;lastLayoutWidth=0;resizeObserver=null;onWindowResize=()=>{this.observeWidth()};onKey=e=>{if(e.key==="Escape"&&this.pendingOpen){e.preventDefault(),this.pendingOpen=!1,this.syncPendingHud();return}e.key==="Escape"&&this.hoverId&&(e.preventDefault(),this.closePopover())};onStarClick=e=>this.onCanvasClick(e);onPendingClick=e=>{this.handlePendingClick(e)};onStarHoverIn=e=>this.onHoverIn(e);onStarHoverOut=e=>this.onHoverOut(e);onPopoverEnter=()=>this.cancelClose();onPopoverLeave=()=>this.scheduleClose();onCanvasBlankClick=e=>this.onBlankClick(e);onCanvasKeyDown=e=>{this.handleKey(e)};onRootOpenFullClick=e=>{e.target instanceof HTMLElement&&e.target.closest("[data-star-open-full]")&&this.onOpenFull?.()};constructor(e,i={}){this.root=e,this.onOpenFull=i.onOpenFull,this.compact=!!i.compact,this.onReportPending=i.onReportPending,this.onDismissPending=i.onDismissPending,this.onNotify=i.onNotify,this.pendingCompletionsOption=i.pendingCompletions,e.classList.add("gi-star-map"),this.compact&&e.classList.add("is-compact"),e.innerHTML=`
      <div class="gi-star" data-star>
        <div class="gi-star-canvas" data-star-canvas tabindex="0" role="group" aria-label="${I(u("view.starMapShort"))}">
          <svg class="gi-star-svg" aria-hidden="true"></svg>
          <div class="gi-star-primary" data-star-primary></div>
          <div class="gi-star-settled" data-star-settled hidden>
            <button class="gi-star-settled-bar" type="button" data-star-settled-open aria-label="${I(u("star.openGraph"))}">
              <span class="gi-star-settled-label" data-star-settled-label>${I(u("star.settled"))}</span>
              <span class="gi-star-settled-hint" data-star-settled-hint>${I(u("star.openGraph"))}</span>
            </button>
            <div class="gi-star-gems" data-star-gems></div>
          </div>
          <div class="gi-star-empty" data-star-empty hidden>
            <span>${I(u("star.empty"))}</span>
            <button class="gi-btn quiet" type="button" data-star-open-full>${I(u("view.graph"))}</button>
          </div>
        </div>
        <div class="gi-star-pending-host" data-star-pending hidden></div>
        <div class="gi-star-popover" data-star-popover hidden role="dialog"></div>
      </div>`,this.canvasEl=e.querySelector("[data-star-canvas]"),this.svg=e.querySelector(".gi-star-svg"),this.primaryEl=e.querySelector("[data-star-primary]"),this.settledEl=e.querySelector("[data-star-settled]"),this.gemsEl=e.querySelector("[data-star-gems]"),this.settledLabel=e.querySelector("[data-star-settled-label]"),this.settledHint=e.querySelector("[data-star-settled-hint]"),this.emptyEl=e.querySelector("[data-star-empty]"),this.pendingEl=e.querySelector("[data-star-pending]"),this.popover=e.querySelector("[data-star-popover]");let n=document.createElement("button");n.type="button",n.className="gi-star-brain",n.dataset.starNode="brain",n.setAttribute("aria-label",u("context.arc")),n.innerHTML=`
      <span class="gi-star-brain-ring" aria-hidden="true">
        <svg viewBox="0 0 68 68" class="gi-context-arc-svg">
          <circle class="gi-context-arc-track" cx="34" cy="34" r="31"></circle>
          <circle class="gi-context-arc" data-brain-arc cx="34" cy="34" r="31"></circle>
        </svg>
        <canvas class="gi-star-brain-canvas" width="58" height="58" data-orb data-brain-orb data-orb-state="queued" data-orb-vendor="agy" data-orb-brain-state="idle" data-orb-size="58"></canvas>
      </span>
      <span class="gi-context-badge mono" data-context-badge>0% \xB7 0</span>
      <span class="gi-context-ttl" data-context-ttl hidden></span>`,this.primaryEl.appendChild(n),this.brainButton=n,this.brainCanvas=n.querySelector("[data-brain-orb]"),this.brainArc=n.querySelector("[data-brain-arc]"),this.brainBadge=n.querySelector("[data-context-badge]"),this.brainTtl=n.querySelector("[data-context-ttl]"),this.primaryEl.addEventListener("click",this.onStarClick),this.settledEl.addEventListener("click",this.onStarClick),this.primaryEl.addEventListener("mouseover",this.onStarHoverIn),this.settledEl.addEventListener("mouseover",this.onStarHoverIn),this.primaryEl.addEventListener("mouseout",this.onStarHoverOut),this.settledEl.addEventListener("mouseout",this.onStarHoverOut),this.primaryEl.addEventListener("focusin",this.onStarHoverIn),this.settledEl.addEventListener("focusin",this.onStarHoverIn),this.primaryEl.addEventListener("focusout",this.onStarHoverOut),this.settledEl.addEventListener("focusout",this.onStarHoverOut),this.popover.addEventListener("mouseenter",this.onPopoverEnter),this.popover.addEventListener("mouseleave",this.onPopoverLeave),this.canvasEl.addEventListener("click",this.onCanvasBlankClick),this.canvasEl.addEventListener("keydown",this.onCanvasKeyDown),this.root.addEventListener("keydown",this.onKey),document.addEventListener("keydown",this.onKey),this.root.addEventListener("click",this.onRootOpenFullClick),this.root.addEventListener("click",this.onPendingClick),Ze(n),Mt(this.brainCanvas,{orbState:"queued",vendor:"agy",brainState:"idle"}),typeof ResizeObserver=="function"&&(this.resizeObserver=new ResizeObserver(r=>{let o=r[0]?.contentRect?.width;this.observeWidth(o)}),this.resizeObserver.observe(this.canvasEl)),window.addEventListener("resize",this.onWindowResize)}dispose(){this.disposed=!0,this.hoverTimer!==void 0&&(window.clearTimeout(this.hoverTimer),this.hoverTimer=void 0),this.closeTimer!==void 0&&(window.clearTimeout(this.closeTimer),this.closeTimer=void 0),this.timerInterval!==void 0&&(window.clearInterval(this.timerInterval),this.timerInterval=void 0);for(let e of this.haloTimers.values())window.clearTimeout(e);this.haloTimers.clear(),this.frame!==0&&(window.cancelAnimationFrame(this.frame),this.frame=0),this.layoutFrame!==0&&(window.cancelAnimationFrame(this.layoutFrame),this.layoutFrame=0),this.resizeObserver?.disconnect(),window.removeEventListener("resize",this.onWindowResize),this.root.removeEventListener("keydown",this.onKey),document.removeEventListener("keydown",this.onKey),this.primaryEl.removeEventListener("click",this.onStarClick),this.settledEl.removeEventListener("click",this.onStarClick),this.primaryEl.removeEventListener("mouseover",this.onStarHoverIn),this.settledEl.removeEventListener("mouseover",this.onStarHoverIn),this.primaryEl.removeEventListener("mouseout",this.onStarHoverOut),this.settledEl.removeEventListener("mouseout",this.onStarHoverOut),this.primaryEl.removeEventListener("focusin",this.onStarHoverIn),this.settledEl.removeEventListener("focusin",this.onStarHoverIn),this.primaryEl.removeEventListener("focusout",this.onStarHoverOut),this.settledEl.removeEventListener("focusout",this.onStarHoverOut),this.popover.removeEventListener("mouseenter",this.onPopoverEnter),this.popover.removeEventListener("mouseleave",this.onPopoverLeave),this.canvasEl.removeEventListener("click",this.onCanvasBlankClick),this.canvasEl.removeEventListener("keydown",this.onCanvasKeyDown),this.root.removeEventListener("click",this.onRootOpenFullClick),this.root.removeEventListener("click",this.onPendingClick)}update(e){if(this.disposed)return;this.state=e.pendingCompletions.length===0&&this.pendingCompletionsOption?.length?{...e,pendingCompletions:[...this.pendingCompletionsOption]}:e;let i=this.activeNodes(e.nodes),n=i.find(m=>m.id==="brain")??Li(),r=_i(i),o=new Set(r.active.map(m=>m.id)),a=new Set(r.alerts.map(m=>m.id)),s=new Set(r.bridges.map(m=>m.id)),l=new Set(r.settled.map(m=>m.id)),d=i.filter(m=>o.has(m.id)),p=i.filter(m=>a.has(m.id)),h=i.filter(m=>s.has(m.id)),g=i.filter(m=>l.has(m.id)).sort((m,v)=>{let b=(v.finishedAt??0)-(m.finishedAt??0);return b!==0?b:v.elapsedSec-m.elapsedSec});this.stageTiers.clear();for(let m of s)this.stageTiers.set(m,"bridge");this.syncBrain(n,e.context,e.brain.state),this.markTransitions([...d,...p,...h,...g]),this.syncPrimaryNodes([...d,...p,...h]),this.syncGems(g),this.pendingJobIds=Ms(this.state.pendingCompletions),this.applyPendingHighlights(),this.syncPendingHud(),this.updateContextBadge(e.context),this.layoutCanvas(e,n,d,p,r.bridges,g),this.emptyEl.hidden=e.nodes.length>0;let f=`<span>${I(u("star.empty"))}</span><button class="gi-btn quiet" type="button" data-star-open-full>${I(u("view.graph"))}</button>`;this.emptyEl.innerHTML!==f&&(this.emptyEl.innerHTML=f),this.settledEl.hidden=g.length===0,this.settledLabel.textContent=g.length>0?u("star.settledCount",{n:g.length}):u("star.settled"),this.settledHint.textContent=u("star.openGraph"),this.syncTimers(d),this.hoverId&&this.renderPopover(this.hoverId),this.timerAnchor=Date.now()}tierOf(e){let i=this.stageTiers.get(e.id);return i||Mi(e)}activeNodes(e){return e.some(i=>i.id==="brain")?e:[Li(),...e]}nodeById(e){return!e||!this.state?null:this.activeNodes(this.state.nodes).find(i=>i.id===e)??null}syncBrain(e,i,n){let r=St(n),o=n==="working"?e.tone==="run"?"executing":"thinking":n==="warning"?"slow_warn":n==="error"?"failed":"queued";this.brainButton.dataset.brainState=r.state,this.brainButton.style.setProperty("--brain-hue",r.hue),this.brainButton.style.setProperty("--brain-accent",r.accent),this.brainButton.style.setProperty("--brain-glow",r.glow),this.brainButton.style.setProperty("--brain-arc",r.arc),Mt(this.brainCanvas,{orbState:o,vendor:e.vendor,modelProvider:e.model||e.provider,brainState:r.state});let a=Math.max(0,Math.min(100,i.usedPct)),s=2*Math.PI*31;this.brainArc.style.strokeDasharray=`${s*a/100} ${s}`;let l=a>=i.criticalPct?"critical":a>=i.warnPct?"warn":"calm";this.brainButton.dataset.contextTone=l,this.brainButton.title=`${u("context.arc")} \xB7 ${Math.round(a)}%`,this.brainButton.setAttribute("aria-label",u("context.arc")),this.brainButton.dataset.starNode="brain"}updateContextBadge(e){let i=Math.max(0,Math.min(100,Math.round(e.usedPct)));this.brainBadge.textContent=u("context.badge",{pct:i,tokens:ht(e.totalUsedTokens||e.tokens)});let n=(e.totalUsedTokens||e.tokens)>=ys,r=Math.min(ks,e.ttlWindowSec*xs),o=e.ttlRisk||e.ttlWarningEnabled&&n&&e.ttlRemainingSec<=r;if(this.brainTtl.hidden=!(e.ttlWarningEnabled&&o),!this.brainTtl.hidden){let a=Math.max(0,Math.round(e.ttlRemainingSec/60));this.brainTtl.textContent=u("context.ttlPill",{n:a})}}primaryNodeMarkup(e,i){let n=i==="bridge",r=n?zt:i==="alert"?42:58,o=pi({state:n?"completed":e.orbState??"queued",vendor:e.vendor,provider:e.provider,size:r,key:`star:${e.id}`});return n?`${o}<span class="gi-star-bridge-ring" aria-hidden="true"></span><span class="gi-star-bridge-glow" aria-hidden="true"></span>`:`${o}<span class="gi-star-model" data-star-model hidden></span><span class="gi-star-caption"><span class="gi-star-title" data-star-title></span><span class="gi-star-timer mono" data-star-timer hidden></span></span>`}syncPrimaryNodes(e){let i=new Set(e.map(n=>n.id));for(let[n,r]of this.nodeRefs)i.has(n)||(r.button.remove(),this.nodeRefs.delete(n));for(let n of e){let r=this.tierOf(n),o=r==="bridge",a=o?"bridge":r,s=[n.tone,n.orbState,n.vendor,n.provider,n.model,n.title,n.attention.active?"a":"",n.attention.resolvedBy,String(n.attemptCount)].join("|"),l=this.nodeRefs.get(n.id);if(!l){let d=document.createElement("button");d.type="button",d.className="gi-star-node",d.dataset.starNode=n.id,this.primaryEl.appendChild(d),l={button:d,canvas:d,badge:d,title:d,timer:d,signature:""},this.nodeRefs.set(n.id,l)}l.button.dataset.variant!==a&&(l.button.dataset.variant=a,l.button.innerHTML=this.primaryNodeMarkup(n,r),l.canvas=l.button.querySelector("canvas[data-orb]"),l.badge=l.button.querySelector("[data-star-model]")??l.button,l.title=l.button.querySelector("[data-star-title]")??l.button,l.timer=l.button.querySelector("[data-star-timer]")??l.button,l.signature="",Ze(l.button)),l.button.dataset.tier=r,l.button.dataset.tone=ir(n.tone),l.button.classList.toggle("is-alert",r==="alert"),l.button.classList.toggle("is-active",r==="active"),l.button.classList.toggle("is-bridge",o),l.button.classList.toggle("just-settled",this.justSettled.has(n.id)),o?l.button.title=`${n.title} \xB7 ${qe(n)}`:(l.button.removeAttribute("title"),l.title.textContent=ws(n.title),l.title.title=n.title,l.timer.hidden=!n.jobId,l.timer.textContent=Ri(n.elapsedSec),l.badge.innerHTML=bn(n.provider),l.badge.hidden=!1,l.badge.title=`${$e(n.provider)}${n.model?` \xB7 ${n.model}`:""}`),l.button.setAttribute("aria-label",o?`${n.title} \xB7 ${qe(n)} \xB7 ${u("popover.dependsOn")}`:`${n.title} \xB7 ${qe(n)} \xB7 ${n.subtitle||$e(n.provider)}`),l.signature!==s&&(l.signature=s,Mt(l.canvas,{orbState:o?"completed":n.orbState,vendor:n.vendor,modelProvider:n.model||n.provider}))}}syncGems(e){this.settledEl.hidden=e.length===0;let i=new Set(e.map(n=>n.id));for(let[n,r]of this.gemRefs)i.has(n)||(r.remove(),this.gemRefs.delete(n));for(let n of e){let r=this.gemRefs.get(n.id);r||(r=document.createElement("button"),r.type="button",r.className="gi-star-gem",r.dataset.starNode=n.id,r.innerHTML=`${pi({state:"completed",vendor:n.vendor,provider:n.provider,size:14,key:`gem:${n.id}`})}<span class="gi-star-gem-glow" aria-hidden="true"></span>`,this.gemsEl.appendChild(r),this.gemRefs.set(n.id,r),Ze(r));let o=n.attention.resolved===!0&&(n.attention.code==="failed"||n.attention.resolvedBy==="superseded"||n.tone==="fail"||/fail|error|cancel/.test((n.status||"").toLowerCase()));r.dataset.provider=n.provider,r.dataset.resolvedBy=n.attention.resolvedBy||"",r.dataset.resolvedFailure=o?"1":"0",r.classList.toggle("is-resolved-failure",o),r.classList.toggle("just-settled",this.justSettled.has(n.id)),r.style.setProperty("--gem-color",o?"#b45a5a":Ts(n.provider)),r.title=`${n.title} \xB7 ${qe(n)}`,r.setAttribute("aria-label",`${n.title} \xB7 ${qe(n)}`)}}nodeNeedsPending(e){return this.pendingJobIds.has(e.id)||this.pendingJobIds.has(e.jobId)?!0:e.attempts.some(i=>this.pendingJobIds.has(i.jobId))}applyPendingHighlights(){for(let[e,i]of this.nodeRefs){let n=this.nodeById(e);i.button.classList.toggle("has-pending",!!(n&&this.nodeNeedsPending(n)))}for(let[e,i]of this.gemRefs){let n=this.nodeById(e);i.classList.toggle("has-pending",!!(n&&this.nodeNeedsPending(n)))}}syncPendingHud(e=!1){let i=this.state?.pendingCompletions??[];if(i.length===0){this.pendingOpen=!1,this.pendingBusy.clear(),this.pendingSignature="",this.pendingEl.hidden=!0,this.pendingEl.innerHTML!==""&&(this.pendingEl.innerHTML="");return}i.length<=1&&(this.pendingOpen=!1);let n=nr(i,{expanded:this.pendingOpen,busy:this.pendingBusy});this.pendingEl.hidden=!1,(e||n!==this.pendingSignature)&&(this.pendingSignature=n,this.pendingEl.innerHTML=n)}async handlePendingClick(e){let i=e.target;if(!(i instanceof HTMLElement))return;if(i.closest("[data-pending-toggle]")){e.preventDefault(),e.stopPropagation(),this.pendingOpen=!this.pendingOpen,this.syncPendingHud(!0);return}let r=i.closest("[data-pending-act]");if(!r)return;let o=r.dataset.pendingAct;if(o!=="report"&&o!=="dismiss"||(e.preventDefault(),e.stopPropagation(),this.pendingBusy.size>0))return;let a=this.state?.pendingCompletions??[],s=r.dataset.pendingId??"",l=r.dataset.pendingAll==="1"||!s,d=l?a.map(g=>g.id):[s];if(d.length===0)return;let p=o==="report"?this.onReportPending:this.onDismissPending;if(!p){this.onNotify?.(u(o==="report"?"pending.failedReport":"pending.failedDismiss"));return}let h=`${l?"all":s}:${o}`;this.pendingBusy.add(h),this.syncPendingHud(!0);try{await p(d)}catch{this.onNotify?.(u(o==="report"?"pending.failedReport":"pending.failedDismiss"))}finally{this.pendingBusy.delete(h),this.pendingOpen=!1,this.syncPendingHud(!0)}}markTransitions(e){let i=new Map;for(let n of e){let r=this.tierOf(n);i.set(n.id,r);let o=this.tiers.get(n.id);if(r==="settled"&&o!==void 0&&o!=="settled"){this.justSettled.add(n.id);let a=this.haloTimers.get(n.id);a!==void 0&&window.clearTimeout(a);let s=window.setTimeout(()=>{this.justSettled.delete(n.id),this.haloTimers.delete(n.id),this.nodeRefs.get(n.id)?.button.classList.remove("just-settled"),this.gemRefs.get(n.id)?.classList.remove("just-settled")},vs);this.haloTimers.set(n.id,s)}}this.tiers.clear();for(let[n,r]of i)this.tiers.set(n,r)}measureWidth(e){let i=o=>typeof o=="number"&&Number.isFinite(o)&&o>0;if(i(e))return e;if(i(this.canvasEl.clientWidth))return this.canvasEl.clientWidth;let n=this.canvasEl.getBoundingClientRect();if(i(n.width)){let o=window.getComputedStyle(this.canvasEl),a=(Number.parseFloat(o.borderLeftWidth)||0)+(Number.parseFloat(o.borderRightWidth)||0);return Math.max(0,n.width-a)}let r=this.root.getBoundingClientRect();return i(r.width)?r.width:this.measuredWidth>0?this.measuredWidth:0}observeWidth(e){if(this.disposed)return;let i=this.measureWidth(e);if(i<=0){this.scheduleRelayout();return}this.measuredWidth=i,!(Math.abs(i-this.lastLayoutWidth)<1&&this.layout!==null)&&this.scheduleRelayout()}scheduleRelayout(){this.disposed||this.layoutFrame!==0||(this.layoutFrame=window.requestAnimationFrame(()=>{this.layoutFrame=0;let e=this.measureWidth();e>0&&(this.measuredWidth=e),this.relayout()}))}layoutCanvas(e,i,n,r,o,a){let s=this.measureWidth();s>0&&(this.measuredWidth=s);let l=this.measuredWidth;if(l<=0){this.scheduleRelayout();return}this.lastLayoutWidth=l;let d=a.map(g=>({id:g.id,tier:"settled"}));this.layout=Xn({width:l,brain:{id:i.id,tier:"brain"},active:n.map(g=>({id:g.id,tier:"active",dependsOn:g.dependsOn})),alerts:r.map(g=>({id:g.id,tier:"alert",dependsOn:g.dependsOn})),bridges:o.map(g=>({id:g.id,tier:"bridge",layer:g.layer,dependsOn:g.dependsOn})),settled:d});let p=this.layout;this.canvasEl.style.height=`${p.height}px`,this.canvasEl.dataset.safeLeft=String(p.safe.left),this.canvasEl.dataset.safeRight=String(p.safe.right),this.canvasEl.dataset.safeTop=String(p.safe.top),this.canvasEl.dataset.safeBottom=String(p.safe.bottom);let h=p.nodes.find(g=>g.tier==="brain");h&&(this.brainButton.style.left=`${h.x.toFixed(1)}px`,this.brainButton.style.top=`${h.y.toFixed(1)}px`,this.brainButton.dataset.safeLeft=h.bounds.left.toFixed(1),this.brainButton.dataset.safeRight=h.bounds.right.toFixed(1),this.brainButton.dataset.safeTop=h.bounds.top.toFixed(1),this.brainButton.dataset.safeBottom=h.bounds.bottom.toFixed(1),this.brainButton.style.width=`${h.size}px`,this.brainButton.style.height=`${h.size}px`);for(let g of p.nodes){if(g.tier==="brain")continue;let f=this.nodeRefs.get(g.id),m=this.gemRefs.get(g.id),v=f?.button??m;v&&(v.style.left=`${g.x.toFixed(1)}px`,v.style.top=`${g.y.toFixed(1)}px`,v.style.setProperty("--star-size",`${g.size}px`),v.dataset.safeLeft=g.bounds.left.toFixed(1),v.dataset.safeRight=g.bounds.right.toFixed(1),v.dataset.safeTop=g.bounds.top.toFixed(1),v.dataset.safeBottom=g.bounds.bottom.toFixed(1))}this.settledEl.style.setProperty("--settled-header-y",`${Math.max(0,p.settledHeaderY-10).toFixed(1)}px`),this.scheduleEdges()}relayout(){if(this.disposed||!this.state)return;let e=this.activeNodes(this.state.nodes),i=e.find(p=>p.id==="brain")??Li(),n=_i(e),r=new Set(n.active.map(p=>p.id)),o=new Set(n.alerts.map(p=>p.id)),a=new Set(n.settled.map(p=>p.id)),s=e.filter(p=>r.has(p.id)),l=e.filter(p=>o.has(p.id)),d=e.filter(p=>a.has(p.id)).sort((p,h)=>(h.finishedAt??0)-(p.finishedAt??0));this.layoutCanvas(this.state,i,s,l,n.bridges,d)}scheduleEdges(){this.disposed||this.frame!==0||(this.frame=window.requestAnimationFrame(()=>{this.frame=0,this.drawTethers()}))}drawTethers(){let e=this.layout;if(!e||!this.state)return;let i=this.canvasEl.getBoundingClientRect();if(!i.height)return;let n=e.width;if(!n)return;let r=i.height;this.svg.setAttribute("width",String(n)),this.svg.setAttribute("height",String(Math.round(r))),this.svg.setAttribute("viewBox",`0 0 ${n} ${Math.round(r)}`);let o=e.nodes.find(b=>b.tier==="brain");if(!o){this.svg.innerHTML="";return}let a=new Map(e.nodes.map(b=>[b.id,b])),s=this.activeNodes(this.state.nodes),l=this.hoverRelated,d=(b,C,x)=>l.size===0?b:l.has(C)&&l.has(x)?`${b} is-highlight`:`${b} is-dimmed`,p=[],h=Qn(o),g=e.nodes.filter(b=>b.tier==="active"||b.tier==="alert"||b.tier==="bridge"),f=new Set(g.map(b=>b.id)),m=new Map;for(let b of Zn(s,e)){if(!f.has(b.to))continue;let C=m.get(b.to)??[];C.push(b),m.set(b.to,C)}let v=new Set;for(let b of g){let C=m.get(b.id)??[];if(C.length>0){for(let P of C){let S=a.get(P.from);if(!S||v.has(`${P.from}->${b.id}`))continue;v.add(`${P.from}->${b.id}`);let A=P.kind==="primary"?"gi-star-tether is-dependency":"gi-star-tether is-lineage",R=d(A,S.id,b.id),E=b.tier==="bridge"||S.tier==="bridge",H=er(S,b,E);p.push(`<path class="${R}" data-edge-from="${I(S.id)}" data-edge-to="${I(b.id)}" d="${H}"></path>`)}continue}let x=b.y-b.size/2-4,w=(h+x)/2,y=`M${o.x.toFixed(1)},${h.toFixed(1)} C${o.x.toFixed(1)},${w.toFixed(1)} ${b.x.toFixed(1)},${w.toFixed(1)} ${b.x.toFixed(1)},${x.toFixed(1)}`,O=b.tier==="bridge"?"gi-star-tether is-lineage is-brain-bridge":b.tier==="alert"?"gi-star-tether is-alert":"gi-star-tether is-active",L=d(O,"brain",b.id);p.push(`<path class="${L}" data-edge-from="brain" data-edge-to="${I(b.id)}" d="${y}"></path>`)}this.svg.innerHTML=p.join("")}canvasTarget(e){if(!(e instanceof HTMLElement))return null;let i=e.closest("[data-star-node]");return i?.dataset.starNode?{id:i.dataset.starNode,el:i}:null}onHoverIn(e){let i=this.canvasTarget(e.target);i&&(this.setHoverHighlight(i.id),this.cancelClose(),this.hoverTimer!==void 0&&window.clearTimeout(this.hoverTimer),this.hoverTimer=window.setTimeout(()=>{this.hoverId=i.id,this.renderPopover(i.id),this.positionPopover(i.el)},bs))}onHoverOut(e){let i=e.relatedTarget;i instanceof HTMLElement&&i.closest("[data-star-popover]")||(this.hoverTimer!==void 0&&(window.clearTimeout(this.hoverTimer),this.hoverTimer=void 0),this.setHoverHighlight(null),this.scheduleClose())}scheduleClose(){this.closeTimer!==void 0&&window.clearTimeout(this.closeTimer),this.closeTimer=window.setTimeout(()=>this.closePopover(),180)}cancelClose(){this.closeTimer!==void 0&&(window.clearTimeout(this.closeTimer),this.closeTimer=void 0)}onCanvasClick(e){let i=this.canvasTarget(e.target);if(!i){e.target instanceof HTMLElement&&e.target.closest("[data-star-settled-open]")&&(e.preventDefault(),e.stopPropagation(),this.closePopover(),this.onOpenFull?.());return}e.preventDefault(),e.stopPropagation(),this.closePopover(),this.onOpenFull?.(i.id)}onBlankClick(e){this.canvasTarget(e.target)||e.target instanceof HTMLElement&&e.target.closest("[data-star-popover]")||this.closePopover()}closePopover(){this.cancelClose(),this.hoverId=null,this.hoverHighlightId=null,this.hoverRelated=new Set,this.popover.hidden=!0,this.popover.innerHTML="";for(let e of this.nodeRefs.values())e.button.classList.remove("is-hovered","is-related");for(let e of this.gemRefs.values())e.classList.remove("is-hovered","is-related");this.scheduleEdges()}resetTransient(){this.hoverTimer!==void 0&&(window.clearTimeout(this.hoverTimer),this.hoverTimer=void 0),this.closePopover(),this.justSettled.clear()}setHoverHighlight(e){for(let r of this.nodeRefs.values())r.button.classList.remove("is-hovered","is-related");for(let r of this.gemRefs.values())r.classList.remove("is-hovered","is-related");if(this.hoverHighlightId=e&&e!=="brain"?e:null,this.hoverRelated=new Set,!this.hoverHighlightId||!this.state){this.scheduleEdges();return}let i=this.activeNodes(this.state.nodes);if(!i.some(r=>r.id===this.hoverHighlightId)){this.hoverHighlightId=null,this.scheduleEdges();return}let n=tr(i,this.hoverHighlightId);this.hoverRelated=n;for(let r of n)r===this.hoverHighlightId?(this.nodeRefs.get(r)?.button.classList.add("is-hovered"),this.gemRefs.get(r)?.classList.add("is-hovered")):(this.nodeRefs.get(r)?.button.classList.add("is-related"),this.gemRefs.get(r)?.classList.add("is-related"));this.scheduleEdges()}currentAttempt(e){let i=e.attempts;if(i.length<=1)return{node:e,index:0};let n=i.length-1,r=i[n];return r?{node:{...e,jobId:r.jobId,status:r.status,tone:r.tone,pill:r.pill,orbState:r.orbState,provider:r.provider,model:r.model,elapsedSec:r.elapsedSec,activity:r.activity,gateStatus:r.gateStatus,gates:r.gates,review:r.review,files:r.files,diffStat:r.diffStat,summary:r.summary,finishedAt:r.finishedAt,failure_code:r.failure_code,failure_duration_sec:r.failure_duration_sec,failure_touched_files:r.failure_touched_files,failure_detail:r.failure_detail},index:n}:{node:e,index:n}}renderPopover(e){let i=this.state;if(i){if(e==="brain")this.popover.innerHTML=this.contextPopoverHtml(i.context);else{let n=this.nodeById(e);if(!n){this.popover.hidden=!0;return}let r=this.currentAttempt(n);this.popover.innerHTML=this.nodePopoverHtml(n,r.node)}this.popover.hidden=!1,this.popover.dataset.popId=e}}popoverHead(e){return`<div class="gi-pop-head"><strong>${I(e)}</strong></div>`}relationshipHtml(e){let i=this.state?this.activeNodes(this.state.nodes):[],n=e.dependsOn.map(a=>i.find(s=>s.id===a)).filter(a=>!!a),r=i.filter(a=>a.id!==e.id&&a.dependsOn.includes(e.id));if(n.length===0&&r.length===0)return"";let o=(a,s)=>a.length===0?"":`<div class="gi-pop-rel-group"><span class="gi-pop-section-title">${I(u(s))}</span>${a.map(l=>`<span class="gi-pop-rel"><span>${I(l.title)}</span><em>${I(qe(l))}</em></span>`).join("")}</div>`;return`<div class="gi-pop-relations">${o(n,"popover.dependsOn")}${o(r,"popover.blocks")}</div>`}contextPopoverHtml(e){let i=e.totalUsedTokens||e.tokens,n=Math.max(0,Math.min(100,Math.round(e.usedPct))),r=n>=e.criticalPct?"critical":n>=e.warnPct?"warn":"calm",o=e.buckets.length>0?e.buckets.map(l=>`<div class="gi-pop-bucket"><span>${I(Bi(l))}</span><span class="mono">${ht(l.tokens)}</span><span class="gi-pop-bucket-bar"><i style="width:${Math.min(100,l.pct).toFixed(1)}%"></i></span></div>`).join(""):`<div class="gi-pop-empty">${I(u("context.noData"))}</div>`,a=n>=e.warnPct?`<div class="gi-pop-recommend is-${r}">${I(n>=e.criticalPct?u("context.compactCritical"):u("context.compact"))}</div>`:"",s=e.ttlWarningEnabled?`<div class="gi-pop-kv gi-pop-ttl${e.ttlRisk?" is-alert":""}"><span>${I(u("context.ttlRemaining"))}</span><strong class="mono">${e.ttlRemainingSec<=0?I(u("context.ttlExpired")):`${Math.max(0,Math.round(e.ttlRemainingSec/60))}m`}</strong></div>`:"";return`${this.popoverHead(`${u("scorecard.brain")} \xB7 ${u("context.used")} ${n}%`)}
      <div class="gi-pop-kv-grid">
        <div class="gi-pop-kv"><span>${I(u("context.used"))}</span><strong class="mono">${ht(i)} / ${ht(e.windowLimit)}</strong></div>
        <div class="gi-pop-kv"><span>${I(u("context.warnThreshold"))}</span><strong class="mono">${Math.round(e.warnPct)}%</strong></div>
        <div class="gi-pop-kv"><span>${I(u("context.criticalThreshold"))}</span><strong class="mono">${Math.round(e.criticalPct)}%</strong></div>
        ${s}
      </div>
      <div class="gi-pop-section-title">${I(u("context.buckets"))}</div>
      <div class="gi-pop-buckets">${o}</div>
      ${a}`}nodePopoverHtml(e,i){let n=qe(i),r=this.nodeNeedsPending(e)||this.nodeNeedsPending(i),o=i.review?`<span class="gi-pop-review is-${i.review.status}">${I(n)}</span>`:"",a=e.attempts.length>1?`<div class="gi-pop-attempts" title="${I(u("graph.runsTitle",{n:e.attempts.length}))}"><em class="mono">${I(u("graph.runs",{n:e.attempts.length}))}</em></div>`:"",s=i.files,l=s.reduce((h,g)=>h+g.additions,0),d=s.reduce((h,g)=>h+g.deletions,0),p=s.length?u("popover.filesSummary",{add:l,del:d,n:s.length}):u("popover.noFiles");return`${this.popoverHead(e.title)}
      ${Nt(i,"popover")}
      <div class="gi-pop-tags">
        <span class="gi-pill is-${ir(i.tone)}">${I(n)}</span>
        <span class="gi-pop-executor">${I(i.subtitle||$e(i.provider))}</span>
        ${o}
        ${e.attemptCount>1?`<span class="gi-pop-attempt-count mono" title="${I(u("graph.runsTitle",{n:e.attemptCount}))}">${I(u("graph.runs",{n:e.attemptCount}))}</span>`:""}
      </div>
      ${r?`<div class="gi-pop-pending"><span class="gi-pop-pending-dot" aria-hidden="true"></span>${I(u("pending.awaitingShort"))}</div>`:""}
      <div class="gi-pop-kv-grid">
        <div class="gi-pop-kv"><span>${I(u("popover.elapsed"))}</span><strong class="mono">${Ri(i.elapsedSec)}</strong></div>
        <div class="gi-pop-kv"><span>${I(u("popover.tokens"))}</span><strong class="mono">${ht(i.tokens)}</strong></div>
        <div class="gi-pop-kv"><span>${I(u("popover.cache"))}</span><strong class="mono">${Cs(i.cacheHit)}</strong></div>
        <div class="gi-pop-kv"><span>${I(u("popover.model"))}</span><strong class="mono">${I(i.model||$e(i.provider))}</strong></div>
      </div>
      ${a}
      ${this.relationshipHtml(e)}
      <div class="gi-pop-section-title">${I(u("popover.summary"))}</div>
      <div class="gi-pop-summary">${I(i.summary||i.activity||u("popover.noSummary"))}</div>
      <div class="gi-pop-files-summary"><span>${I(u("popover.files"))}</span><span class="mono">${I(p)}</span></div>`}positionPopover(e){if(this.popover.hidden)return;let i=this.root.getBoundingClientRect();if(!i.width||!i.height)return;let n=e.getBoundingClientRect(),r=this.popover.getBoundingClientRect(),o=r.width||240,a=r.height||200,s=8,l=-i.left+s,d=window.innerWidth-i.left-s,p=-i.top+s,h=window.innerHeight-i.top-s,g=n.left-i.left+n.width/2-o/2,f=n.bottom-i.top+8,m=Math.max(l,d-o);g=Math.min(Math.max(g,l),m);let v=Math.max(p,h-a);f>v&&(f=Math.max(p,n.top-i.top-a-8)),f=Math.min(Math.max(f,p),v),this.popover.style.left=`${g.toFixed(1)}px`,this.popover.style.top=`${f.toFixed(1)}px`}syncTimers(e){if(this.disposed)return;let i=e.some(n=>Ei(n));i&&this.timerInterval===void 0?this.timerInterval=window.setInterval(()=>this.tickTimers(),1e3):!i&&this.timerInterval!==void 0&&(window.clearInterval(this.timerInterval),this.timerInterval=void 0),this.tickTimers()}tickTimers(){if(this.disposed)return;let e=Date.now(),i=this.activeNodes(this.state?.nodes??[]);for(let[n,r]of this.nodeRefs){let o=i.find(l=>l.id===n);if(!o||this.tierOf(o)==="bridge"||r.timer.hidden)continue;let a=Math.max(0,o.elapsedSec+(Ei(o)?(e-this.timerAnchor)/1e3:0)),s=Ri(a);r.timer.textContent!==s&&(r.timer.textContent=s),r.timer.classList.toggle("is-live",Ei(o))}}handleKey(e){if(e.key==="Escape")return this.pendingOpen?(this.pendingOpen=!1,this.syncPendingHud(),!0):this.hoverId?(this.closePopover(),!0):!1;if(e.key!=="Enter"&&e.key!==" ")return!1;let n=(document.activeElement instanceof HTMLElement?document.activeElement.closest("[data-star-node]"):null)?.dataset.starNode??this.hoverId??["brain",...this.nodeRefs.keys()][0];return n?(e.preventDefault(),this.closePopover(),this.onOpenFull?.(n),!0):!1}focusCanvas(){this.canvasEl.focus({preventScroll:!0})}};function rr(t){let e=Number(t.headerHeight),i=Number.isFinite(e)&&e>0?e:Math.min(t.height,46);return Math.min(30,i/2)}function Oi(t,e=1){let i=e;for(let n of t)!Number.isFinite(n.top)||!Number.isFinite(n.height)||(i=Math.max(i,n.top+n.height));return Math.max(1,i)}function or(t){if(t.attention?.resolved===!0)return!0;let e=(t.status||"").toLowerCase();return/^(completed|succeeded|success|done|cancelled|canceled|archived)$/.test(e)?!0:t.tone==="pass"&&!t.attention?.active}function Pi(t){return t.id==="brain"?t.tone==="run"||t.tone==="verify":t.attention?.active===!0?!1:t.tone==="run"||t.tone==="verify"||t.tone==="queued"}function _s(t){return t.attention?.resolved===!0&&(t.attention.code==="failed"||t.tone==="fail"||/fail|error|cancel/.test((t.status||"").toLowerCase()))}function ar(t){return t>1e11?t/1e3:t}function mt(t){return ar(t.startedAt??t.createdAt??0)}function Rs(t){return Pi(t)||t.attention?.active===!0?Number.POSITIVE_INFINITY:ar(t.finishedAt??t.endedAt??mt(t)+Math.max(0,t.elapsedSec))}function Es(t){if(!or(t))return!1;let e=(t.status||"").toLowerCase();return/^(completed|succeeded|success|done|cancelled|canceled|failed|error)$/.test(e)||t.tone==="pass"||t.tone==="fail"}function Ls(t){let e=new Map;for(let[o,a]of t)e.set(o,[...new Set(a)]);let i=new Map;for(let[o,a]of e)i.set(o,new Set(a));let n=!0;for(;n;){n=!1;for(let[o,a]of e){let s=i.get(o);for(let l of a){let d=i.get(l);if(d)for(let p of d)s.has(p)||(s.add(p),n=!0)}}}let r=new Map;for(let[o,a]of e){let s=a.filter(l=>{for(let d of a)if(d!==l&&i.get(d)?.has(l)&&!i.get(l)?.has(d))return!1;return!0});r.set(o,s)}return r}function As(t,e){let i=new Map(t.map(g=>[g.id,g])),n=new Map(t.map(g=>[g.id,[]])),r=new Set,o=(g,f)=>{if(g===f||!i.has(g)||!i.has(f))return;if(f==="brain"){r.add(g);return}let m=n.get(g);m&&!m.includes(f)&&m.push(f)};for(let g of e)o(g.to,g.from);for(let g of t)for(let f of g.dependsOn??[])o(g.id,f);let a=Ls(n),s=i.get("brain"),l=new Set(t.map(g=>g.id)),d=new Set,p=[];s&&(p.push(s),d.add("brain"),l.delete("brain"));let h=g=>mt(g);for(;l.size>0;){let g=[...l].map(v=>i.get(v)).filter(v=>!!v).filter(v=>(a.get(v.id)??[]).every(b=>d.has(b))),f=g.length>0?g:[...l].map(v=>i.get(v)).filter(v=>!!v);f.sort((v,b)=>{let C=h(v)-h(b);return C!==0?C:v.id.localeCompare(b.id)});let m=f[0];if(!m)break;p.push(m),d.add(m.id),l.delete(m.id)}return{ordered:p,dependencies:a,brainChildren:r}}function Ps(t){let e=Rs(t);return Number.isFinite(e),e}var ze=["#38bdf8","#34d399","#f59e0b","#a78bfa","#fb7185","#f97316"];function Os(t){let e=Math.max(0,Math.trunc(t));return`hsl(${Math.round((205+e*137.508)%360*100)/100}, 78%, 62%)`}function Dt(t){let e=(Math.trunc(t)%ze.length+ze.length)%ze.length;return ze[e]}var Ai=4;function sr(t,e){let{ordered:i,dependencies:n,brainChildren:r}=As(t,e),o=new Map,a=i.filter(S=>S.id!=="brain"),s=new Map;for(let[S,A]of n)for(let R of A){let E=s.get(R)??[];E.push(S),s.set(R,E)}let l=new Map,d=new Set(a.map(S=>S.id)),p=new Set,h=0;for(;d.size>0;){let S=a.filter(E=>d.has(E.id)&&(s.get(E.id)??[]).every(H=>p.has(H))),A=S.length>0?S:a.filter(E=>d.has(E.id));A.sort((E,H)=>{let F=mt(H)-mt(E);return F!==0?F:E.id.localeCompare(H.id)});let R=A[0];if(!R)break;l.set(R.id,h),h+=1,p.add(R.id),d.delete(R.id)}let g=S=>l.get(S)??0,f=new Map,m=new Map,v=new Set,b=0,C=0,x=0,w=(S,A,R,E)=>(f.get(S)??[]).every(F=>E&&F.id===E?!0:!Number.isFinite(F.end)||!Number.isFinite(A)?!1:R<=F.start+1e-6||A>=F.end-1e-6),y=(S,A,R,E)=>{let H=f.get(S)??[];H.push({id:A,start:R,end:E}),f.set(S,H),b=Math.max(b,S+1)};i.forEach(S=>{let A=S.id==="brain"?a.length:g(S.id),R=mt(S),E=Ps(S);if(S.id==="brain"){o.set("brain",{id:"brain",row:a.length,lane:0,parentIds:[],settled:!1,active:Pi(S),alert:!1,resolvedFailure:!1,attemptCount:1,colorIndex:0,origin:"trunk",latestParentId:null,startAt:R,endAt:E}),y(0,"brain",Number.NEGATIVE_INFINITY,Number.POSITIVE_INFINITY),m.set(0,"brain");return}let H=(n.get(S.id)??[]).filter(N=>o.has(N)),F=H.map(N=>o.get(N)).filter(N=>N!==void 0&&N.lane>=1),z=F.reduce((N,V)=>N?(V.startAt??0)>=(N.startAt??0)?V:N:V,null),G=H.length>0&&z!==null,K=F.length>=2,j=-1,U=G&&z?z.lane:-1;if(!K&&G&&z&&U>=1){let N=`${z.id}:${U}`;m.get(U)===z.id&&!v.has(N)&&w(U,R,E,z.id)&&(j=U,v.add(N))}if(K){let N=new Set(F.map(V=>V.lane));for(let V of[1,2,3,4])if(!N.has(V)&&w(V,R,E)){j=V;break}if(j<0)for(j=1;N.has(j)||!w(j,R,E);)j+=1;v.add(`${z?.id??""}:${j}`)}else if(j<0){let N=U>=1?U:x>0?x:0,V=N>=1?N%Ai+1:1;for(let Y=0;Y<Ai;Y+=1){let X=(V-1+Y)%Ai+1;if(!(U>=1&&X===U)&&w(X,R,E)){j=X;break}}if(j<0)for(j=1;j===U||!w(j,R,E);)j+=1;U<1&&(x=j),U>=1&&v.add(`${z?.id??""}:${j}`)}let D,ee;if(K){let N=new Set(F.map(X=>X.color??Dt(X.colorIndex))),V=C%ze.length,Y=!1;for(let X=0;X<ze.length;X+=1){if(!N.has(Dt(V))){Y=!0;break}V=(V+1)%ze.length}if(!Y)for(let X=0;X<4096;X+=1){let re=Os(X);if(!N.has(re)){ee=re,Y=!0;break}}D=V,C+=1}else z?D=z.colorIndex:(C+=1,D=(C-1)%ze.length);y(j,S.id,R,E),m.set(j,S.id),o.set(S.id,{id:S.id,row:A,lane:j,parentIds:H,settled:or(S),active:Pi(S),alert:S.attention?.active===!0,resolvedFailure:_s(S),attemptCount:Math.max(1,S.attemptCount,S.attempts.length),colorIndex:D,...ee?{color:ee}:{},origin:G?"parent":"trunk",latestParentId:z?.id??null,handoff:!1,merge:!1,fanIn:K,startAt:R,endAt:E})});let _=new Map(t.map(S=>[S.id,S]));for(let S of o.values()){let A=_.get(S.id);if(S.id==="brain"||!A||!Es(A))continue;let R=[...o.values()].filter(H=>H.id!==S.id&&H.parentIds.includes(S.id)),E=R.some(H=>H.lane===S.lane||H.fanIn===!0);S.handoff=E,S.merge=!E;for(let H of R)(H.lane===S.lane||H.fanIn===!0)&&(H.handoff=!0)}let O=[],L=new Set,P=(S,A)=>{let R=o.get(S),E=o.get(A);if(!R||!E||R.id===E.id)return;let H=`${R.id}\0${E.id}`;if(L.has(H))return;L.add(H);let F=R.id==="brain"?"spawn":R.lane!==E.lane&&(R.id==="review"||E.id==="review")?"cross":"depends";O.push({from:R.id,to:E.id,fromRow:R.row,toRow:E.row,fromLane:R.lane,toLane:E.lane,kind:F})};for(let[S,A]of n)for(let R of A)P(R,S);for(let S of r)P("brain",S);for(let S of o.values())!S.merge||S.lane===0||O.push({from:S.id,to:S.id,fromRow:S.row,toRow:Math.max(0,S.row-.55),fromLane:S.lane,toLane:0,kind:"merge"});return{nodes:[...o.values()].sort((S,A)=>S.row-A.row),links:O,laneCount:Math.max(1,b),rowCount:i.length,byId:o}}var lr=18,cr=13,$s=12,Is=22,Hs=14,Ns=15,js=40,zs=26;function me(t){return lr+t*cr}function de(t){return t.top+rr(t)}function Fs(t,e){let i=de(t),n=e.get("brain"),r=Math.max(i+Math.max(Hs,Is),t.top+t.height-Ns);if(!n)return r;let o=de(n);return Math.min(o,r)}function Ds(t,e,i,n){let r=e-n;if(r<=js)return ft(t,e,i,n);let o=Math.min(zs,Math.max(2,r-2)),a=e-o,s=(e+a)/2;return`M${t.toFixed(1)},${e.toFixed(1)} C${t.toFixed(1)},${s.toFixed(1)} ${i.toFixed(1)},${s.toFixed(1)} ${i.toFixed(1)},${a.toFixed(1)} L${i.toFixed(1)},${n.toFixed(1)}`}function dr(t,e){if(t.lane<=0||t.origin!=="trunk")return null;let i=e.get(t.id);if(!i)return null;let n=me(0),r=me(t.lane),o=Fs(i,e),a=de(i);return{fromX:n,fromY:o,toX:r,toY:a,d:Ds(n,o,r,a)}}var Bs=18,Gs=6;function pr(t,e){let i=de(t),n=rr(t),r=Math.min(24,Math.max(Bs,n-4)),o=i-r,a=Math.max(Gs,t.top+2);return Math.max(a,Math.min(i-2,o))}function gr(t,e){let i=e.get(t.from);if(!i)return null;let n=me(t.fromLane),r=me(t.toLane),o=de(i),a=pr(i,e.get("brain"));return{fromX:n,fromY:o,toX:r,toY:a,d:ft(n,o,r,a)}}var Us=30,qs=34;function $i(t,e,i,n,r,o){let a=Math.abs(n-e);if(!(Math.abs(o-r)>=2||a>48))return ft(t,e,i,n);let l=Math.min(qs,Math.max(Us,a*.4)),d=Math.max(4,Math.min(l,a-4)),p=n+(e>n?d:-d),h=(p+n)/2;return`M${t.toFixed(1)},${e.toFixed(1)} L${t.toFixed(1)},${p.toFixed(1)} C${t.toFixed(1)},${h.toFixed(1)} ${i.toFixed(1)},${h.toFixed(1)} ${i.toFixed(1)},${n.toFixed(1)}`}function ur(t,e){if(t.kind==="merge"||t.kind==="spawn"||t.from===t.to||t.fromLane===t.toLane)return null;let i=e.get(t.from),n=e.get(t.to);if(!i||!n)return null;let r=me(t.fromLane),o=de(i),a=me(t.toLane),s=de(n);return{fromX:r,fromY:o,toX:a,toY:s,d:$i(r,o,a,s,t.fromRow,t.toRow)}}function hr(t,e,i=1){return Oi(t,i)}function mr(t){return Math.max(48,lr*2+Math.max(0,t-1)*cr)}function Ii(t,e,i){let n=i.get(t.id);if(!n)return null;let r=de;if(t.origin==="trunk"||t.parentIds.length===0)return{parentId:null,parentY:r(n),elbow:0};let o=t.parentIds.map(h=>({id:h,row:i.get(h)})).filter(h=>h.row!==void 0);if(o.length===0)return{parentId:null,parentY:n.top,elbow:0};let a=o.reduce((h,g)=>r(g.row)>r(h.row)?g:h),s=r(a.row),l=r(n),p=e.get(a.id)?.lane===t.lane?0:Math.min($s,Math.max(0,s-l-4));return{parentId:a.id,parentY:s,elbow:p}}function fr(t,e){if(t.length===0)return[];let i=new Map(t.map(g=>[g.id,g])),n=new Map(e.nodes.map(g=>[g.id,g])),r=g=>de(g),o=t[t.length-1],a=i.get("brain"),s=r(a||o),l=t[0],d=r(l);for(let g of e.links??[]){if(g.kind!=="merge"||g.toLane!==0)continue;let f=i.get(g.from);if(!f)continue;let m=pr(f,a);m<d&&(d=m)}let p=Math.max(d,s),h=[{lane:0,top:d,bottom:p,kind:"trunk",colorIndex:0}];for(let g of e.nodes){if(g.lane===0||g.fanIn)continue;let f=i.get(g.id);if(!f||f.height<=0)continue;let m=Ii(g,n,i);if(!m)continue;let v=m.parentY-m.elbow,b=r(f),C=Math.min(v,b),x=Math.max(v,b);x-C<=.5||h.push({lane:g.lane,top:C,bottom:x,kind:"branch",colorIndex:g.colorIndex,...g.color?{color:g.color}:{}})}return h}function ft(t,e,i,n){let r=(e+n)/2;return`M${t.toFixed(1)},${e.toFixed(1)} C${t.toFixed(1)},${r.toFixed(1)} ${i.toFixed(1)},${r.toFixed(1)} ${i.toFixed(1)},${n.toFixed(1)}`}function br(t,e){let i=new Set(t);return i.has(e)?i.delete(e):i.add(e),i}var Ws={idle:"graph.brainIdle",working:"graph.brainWorking",warning:"graph.brainWarning",error:"graph.brainError"},Vs={idle:"",working:" is-run",warning:" is-warn",error:" is-fail"},Js={tests:"graph.check.tests",typecheck:"graph.check.typecheck",build:"graph.check.build",lint:"graph.check.lint",diff_scope:"graph.check.diffScope"},Ks={unit:"tests",type:"typecheck",build:"build",scope:"diff_scope"};function Ys(t){let e=(t.name||Ks[t.key]||t.key).trim().toLowerCase(),i=Js[e];if(!i)return t.label;let n=u(i);return n===i?t.label:n}function Xs(t){return{label:u(Ws[t]??"graph.brainIdle"),className:Vs[t]??""}}function vr(t){return t.attention.active?u("status.attention"):t.attention.resolved?t.attention.resolvedBy==="retry"?u("status.retry"):t.attention.resolvedBy==="downstream"?u("status.brainFixed"):t.attention.resolvedBy==="superseded"?u("status.superseded"):t.attention.resolvedBy==="dismissed"?u("status.archived"):t.attention.resolvedBy==="brain"?u("status.brainResolved"):t.attention.resolvedBy==="batch_progressed"?u("status.batchProgressed"):u("status.resolved"):t.review?.status==="approved"?t.review.crossReviewed?u("status.crossApproved"):u("status.approved"):t.review?.status==="rejected"?t.review.crossReviewed?u("status.crossRejected"):u("status.changesRequested"):t.review?.status==="pending"?u("status.pendingReview"):t.tone==="run"?u("status.running"):t.tone==="verify"?u("status.verifying"):t.tone==="queued"?u("status.queued"):t.tone==="pass"?u("status.succeeded"):t.tone==="fail"?u("status.failed"):t.tone==="warn"?u("status.attention"):t.status||u("common.unknown")}function Zs(t){let e=Math.max(0,Math.floor(t));return e>=3600?`${Math.floor(e/3600)}h${String(Math.floor(e%3600/60)).padStart(2,"0")}m`:e>=60?`${Math.floor(e/60)}m${String(e%60).padStart(2,"0")}s`:`${e}s`}function Qs(t){if(!Number.isFinite(t)||t<=0)return"";let e=new Date(t*1e3),i=n=>String(n).padStart(2,"0");return`${e.getFullYear()}-${i(e.getMonth()+1)}-${i(e.getDate())} ${i(e.getHours())}:${i(e.getMinutes())}:${i(e.getSeconds())}`}function el(t,e,i){if(!Number.isFinite(t)||t<=0)return"";let n=Number.isFinite(e)&&e>0?e:Date.now()/1e3,r=String(i).toLowerCase().startsWith("zh"),o=Math.max(0,n-t);if(o<60)return r?"\u521A\u521A":"just now";if(o<3600){let p=Math.floor(o/60);return r?`${p}\u5206\u949F\u524D`:`${p}m ago`}if(o<86400){let p=Math.floor(o/3600);return r?`${p}\u5C0F\u65F6\u524D`:`${p}h ago`}let a=new Date(t*1e3),s=new Date(n*1e3),l=p=>String(p).padStart(2,"0"),d=`${l(a.getHours())}:${l(a.getMinutes())}`;return a.getFullYear()===s.getFullYear()?`${l(a.getMonth()+1)}-${l(a.getDate())} ${d}`:`${a.getFullYear()}-${l(a.getMonth()+1)}-${l(a.getDate())} ${d}`}function tl(t){if(t.attention?.resolved===!0)return!0;let e=(t.status||"").toLowerCase();return/^(completed|succeeded|success|done|cancelled|canceled|archived)$/.test(e)?!0:t.tone==="pass"&&!t.attention?.active}function il(t){if(t.attention?.active===!0)return!1;let e=(t.status||"").toLowerCase();return/^(running|queued|pending|starting|in_progress|verifying)$/.test(e)?!0:t.tone==="run"||t.tone==="verify"||t.tone==="queued"}function nl(t){return tl(t)?t.endedAt??t.finishedAt??t.startedAt??t.createdAt??0:il(t)?t.startedAt??t.createdAt??0:t.endedAt??t.finishedAt??t.startedAt??t.createdAt??0}function xr(t){return t.reduce((e,i)=>({add:e.add+i.additions,del:e.del+i.deletions}),{add:0,del:0})}function rl(t,e){if(t.attempts.length<=1)return{node:t,index:0};let i=t.attempts.length-1,n=Math.min(Math.max(0,e.get(t.id)??i),i),r=t.attempts[n];return r?{node:{...t,jobId:r.jobId,status:r.status,tone:r.tone,pill:r.pill,orbState:r.orbState,provider:r.provider,model:r.model,elapsedSec:r.elapsedSec,activity:r.activity,gateStatus:r.gateStatus,gates:r.gates,review:r.review,files:r.files,diffStat:r.diffStat,summary:r.summary,finishedAt:r.finishedAt,failure_code:r.failure_code,failure_duration_sec:r.failure_duration_sec,failure_touched_files:r.failure_touched_files,failure_detail:r.failure_detail},index:n}:{node:t,index:i}}function ol(t){return t.files.length===0?`<div class="gi-graph-muted">${M(u("popover.noFiles"))}</div>`:`<div class="gi-graph-files">${t.files.map(e=>`<button class="gi-graph-file" type="button" data-graph-file="${M(e.path)}" title="${M(u("popover.openFile"))}">
          <span class="gi-graph-fpath">${M(e.path)}</span>
          <span class="diff-add">+${e.additions}</span>
          <span class="diff-del">-${e.deletions}</span>
        </button>`).join("")}</div>`}function al(t){let e=t.gates.filter(i=>i.status!=="missing");return e.length===0?`<div class="gi-graph-muted">${M(u("graph.noChecks"))}</div>`:`<div class="gi-graph-checks">${e.map(i=>`<span class="gi-graph-check is-${i.status}">${i.status==="pass"?"\u2713":i.status==="fail"?"\u2715":"!"} ${M(Ys(i))}</span>`).join("")}</div>`}function sl(t,e){return t.attempts.length<=1?"":`<div class="gi-graph-attempts"><span>${M(u("popover.attempts"))}</span>${t.attempts.map((i,n)=>`<button class="gi-graph-attempt${n===e?" is-active":""}" type="button" data-graph-attempt="${n}" data-graph-attempt-job="${M(i.jobId)}" title="${M(i.pill||i.status)}">${M(u("graph.runLabel",{n:n+1}))}</button>`).join("")}</div>`}function ll(t,e){return t.files.length===0?`<div class="gi-graph-muted">${M(u("popover.noFiles"))}</div>`:`<button class="gi-graph-files-toggle" type="button" data-graph-files-toggle="${M(t.id)}" aria-expanded="${e}">
      <span>${M(u("graph.filesToggle",{n:t.files.length}))}</span>
      <span aria-hidden="true">${e?"\u25BE":"\u25B8"}</span>
    </button>`}function cl(t,e,i,n){let r=xr(t.files),o=t.attention.active&&t.jobId?`<button class="gi-btn is-danger" type="button" data-graph-dismiss="${M(t.jobId)}">${M(u("popover.dismiss"))}</button>`:t.attention.resolved?`<span class="gi-graph-resolved">${M(vr(t))}</span>`:"";return`<div class="gi-graph-accordion" data-graph-accordion ${i?"":"hidden"}>
    ${Nt(t,"graph")}
    <p class="gi-graph-summary">${M(t.summary||t.activity||u("popover.noSummary"))}</p>
    ${al(t)}
    ${sl(t,e)}
    <div class="gi-graph-section-title">${M(u("graph.files"))} <span class="mono">+${r.add} -${r.del}</span></div>
    ${ll(t,n)}
    ${n?ol(t):""}
    <div class="gi-graph-actions">${o}</div>
  </div>`}function dl(t,e,i){let n=new Map(e.map(d=>[d.id,d])),r=[],o=[],a=new Set,s=(d,p)=>`${d}\0${p}`,l=(d,p)=>{let h=s(d,p);return a.has(h)?!1:(a.add(h),!0)};for(let d of t.nodes){let p=d.origin==="trunk";if(d.lane<=0||!p||d.fanIn)continue;let h=dr(d,n);h&&l("brain",d.id)&&(r.push(`<path class="gi-lane-link is-fork" d="${h.d}" style="--lane-color:${i(d.lane,d.colorIndex,d.color)}"></path>`),o.push(`<circle class="gi-lane-fork-dot" cx="${h.fromX}" cy="${h.fromY.toFixed(1)}" r="2.2" style="--lane-color:${i(0)}"></circle>`))}for(let d of fr(e,t)){let p=me(d.lane),h=d.kind==="trunk";r.push(`<line class="gi-lane-line${h?" is-trunk":" is-branch"}" x1="${p}" y1="${d.top.toFixed(1)}" x2="${p}" y2="${d.bottom.toFixed(1)}" style="--lane-color:${i(d.lane,d.colorIndex,d.color)}"></line>`)}for(let d of t.links){if(d.kind==="spawn")continue;let p=n.get(d.to);if(!p)continue;if(d.kind==="merge"){let x=gr(d,n);if(!x||!l(d.from,d.from))continue;r.push(`<path class="gi-lane-link is-merge" d="${x.d}" style="--lane-color:${i(0)}"></path>`),r.push(`<circle class="gi-lane-merge-dot" cx="${x.toX}" cy="${x.toY.toFixed(1)}" r="2.4" style="--lane-color:${i(0)}"></circle>`);continue}let h=n.get(d.from);if(!h)continue;let g=de(h),f=t.byId.get(d.to);if(f?.fanIn){let x=ur(d,n);if(!x||!l(d.from,d.to))continue;r.push(`<path class="gi-lane-link is-${d.kind}" d="${x.d}" style="--lane-color:${i(d.toLane,f.colorIndex,f.color)}"></path>`);continue}if(d.fromLane===d.toLane||!l(d.from,d.to))continue;let m=me(d.fromLane),v=me(d.toLane),b=de(p),C=f?Ii(f,t.byId,n):null;if(C?.parentId===d.from){let x=g-C.elbow;if(g-x<=.5){a.delete(s(d.from,d.to));continue}let w=`gi-lane-link is-${d.kind}`;r.push(`<path class="${w}" d="${ft(m,g,v,x)}" style="--lane-color:${i(d.toLane,f?.colorIndex,f?.color)}"></path>`);continue}r.push(`<path class="gi-lane-link is-${d.kind}" d="${$i(m,g,v,b,d.fromRow,d.toRow)}" style="--lane-color:${i(d.toLane,f?.colorIndex,f?.color)}"></path>`)}return r.push(...o),r}var Bt=class{root;adapter;onNotify;body;svg;rowsHost;empty;open=new Set;filesOpen=new Set;attempts=new Map;state=null;lang="zh";assignment=null;frame=0;disposed=!1;resizeObserver=null;onRowsClick=e=>{this.onClick(e)};onRootKeyDown=e=>{if(e.key==="Escape")for(let i of this.rowsHost.querySelectorAll("[data-graph-row].is-open"))i.dataset.graphRow&&(this.open.delete(i.dataset.graphRow),this.syncOpenState(i.dataset.graphRow))};constructor(e,i={}){this.root=e,this.adapter=i.adapter,this.onNotify=i.onNotify,e.classList.add("gi-git-graph"),e.innerHTML=`
      <div class="gi-graph-body" data-graph-body>
        <svg class="gi-graph-svg" data-graph-svg aria-hidden="true"></svg>
        <div class="gi-graph-rows" data-graph-rows></div>
      </div>
      <div class="gi-graph-empty" data-graph-empty hidden>${M(u("graph.empty"))}</div>`,this.body=e.querySelector("[data-graph-body]"),this.svg=e.querySelector("[data-graph-svg]"),this.rowsHost=e.querySelector("[data-graph-rows]"),this.empty=e.querySelector("[data-graph-empty]"),this.rowsHost.addEventListener("click",this.onRowsClick),this.root.addEventListener("keydown",this.onRootKeyDown),typeof ResizeObserver=="function"&&(this.resizeObserver=new ResizeObserver(()=>this.scheduleDraw()),this.resizeObserver.observe(this.rowsHost))}dispose(){this.disposed=!0,this.frame!==0&&(window.cancelAnimationFrame(this.frame),this.frame=0),this.resizeObserver?.disconnect(),this.resizeObserver=null,this.rowsHost.removeEventListener("click",this.onRowsClick),this.root.removeEventListener("keydown",this.onRootKeyDown)}resetTransient(){this.open.clear(),this.filesOpen.clear(),this.attempts.clear()}update(e){if(this.disposed)return;this.state=e,this.lang=Ve();let i=e.nodes;this.assignment=sr(i,e.edges);let n=new Map(i.map(a=>[a.id,a])),r=(this.assignment?.nodes??[]).map(a=>n.get(a.id)).filter(a=>!!a),o=r.length>0?r:i;this.empty.hidden=i.length>0,this.empty.textContent=u("graph.empty"),this.body.hidden=i.length===0,this.rowsHost.innerHTML=o.map(a=>this.renderRow(a,this.assignment?.byId.get(a.id)?.lane??0,e.brain.state)).join("");for(let a of this.open)this.syncOpenState(a);this.scheduleDraw()}renderRow(e,i,n){let r=this.open.has(e.id),o=rl(e,this.attempts),a=o.node,s=xr(a.files),l=this.assignment?.byId.get(e.id),d=e.id==="brain",p=nl(a),h=p>0?el(p,Date.now()/1e3,this.lang):"",g=p>0?Qs(p):"",f=d?Xs(n):null,m=f?.label??vr(a),v=f?`gi-graph-status is-brain${f.className}`:`gi-graph-status is-${a.tone}${e.attention.active?" is-alert":""}`;return`<div class="${["gi-graph-row",r?"is-open":"",d?"is-brain":"",l?.active?"is-active":"",l?.alert&&!d?"is-alert":"",l?.resolvedFailure?"is-resolved-failure":"",l?.settled?"is-settled":""].filter(Boolean).join(" ")}" data-graph-row="${M(e.id)}" data-graph-lane="${i}" style="--graph-lane:${i}">
      <button class="gi-graph-row-head" type="button" data-graph-toggle="${M(e.id)}" aria-expanded="${r}">
        <span class="gi-graph-title" title="${M(e.title)}">${M(d?u("graph.trunk"):e.title)}</span>
        <span class="gi-graph-chevron" aria-hidden="true">${r?"\u25B4":"\u25BE"}</span>
        <span class="gi-graph-meta">
          <span class="gi-graph-engine" data-provider="${M(e.provider)}" title="${M($e(e.provider))}">${M(e.subtitle||$e(e.provider))}</span>
          <span class="${v}">${M(m)}</span>
          <span class="gi-graph-elapsed mono">${Zs(a.elapsedSec)}</span>
          ${h?`<span class="gi-graph-time mono" title="${M(g)}">${M(h)}</span>`:""}
          <span class="gi-graph-diff mono">+${s.add} <em>-${s.del}</em></span>
          ${e.attemptCount>1?`<span class="gi-graph-retry mono" title="${M(u("graph.runsTitle",{n:e.attemptCount}))}">${M(u("graph.runs",{n:e.attemptCount}))}</span>`:""}
        </span>
      </button>
      ${cl(a,o.index,r,this.filesOpen.has(e.id))}
    </div>`}revealTask(e){if(this.disposed)return;this.open.add(e),this.syncOpenState(e);let i=this.rowsHost.querySelector(`[data-graph-row="${CSS.escape(e)}"]`);i&&(i.classList.add("is-revealed"),window.setTimeout(()=>i.classList.remove("is-revealed"),1600),this.scheduleDraw(),i.scrollIntoView({behavior:"smooth",block:"nearest"}))}syncOpenState(e){let i=this.rowsHost.querySelector(`[data-graph-row="${CSS.escape(e)}"]`);if(!i)return;let n=this.open.has(e);i.classList.toggle("is-open",n);let r=i.querySelector("[data-graph-toggle]");r&&r.setAttribute("aria-expanded",String(n));let o=i.querySelector("[data-graph-accordion]");o&&(o.hidden=!n);let a=i.querySelector(".gi-graph-chevron");a&&(a.textContent=n?"\u25B4":"\u25BE"),this.scheduleDraw()}scheduleDraw(){this.disposed||this.frame!==0||(this.frame=window.requestAnimationFrame(()=>{this.frame=0,this.draw()}))}rowMetrics(){let e=this.rowsHost.getBoundingClientRect().top;return[...this.rowsHost.querySelectorAll("[data-graph-row]")].map(i=>{let n=i.getBoundingClientRect(),o=i.querySelector("[data-graph-row-head]")?.getBoundingClientRect();return{id:i.dataset.graphRow??"",top:n.top-e,height:n.height,headerHeight:o&&o.height>0?o.height:void 0}})}draw(){if(this.disposed)return;let e=this.assignment;if(!e)return;let i=this.rowMetrics(),n=new Map(i.map(d=>[d.id,d])),r=Math.max(1,this.rowsHost.scrollHeight||this.rowsHost.clientHeight,Oi(i),hr(i,e)),o=mr(e.laneCount);this.body.style.setProperty("--graph-track-width",`${o}px`),this.svg.setAttribute("width",String(o)),this.svg.setAttribute("height",String(r)),this.svg.setAttribute("viewBox",`0 0 ${o} ${r}`);let a=(d,p,h)=>d===0?"var(--gi-accent, #60a5fa)":h||Dt(p??d-1),s=dl(e,i,a),l=new Map;for(let d of e.nodes){let p=n.get(d.id);if(!p)continue;let h=de(p);l.set(d.id,h);let g=me(d.lane),f=d.id==="brain"?5.5:d.alert?4.5:d.settled?3.4:4,m=["gi-lane-node",d.id==="brain"?"is-brain":"",d.active?"is-active":"",d.alert?"is-alert":"",d.settled?"is-settled":"",d.resolvedFailure?"is-resolved-failure":""].filter(Boolean).join(" ");s.push(`<circle class="${m}" cx="${g}" cy="${h.toFixed(1)}" r="${f}" style="--lane-color:${a(d.lane,d.colorIndex,d.color)}"></circle>`),d.active&&s.push(`<circle class="gi-lane-pulse" cx="${g}" cy="${h.toFixed(1)}" r="${f+3.5}" style="--lane-color:${a(d.lane,d.colorIndex,d.color)}"></circle>`),d.alert&&s.push(`<circle class="gi-lane-alert-ring" cx="${g}" cy="${h.toFixed(1)}" r="${f+3}" style="--lane-color:${a(d.lane,d.colorIndex,d.color)}"></circle>`)}this.svg.innerHTML=s.join("")}async onClick(e){let i=e.target;if(!(i instanceof HTMLElement))return;let n=i.closest("[data-graph-toggle]");if(n?.dataset.graphToggle){e.preventDefault();let l=n.dataset.graphToggle,d=br(this.open,l);this.open.clear();for(let p of d)this.open.add(p);this.syncOpenState(l);return}let r=i.closest("[data-graph-files-toggle]");if(r?.dataset.graphFilesToggle){e.preventDefault();let l=r.dataset.graphFilesToggle;this.filesOpen.has(l)?this.filesOpen.delete(l):this.filesOpen.add(l),this.open.add(l),this.rerenderRow(l);return}let o=i.closest("[data-graph-attempt]");if(o?.dataset.graphAttempt!==void 0){let d=o.closest("[data-graph-row]")?.dataset.graphRow,p=Number(o.dataset.graphAttempt);d&&Number.isFinite(p)&&(this.attempts.set(d,p),this.open.add(d),this.rerenderRow(d));return}let a=i.closest("[data-graph-file]");if(a?.dataset.graphFile){let l=a.closest("[data-graph-row]"),d=l?.dataset.graphRow?this.state?.nodes.find(h=>h.id===l.dataset.graphRow):null,p=d?.effectiveCwd||d?.projectRoot||this.state?.context.activeProjectRoot||this.state?.projectRoot||null;try{this.adapter?.openFile?await this.adapter.openFile(a.dataset.graphFile,p):this.adapter?.openFileDiff&&await this.adapter.openFileDiff(a.dataset.graphFile)}catch{}return}let s=i.closest("[data-graph-dismiss]");if(s?.dataset.graphDismiss&&this.adapter?.dismissAttention){s.setAttribute("disabled","");try{await this.adapter.dismissAttention(s.dataset.graphDismiss),this.onNotify?.(u("popover.attentionResolved"))}catch{s.removeAttribute("disabled")}}}rerenderRow(e){this.lang=Ve();let i=this.state?.nodes.find(s=>s.id===e),n=this.rowsHost.querySelector(`[data-graph-row="${CSS.escape(e)}"]`);if(!i||!n)return;let r=this.assignment?.byId.get(e)?.lane??0,o=document.createElement("div");o.innerHTML=this.renderRow(i,r,this.state?.brain.state??"idle");let a=o.firstElementChild;a&&(n.replaceWith(a),this.syncOpenState(e))}};function kr(t){let e=t?.settings?.language;return e==="zh"||e==="en"?e:"auto"}function Hi(t){return t==="auto"||t==="zh"||t==="en"?t:null}function yr(t){return u(`settings.granularity.hint.${t}`)}function pl(){return(typeof document<"u"?document.documentElement.dataset.theme:"")==="light"?u("settings.appearance.light"):u("settings.appearance.dark")}function Ee(t,e,i=""){return`<section class="gi-settings-section">${i}<div class="gi-settings-section-head"><h3>${M(t)}</h3></div>${e}</section>`}function gl(t){let e=t.envOverrides?.delegationGranularity,i=["coarse","balanced","fine"].map(r=>`<button class="gi-seg-btn${t.delegationGranularity===r?" is-active":""}" type="button" role="radio" aria-checked="${t.delegationGranularity===r}" aria-disabled="${!!e}" data-gran-opt="${r}"${e?" disabled":""}>${M(u(`settings.granularity.${r}`))}</button>`).join(""),n=e?u("settings.env.locked",{env:e}):yr(t.delegationGranularity);return Ee(u("settings.granularity.title"),`<div class="gi-seg-control" role="radiogroup" data-env-locked="${M(e??"")}">${i}</div>
     <p class="gi-settings-hint" data-gran-hint>${M(n)}</p>`)}function ul(t){let e=t.envOverrides?.strictDelegate,i=t.envOverrides?.pollGuardEnabled,n=(r,o,a,s)=>`<div class="gi-settings-line gi-settings-guard" data-guard-row="${r}">
      <span>${M(o)}</span>
      <button class="gi-switch${a?" is-on":""}" type="button" role="switch" aria-checked="${a}" data-setting="${r}" aria-label="${M(o)}"${s?" disabled":""}><span></span></button>
    </div>
    ${s?`<p class="gi-settings-hint">${M(u("settings.env.locked",{env:s}))}</p>`:""}`;return Ee(u("settings.guards.title"),`<div class="gi-settings-guards">
      ${n("strict-delegate",u("settings.guards.strict"),t.strictDelegate!==!1,e)}
      ${n("poll-guard",u("settings.guards.poll"),t.pollGuardEnabled!==!1,i)}
    </div>
    <p class="gi-settings-hint">${M(u("settings.guards.hint"))}</p>`)}function hl(){return`<div class="gi-settings-reset" data-settings-reset>
    <button class="gi-btn gi-settings-danger" type="button" data-reset-defaults>${M(u("settings.reset.button"))}</button>
    <p class="gi-settings-hint">${M(u("settings.reset.hint"))}</p>
  </div>`}function ml(t){return Ee(u("settings.context.title"),`<div class="gi-range-row">
      <label for="gi-warn-pct">${M(u("settings.context.warn"))}</label>
      <input id="gi-warn-pct" type="range" min="30" max="90" step="1" value="${t.contextWarnPct}" data-range="warn" />
      <output class="mono" data-output="warn">${t.contextWarnPct}%</output>
    </div>
    <div class="gi-range-row">
      <label for="gi-critical-pct">${M(u("settings.context.critical"))}</label>
      <input id="gi-critical-pct" type="range" min="40" max="98" step="1" value="${t.contextCriticalPct}" data-range="critical" />
      <output class="mono" data-output="critical">${t.contextCriticalPct}%</output>
    </div>
    <p class="gi-settings-hint">${M(u("settings.context.hint"))}</p>`)}function fl(t){return Ee(u("settings.ttl.title"),`<div class="gi-settings-line">
      <span>${M(u("settings.ttl.enable"))}</span>
      <button class="gi-switch${t.ttlWarningEnabled?" is-on":""}" type="button" role="switch" aria-checked="${t.ttlWarningEnabled}" data-setting="ttl"><span></span></button>
    </div>
    <div class="gi-range-row">
      <label for="gi-ttl-minutes">${M(u("settings.ttl.minutes"))}</label>
      <input id="gi-ttl-minutes" type="range" min="1" max="30" step="1" value="${t.ttlWarningMinutes}" data-range="ttl-minutes" ${t.ttlWarningEnabled?"":"disabled"} />
      <output class="mono" data-output="ttl-minutes">${t.ttlWarningMinutes}m</output>
    </div>
    <p class="gi-settings-hint">${M(u("settings.ttl.hint"))}</p>`)}function bl(t){let e=t.settings.envOverrides?.defaultExecutor,n=(t.executors.length>0?t.executors:["dsh","claude","codex"].map(o=>({name:o,available:!1,path:"",version:"",isDefault:o===t.settings.defaultExecutor}))).map(o=>{let a=o.name===t.settings.defaultExecutor,s=o.name==="dsh"?"DSH":o.name==="claude"?"Claude Code":o.name==="codex"?"Codex":o.name,l=a?`<span class="gi-agent-default is-active" data-executor-active="${M(o.name)}" title="${M(u("settings.agents.defaultActive"))}" aria-label="${M(u("settings.agents.defaultActive"))}">${M(u("settings.agents.defaultActive"))}</span>`:`<button class="gi-agent-default is-action" type="button" data-executor="${M(o.name)}" ${o.available&&!e?"":"disabled"} aria-pressed="false">${M(u("settings.agents.setDefault"))}</button>`;return`<div class="gi-agent-row${o.available?"":" is-missing"}" data-executor-row="${M(o.name)}">
        <span class="gi-agent-dot${o.available?" is-on":""}" aria-hidden="true"></span>
        <span class="gi-agent-name">${M(s)}</span>
        <span class="gi-badge${o.available?" is-ok":" is-muted"}">${M(o.available?u("settings.agents.available"):u("settings.agents.unavailable"))}</span>
        <span class="gi-agent-version mono">${o.version?`${M(u("settings.agents.version"))} ${M(o.version)}`:""}</span>
        ${l}
      </div>`}).join(""),r=e?u("settings.env.locked",{env:e}):u("settings.agents.defaultHint");return Ee(u("settings.agents.title"),`<div class="gi-agent-list">${n}</div>
     <div class="gi-agent-foot" data-env-locked="${M(e??"")}">
      <span class="gi-settings-hint">${M(r)}</span>
      <button class="gi-btn gi-settings-secondary" type="button" data-probe>${M(u("common.recheck"))}</button>
     </div>`)}function vl(t){let e=t.sidebarTitleStatus!==!1,i=t.envOverrides?.sidebarTitleStatus;return Ee(u("settings.sidebar.title"),`<div class="gi-settings-line gi-settings-sidebar-title">
      <span>${M(u("settings.sidebar.toggle"))}</span>
      <button class="gi-switch${e?" is-on":""}" type="button" role="switch" aria-checked="${e}" data-setting="sidebar-title" aria-label="${M(u("settings.sidebar.toggle"))}"${i?" disabled":""}><span></span></button>
    </div>
    <p class="gi-settings-hint">${M(i?u("settings.env.locked",{env:i}):u("settings.sidebar.hint"))}</p>`)}function xl(t){let e=t.developerToolsEnabled===!0;return Ee(u("settings.developer.title"),`<div class="gi-settings-line gi-settings-developer">
      <span>${M(u("settings.developer.showTabs"))}</span>
      <button class="gi-switch${e?" is-on":""}" type="button" role="switch" aria-checked="${e}" data-setting="developer-tools" aria-label="${M(u("settings.developer.showTabs"))}"><span></span></button>
    </div>
    <p class="gi-settings-hint">${M(u("settings.developer.hint"))}</p>`)}function Fe(t,e,i){if(!(e instanceof Element))return null;let n=e.closest(i);return!n||n===t?null:t.contains(n)?n:null}function kl(t){let i=[{value:"auto",label:u("settings.language.auto")},{value:"zh",label:u("settings.language.zh")},{value:"en",label:u("settings.language.en")}].map(n=>`<button class="gi-seg-btn${t.language===n.value?" is-active":""}" type="button" role="radio" aria-checked="${t.language===n.value}" data-language="${n.value}">${M(n.label)}</button>`).join("");return Ee(u("settings.language.title"),`<div class="gi-seg-control" role="radiogroup">${i}</div>
     <p class="gi-settings-hint">${M(u("settings.language.hint"))}</p>`)}function yl(t,e=""){let i={delegationGranularity:"balanced",defaultExecutor:"dsh",strictDelegate:!0,pollGuardEnabled:!0,contextWarnPct:60,contextCriticalPct:80,ttlWarningEnabled:!0,ttlWarningMinutes:5,language:"auto",theme:"auto",developerToolsEnabled:!1,sidebarTitleStatus:!0,envOverrides:{}},n=t?.settings??i,r=t??{settings:n,executors:[]};return`<div class="gi-settings-panel" data-settings-view role="dialog" aria-modal="true" aria-label="${M(u("settings.title"))}">
    <header class="gi-settings-top">
      <button class="gi-settings-back" type="button" data-settings-back>${M(u("view.back"))}</button>
      <div class="gi-settings-title">
        <strong>${M(u("settings.title"))}</strong>
        <span>${M(u("settings.subtitle"))}</span>
      </div>
    </header>
    ${e?`<div class="gi-settings-error" role="alert" data-settings-error>${M(e)}</div>`:""}
    <div class="gi-settings-body">
      ${Ee(u("settings.appearance.title"),`<div class="gi-appearance-auto" data-appearance-auto>
          <span class="gi-theme-dot" aria-hidden="true"></span>
          <span>${M(u("settings.appearance.auto",{theme:pl()}))}</span>
        </div>
        <p class="gi-settings-hint">${M(u("settings.appearance.hint"))}</p>`)}
      ${gl(n)}
      ${ul(n)}
      ${ml(n)}
      ${fl(n)}
      ${bl(r)}
      ${kl(n)}
      ${vl(n)}
      ${xl(n)}
      ${hl()}
    </div>
  </div>`}var Ni=4e3,Gt={delegation_granularity:"delegationGranularity",default_executor:"defaultExecutor",strict_delegate:"strictDelegate",poll_guard_enabled:"pollGuardEnabled",developer_tools_enabled:"developerToolsEnabled",context_warn_pct:"contextWarnPct",context_critical_pct:"contextCriticalPct",ttl_warning_enabled:"ttlWarningEnabled",ttl_warning_minutes:"ttlWarningMinutes",language:"language",theme:"theme",sidebar_title_status:"sidebarTitleStatus"};function wl(t,e,i=Date.now(),n=Ni,r=!1){if(e.size===0)return t;let o={...t},a=!1;for(let[s,l]of e)!r&&i-l.at>=n||(o[s]=l.value,a=!0);return a?o:t}var Ut=class{host;options;state=null;open=!1;signature="";warnPct=60;criticalPct=80;mutating=0;errorMessage="";resetTimer;mutationSequence=0;fieldGeneration=new Map;optimistic=new Map;unsubscribeLanguage;constructor(e,i){this.host=e,this.options=i,this.host.hidden=!0,this.host.addEventListener("click",n=>{this.onClick(n)}),this.host.addEventListener("input",n=>this.onInput(n)),this.host.addEventListener("change",n=>{this.onChange(n)}),this.unsubscribeLanguage=xt(()=>{this.open&&(this.signature="",this.render())})}dispose(){this.unsubscribeLanguage(),this.disarmResetConfirmation()}get isOpen(){return this.open}show(e){this.open=!0,this.host.hidden=!1,this.update(e),this.host.querySelector("[data-settings-back]")?.focus({preventScroll:!0})}hide(){this.open=!1,this.host.hidden=!0,this.disarmResetConfirmation()}toggle(e){this.open?this.hide():this.show(e)}guardState(e){if(!e)return e;let i=Date.now(),n=wl(e.settings,this.optimistic,i,Ni,this.mutating>0);for(let[r,o]of this.optimistic){let a=JSON.stringify(e.settings[r])===JSON.stringify(o.value),s=this.mutating===0&&i-o.at>=Ni;(a||s)&&this.optimistic.delete(r)}return n===e.settings?e:{...e,settings:n}}update(e){this.state=this.guardState(e),this.render()}render(){if(!this.open)return;this.warnPct=this.state?.settings.contextWarnPct??this.warnPct,this.criticalPct=this.state?.settings.contextCriticalPct??this.criticalPct;let e=JSON.stringify({settings:this.state?.settings??null,executors:this.state?.executors??null,theme:typeof document<"u"?document.documentElement.dataset.theme??"":"",error:this.errorMessage});e!==this.signature&&(this.signature=e,this.host.innerHTML=yl(this.state,this.errorMessage))}markOptimistic(e){let i=Date.now();for(let[n,r]of Object.entries(e)){let o=Gt[n];o&&this.optimistic.set(o,{value:r,at:i})}if(this.state){let n={...this.state.settings};for(let[r,o]of Object.entries(e)){let a=Gt[r];a&&(n[a]=o)}this.state={...this.state,settings:n}}this.signature="",this.render()}values(){let e=this.host.querySelector('[data-range="warn"]'),i=this.host.querySelector('[data-range="critical"]');return At(Number(e?.value??this.warnPct),Number(i?.value??this.criticalPct))}onInput(e){let i=e.target;if(!(i instanceof HTMLInputElement))return;let n=i.dataset.range;if(!n)return;n==="warn"&&(this.warnPct=Number(i.value)),n==="critical"&&(this.criticalPct=Number(i.value));let r=this.host.querySelector(`[data-output="${n}"]`);r&&(r.textContent=n==="ttl-minutes"?`${i.value}m`:`${i.value}%`)}reportFailure(e){let i=e instanceof Error?e.message:typeof e=="string"?e:"";this.errorMessage=i,this.options.notify?.(i?u("settings.rejected",{error:i}):u("settings.failed"))}async persist(e,i){if(!this.options.updateSettings){this.options.notify?.(u("settings.failed"));return}let n=Object.keys(e).map(l=>Gt[l]).filter(l=>!!l),r=new Map;for(let l of n)r.set(l,this.state?.settings[l]);let o=kr(this.state),a=Hi(e.language),s=++this.mutationSequence;for(let l of n)this.fieldGeneration.set(l,s);this.errorMessage="",this.markOptimistic(e),a&&Le(a),this.mutating+=1;try{let l=await this.options.updateSettings(e),d=null;if(l?.settings){let p=Date.now(),h=this.state?{...this.state.settings}:null;for(let[g,f]of Object.entries(l.settings)){let m=Gt[g]??g,v=this.fieldGeneration.get(m);v!==void 0&&v>s||(this.optimistic.set(m,{value:f,at:p}),h&&m in h&&(h[m]=f),m==="language"&&(d=Hi(f)))}h&&this.state&&(this.state={...this.state,settings:h})}if(a){let p=d??a,h=this.fieldGeneration.get("language");(h===void 0||h<=s)&&(Le(p),nt(p))}this.errorMessage="",this.options.notify?.(i??u("settings.saved"))}catch(l){let d=this.state?{...this.state.settings}:null,p=!1;for(let h of n){let g=this.fieldGeneration.get(h);g!==void 0&&g>s||(this.optimistic.delete(h),d&&r.has(h)&&(d[h]=r.get(h)),h==="language"&&(p=!0))}d&&this.state&&(this.state={...this.state,settings:d}),p&&Le(o),this.reportFailure(l)}finally{this.mutating=Math.max(0,this.mutating-1),this.signature="",this.render()}}async resetToDefaults(){let e=this.options.resetSettings;if(!e){this.options.notify?.(u("settings.failed"));return}let i=kr(this.state);this.errorMessage="",this.mutating+=1;try{let n=await e(),r=n?.state??null,o=r?.settings??null,a=zn(n?.settings),s=Object.keys(a).length>0;if(o===null&&!s){this.reportFailure(new Error(u("settings.resetNoResult")));return}if(this.state){let l=o!==null?{...o}:{...this.state.settings,...a};this.state=r?{...r,settings:l}:{...this.state,settings:l},this.optimistic.clear();let d=Hi(l.language);d&&(Le(d),nt(d))}this.errorMessage="",this.signature="",this.render(),this.options.notify?.(u("settings.reset.done"))}catch(n){this.state&&(this.state={...this.state,settings:{...this.state.settings,language:i}},Le(i)),this.reportFailure(n)}finally{this.mutating=Math.max(0,this.mutating-1),this.signature="",this.render()}}disarmResetConfirmation(e){this.resetTimer!==void 0&&(clearTimeout(this.resetTimer),this.resetTimer=void 0);let i=e??this.host.querySelector('button[data-reset-defaults][data-confirming="true"]');i&&(i.removeAttribute("data-confirming"),i.textContent=u("settings.reset.button"))}armResetConfirmation(e){this.disarmResetConfirmation(e),e.setAttribute("data-confirming","true"),e.textContent=u("settings.reset.confirm"),this.resetTimer=setTimeout(()=>this.disarmResetConfirmation(),8e3);let i=n=>{n.key==="Escape"&&(n.stopPropagation(),this.disarmResetConfirmation(e))};e.addEventListener("keydown",i,{once:!0}),e.addEventListener("blur",()=>this.disarmResetConfirmation(e),{once:!0})}async onChange(e){let i=e.target;if(!(i instanceof HTMLInputElement))return;let n=i.dataset.range;if(n==="warn"||n==="critical"){let r=this.values();this.warnPct=r.warn,this.criticalPct=r.critical;let o=this.host.querySelector('[data-range="warn"]'),a=this.host.querySelector('[data-range="critical"]');o&&(o.value=String(r.warn)),a&&(a.value=String(r.critical));let s=this.host.querySelector('[data-output="warn"]'),l=this.host.querySelector('[data-output="critical"]');s&&(s.textContent=`${r.warn}%`),l&&(l.textContent=`${r.critical}%`),await this.persist({context_warn_pct:r.warn,context_critical_pct:r.critical});return}if(n==="ttl-minutes"){let r=Math.min(30,Math.max(1,Number(i.value)));await this.persist({ttl_warning_minutes:r})}}async onClick(e){let i=e.target;if(!(i instanceof HTMLElement))return;if(!Fe(this.host,i,"button[data-reset-defaults]")){let p=this.host.querySelector('button[data-reset-defaults][data-confirming="true"]');p&&this.disarmResetConfirmation(p)}if(Fe(this.host,i,"button[data-settings-back]")){this.hide(),this.options.onBack?.();return}let n=this.host,r=Fe(n,i,"button[data-gran-opt]");if(r?.dataset.granOpt){if(this.state?.settings.envOverrides?.delegationGranularity)return;let p=r.dataset.granOpt;for(let g of this.host.querySelectorAll("[data-gran-opt]"))g.classList.toggle("is-active",g===r),g.setAttribute("aria-checked",String(g===r));let h=this.host.querySelector("[data-gran-hint]");h&&(h.textContent=yr(p)),await this.persist({delegation_granularity:p});return}let o=Fe(n,i,"button[data-language]");if(o?.dataset.language){let p=o.dataset.language;await this.persist({language:p});return}let a=Fe(n,i,"button[data-executor]");if(a?.dataset.executor&&!a.disabled){if(this.state?.settings.envOverrides?.defaultExecutor)return;await this.persist({default_executor:a.dataset.executor});return}let s=Fe(n,i,"button[data-probe]");if(s){s.setAttribute("disabled",""),s.textContent=u("settings.probing");try{let p=await this.options.probeExecutors?.();p&&this.state&&(this.state={...this.state,executors:p},this.signature="",this.render()),this.options.notify?.(u("settings.probed"))}catch{this.options.notify?.(u("settings.failed"))}finally{let p=this.host.querySelector("[data-probe]")??s;p.removeAttribute("disabled"),p.textContent=u("common.recheck")}return}let l=Fe(n,i,"button[data-setting]");if(l?.dataset.setting==="sidebar-title"){if(this.state?.settings.envOverrides?.sidebarTitleStatus||l.disabled)return;let p=l.getAttribute("aria-checked")!=="true";l.setAttribute("aria-checked",String(p)),l.classList.toggle("is-on",p),this.options.onSettingChange?.({sidebar_title_status:p}),await this.persist({sidebar_title_status:p});return}if(l?.dataset.setting==="developer-tools"){let p=l.getAttribute("aria-checked")!=="true";l.setAttribute("aria-checked",String(p)),l.classList.toggle("is-on",p),this.options.onSettingChange?.({developer_tools_enabled:p}),await this.persist({developer_tools_enabled:p});return}if(l?.dataset.setting==="ttl"){let p=l.getAttribute("aria-checked")!=="true";l.setAttribute("aria-checked",String(p)),l.classList.toggle("is-on",p);let h=this.host.querySelector('[data-range="ttl-minutes"]');h&&(h.disabled=!p),await this.persist({ttl_warning_enabled:p});return}if(l?.dataset.setting==="strict-delegate"){if(this.state?.settings.envOverrides?.strictDelegate)return;let p=l.getAttribute("aria-checked")!=="true";l.setAttribute("aria-checked",String(p)),l.classList.toggle("is-on",p),await this.persist({strict_delegate:p});return}if(l?.dataset.setting==="poll-guard"){if(this.state?.settings.envOverrides?.pollGuardEnabled)return;let p=l.getAttribute("aria-checked")!=="true";l.setAttribute("aria-checked",String(p)),l.classList.toggle("is-on",p),await this.persist({poll_guard_enabled:p});return}let d=Fe(n,i,"button[data-reset-defaults]");if(d){if(d.getAttribute("data-confirming")!=="true"){this.armResetConfirmation(d);return}this.disarmResetConfirmation(d),await this.resetToDefaults();return}}};function wr(t){return(t??"").trim().replace(/\\/g,"/").replace(/\/+$/,"")}function Sl(t,e){let i=wr(e),n=wr(t.projectRoot);if(!n||!i||n===i)return"";let r=t.projectName.trim();if(r)return r;let o=n.split("/").filter(Boolean);return o[o.length-1]??""}function Cl(t,e){let i=t.recentSessions.map(n=>{let r=Sl(n,e);return`<button class="gi-unbound-session" type="button" data-unbound-session="${M(n.conversationId)}" data-unbound-project="${M(n.projectRoot)}">
        <span class="gi-unbound-session-title" title="${M(n.title)}">${M(n.title)}</span>
        ${r?`<span class="gi-unbound-session-project" title="${M(n.projectRoot)}">${M(r)}</span>`:""}
        ${n.jobCount>0?`<span class="gi-unbound-session-count mono">${M(u("session.jobCount",{n:n.jobCount}))}</span>`:""}
      </button>`}).join("");return`<section class="gi-unbound" data-unbound-card role="status" aria-live="polite">
    <div class="gi-unbound-pulse" aria-hidden="true"><span></span></div>
    <h2 class="gi-unbound-title">${M(u("unbound.title"))}</h2>
    <p class="gi-unbound-body">${M(u("unbound.body"))}</p>
    <p class="gi-unbound-listening mono">${M(u("unbound.listening"))}</p>
    ${i?`<div class="gi-unbound-pick">${M(u("unbound.pick"))}</div><div class="gi-unbound-list">${i}</div>`:""}
  </section>`}function Tl(){return{conversationId:"",hasData:!1,tokens:0,windowLimit:512e3,usedPct:0,warnLine:15e4,reservePct:5,cacheHit:null,cacheDrop:!1,latestColdStart:!1,ttlRisk:!1,ttlLeftSec:0,idleSec:null,segments:[],turns:[],turnSource:"none",compactAt:null,compactionCount:0,settings:{},totalUsedTokens:0,buckets:[],turnSummary:{},ttlWarningEnabled:!0,ttlWindowSec:300,ttlRemainingSec:0,warnPct:60,criticalPct:80,activeProjectRoot:"",sessionUsage:{totalTokens:0,cachedTokens:0,uncachedInputTokens:0,outputTokens:0,cacheHitRate:null,calls:0,hasData:!1},mainSessionUsage:{totalTokens:0,cachedTokens:0,uncachedInputTokens:0,outputTokens:0,cacheHitRate:null,calls:0,hasData:!1}}}function Ml(){return{brainTokens:null,brainTurns:null,localTokens:0,localTurns:0,localCost:null,offloadPct:null,savedTokens:null,savedNote:""}}function Sr(){return{lifecycle:"idle",pulseText:u("live.idle"),pulseTip:"",granularity:"balanced",projectName:"",progress:"",capabilities:{dsh:!0,claude:!0,codex:!0,agentapi:!0},nodes:[],edges:[],hotspot:null,context:Tl(),ledger:Ml(),usage:{fiveHour:{tokens:0,cost:null},sinceReset:{tokens:0,cost:null}},degraded:!0,session:{conversationId:"",title:"",scoped:!1,source:"none",pinned:!1,unbound:!1,openedAt:null,recentSessions:[]},pendingCompletions:[],pendingCompletionsCount:0,scorecard:Gn(),brain:{state:"idle",brain_active:!1,brainActive:!1,active_subagents:0,activeSubagents:0,source:"idle",reason:null,cache_ttl_alert:!1,health_summary:{context_used_pct:0,context_warn_pct:60,context_critical_pct:80,cache_ttl_alert:!1,cache_ttl_warning_enabled:!0,active_subagents:0,attention_open_count:0,pending_completions_count:0}},settings:{delegationGranularity:"balanced",defaultExecutor:"dsh",strictDelegate:!0,pollGuardEnabled:!0,contextWarnPct:60,contextCriticalPct:80,ttlWarningEnabled:!0,ttlWarningMinutes:5,language:"auto",theme:"auto",developerToolsEnabled:!1,sidebarTitleStatus:!0,envOverrides:{}},executors:[],attentionOpenCount:0,projectRoot:""}}var qt=class{root;options;adapter;mode;state=null;language="zh";languageSetting="";pollTimer;slowTimer;polling=!1;destroyed=!1;onVisibility=()=>this.schedule();onResize=()=>this.syncNarrow();onRootKeyDown=e=>{e.key==="Escape"&&this.settings?.isOpen&&(e.preventDefault(),this.closeSettings())};onSettingsHostClick=e=>{e.target instanceof HTMLElement&&e.target.closest("[data-settings-back]")&&this.settings?.hide()};onGraphToggleClick=e=>{e.preventDefault(),this.setGraphOpen(!this.graphOpen)};onUnboundClick=e=>{let i=e.target;if(!(i instanceof HTMLElement))return;let n=i.closest("[data-unbound-session]"),r=n?.dataset.unboundSession;r&&(e.preventDefault(),this.options.onSelectConversation?.(r,n?.dataset.unboundProject||null))};resizeObserver=null;unsubscribeLanguage;scorecardEl;unboundEl;starHost;graphHost;graphSection;graphToggle;graphMeta;graphTitle;graphChevron;settingsHost;toast;star=null;graph=null;settings=null;toastTimer;unboundSignature="";scorecardSignature="";graphOpen=!0;displayedConversationId="";constructor(e,i){this.root=e,this.options=i,this.adapter=i.adapter,this.mode=i.mode,i.projectRoot&&(this.root.dataset.projectRoot=i.projectRoot),this.build(),this.bind(),this.unsubscribeLanguage=xt(()=>{this.state&&this.renderContent(this.state)}),this.update(Sr()),this.options.manualPolling||(this.refresh(),this.schedule())}build(){let e=this.root;e.classList.add("gi-cockpit",`is-${this.mode}`),e.innerHTML=`
      <div class="${this.mode==="embedded"?"gi-embedded-shell":"gi-dock"}">
        <div class="gi-page" data-drawer-body>
          <div class="gi-unbound-host" data-page-unbound hidden></div>
          <div class="gi-scorecard-slot" data-page-scorecard></div>
          <div class="gi-page-topo" data-page-topo></div>
          <section class="gi-inline-graph" data-inline-graph>
            <button class="gi-inline-graph-head" type="button" data-graph-accordion-toggle aria-expanded="true">
              <span class="gi-inline-graph-title" data-graph-accordion-title>\u2387 ${u("graph.title")}</span>
              <span class="gi-inline-graph-meta mono" data-graph-accordion-meta></span>
              <span class="gi-inline-graph-chevron" data-graph-accordion-chevron aria-hidden="true">\u25B4</span>
            </button>
            <div class="gi-page-graph" data-page-graph hidden></div>
          </section>
        </div>
      </div>
      <div class="gi-settings-host" data-settings-host hidden></div>
      <div class="gi-toast" data-toast role="status" aria-live="polite" hidden></div>`;let i=n=>e.querySelector(n);this.scorecardEl=i("[data-page-scorecard]"),this.unboundEl=i("[data-page-unbound]"),this.starHost=i("[data-page-topo]"),this.graphHost=i("[data-page-graph]"),this.graphSection=i("[data-inline-graph]"),this.graphToggle=i("[data-graph-accordion-toggle]"),this.graphMeta=i("[data-graph-accordion-meta]"),this.graphTitle=i("[data-graph-accordion-title]"),this.graphChevron=i("[data-graph-accordion-chevron]"),this.settingsHost=i("[data-settings-host]"),this.toast=i("[data-toast]"),this.star=new Ft(this.starHost,{adapter:this.adapter,compact:this.mode==="embedded",showFooter:!1,autoFocusHotspot:!1,onNotify:n=>this.showToast(n),onOpenFull:n=>this.openGraph(n),onReportPending:n=>this.applyPendingAction("report",n),onDismissPending:n=>this.applyPendingAction("dismiss",n)}),this.graph=new Bt(this.graphHost,{adapter:this.adapter,onNotify:n=>this.showToast(n)}),this.settings=new Ut(this.settingsHost,{updateSettings:this.adapter.updateSettings?n=>this.adapter.updateSettings(n):void 0,resetSettings:this.adapter.resetSettings?()=>this.adapter.resetSettings():void 0,probeExecutors:this.adapter.probeExecutors?async()=>{let n=await this.adapter.probeExecutors();return this.state&&(this.state={...this.state,executors:n}),n}:void 0,notify:n=>this.showToast(n),onBack:()=>this.closeSettings(),onSettingChange:n=>this.handleSettingsChange(n)}),this.settingsHost.addEventListener("click",this.onSettingsHostClick),this.unboundEl.addEventListener("click",this.onUnboundClick),Ze(e),this.syncNarrow()}bind(){this.root.addEventListener("keydown",this.onRootKeyDown),this.graphToggle.addEventListener("click",this.onGraphToggleClick),document.addEventListener("visibilitychange",this.onVisibility),window.addEventListener("resize",this.onResize),typeof ResizeObserver=="function"&&(this.resizeObserver=new ResizeObserver(()=>this.syncNarrow()),this.resizeObserver.observe(this.root)),this.syncNarrow()}handleSettingsChange(e){if(this.state){if("developer_tools_enabled"in e){let i=e.developer_tools_enabled===!0;this.state={...this.state,settings:{...this.state.settings,developerToolsEnabled:i}}}if("sidebar_title_status"in e){let i=e.sidebar_title_status===!0;this.state={...this.state,settings:{...this.state.settings,sidebarTitleStatus:i}}}this.options.onSettingsChanged?.(e)}}syncNarrow(){let e=this.root.getBoundingClientRect().width||window.innerWidth;this.root.classList.toggle("is-narrow",e<560)}schedule(){if(!(this.destroyed||this.options.manualPolling)){if(this.pollTimer!==void 0&&window.clearTimeout(this.pollTimer),this.slowTimer!==void 0&&window.clearTimeout(this.slowTimer),this.pollTimer=void 0,this.slowTimer=void 0,document.hidden){this.slowTimer=window.setTimeout(()=>{this.refresh()},Math.max(this.options.pollMs??2500,1e4));return}this.pollTimer=window.setTimeout(()=>{this.refresh()},this.options.pollMs??2500)}}async refresh(){if(!(this.destroyed||this.polling)){this.polling=!0;try{let e=await this.adapter.fetchState();this.update(e??Sr())}catch{this.markDegraded()}finally{this.polling=!1,this.schedule()}}}markDegraded(){this.root.classList.add("is-degraded"),this.showToast(u("common.loading"))}update(e){if(this.destroyed)return;let i=e.session.conversationId||e.context.conversationId;this.displayedConversationId!==""&&i!==""&&i!==this.displayedConversationId&&(this.graphOpen=!0,this.star?.resetTransient(),this.graph?.resetTransient()),i&&(this.displayedConversationId=i);let r=this.settings?.guardState(e)??e;this.state=r,this.language=Le(r.settings.language),r.settings.language!==this.languageSetting&&(this.languageSetting=r.settings.language,nt(r.settings.language)),this.renderContent(r),this.settings?.update(e)}renderContent(e){let i=e.session.unbound===!0;if(this.root.classList.toggle("is-unbound",i),this.renderUnbound(e,i),i){this.graphSection.hidden=!0,this.starHost.hidden=!0,this.root.dataset.uiLanguage=Ve();return}this.graphSection.hidden=!1,this.starHost.hidden=!1,this.renderScorecard(e),this.star?.update(e),this.graph?.update(e),this.graphTitle.textContent=`\u2387 ${u("graph.title")}`,this.graphMeta.textContent=u("graph.taskCount",{n:e.nodes.filter(n=>n.id!=="brain").length}),this.applyView(),this.root.dataset.uiLanguage=Ve()}renderUnbound(e,i){if(!i){this.unboundSignature!==""&&(this.unboundSignature="",this.unboundEl.innerHTML="",this.unboundEl.hidden=!0);return}let n=Cl(e.session,this.options.projectRoot??null);n!==this.unboundSignature&&(this.unboundSignature=n,this.unboundEl.innerHTML=n),this.unboundEl.hidden=!1}renderScorecard(e){let i=Bn(e.scorecard.comparison);i!==this.scorecardSignature&&(this.scorecardSignature=i,this.scorecardEl.innerHTML=i)}applyView(){this.graphHost.hidden=!this.graphOpen,this.graphSection.classList.toggle("is-open",this.graphOpen),this.graphToggle.setAttribute("aria-expanded",String(this.graphOpen)),this.graphChevron.textContent=this.graphOpen?"\u25B4":"\u25BE",this.root.dataset.view=this.graphOpen?"graph":"star"}setGraphOpen(e){if(this.graphOpen===e){this.applyView();return}this.graphOpen=e,this.applyView(),e&&this.state&&this.graph?.update(this.state)}resetTransient(){this.graphOpen=!0,this.star?.resetTransient(),this.graph?.resetTransient(),this.applyView()}openGraph(e){if(!e){this.setGraphOpen(!this.graphOpen);return}this.setGraphOpen(!0),this.state&&this.graph?.update(this.state),this.graph?.revealTask(e)}setView(e){e!=="star"&&e!=="graph"||this.setGraphOpen(e==="graph")}getView(){return this.graphOpen?"graph":"star"}getLanguage(){return this.language}async applyPendingAction(e,i){if(i.length===0)return;let n=e==="report"?this.adapter.reportPending:this.adapter.dismissPending;if(!n)throw new Error("pending action unavailable");await n.call(this.adapter,i);let r=await this.adapter.fetchState();r?this.update(r):await this.refresh()}toggleSettings(e){if(!this.settings)return;let i=e??!this.settings.isOpen;i?this.settings.show(this.state):this.settings.hide(),this.root.classList.toggle("is-settings-open",i),this.options.onSettingsVisibilityChange?.(i)}isSettingsOpen(){return this.settings?.isOpen??!1}closeSettings(){this.settings?.hide(),this.root.classList.remove("is-settings-open"),this.options.onSettingsVisibilityChange?.(!1)}setProjectRoot(e){this.destroyed||(e?this.root.dataset.projectRoot=e:delete this.root.dataset.projectRoot)}showToast(e){e&&(this.toast.textContent=e,this.toast.hidden=!1,this.toastTimer!==void 0&&window.clearTimeout(this.toastTimer),this.toastTimer=window.setTimeout(()=>{this.toast.hidden=!0},2400))}dispose(){this.destroyed=!0,this.pollTimer!==void 0&&window.clearTimeout(this.pollTimer),this.slowTimer!==void 0&&window.clearTimeout(this.slowTimer),this.toastTimer!==void 0&&window.clearTimeout(this.toastTimer),this.root.removeEventListener("keydown",this.onRootKeyDown),this.graphToggle.removeEventListener("click",this.onGraphToggleClick),this.settingsHost.removeEventListener("click",this.onSettingsHostClick),document.removeEventListener("visibilitychange",this.onVisibility),window.removeEventListener("resize",this.onResize),this.resizeObserver?.disconnect(),this.resizeObserver=null,this.star?.dispose(),this.graph?.dispose(),this.settings?.dispose(),this.unsubscribeLanguage()}};var We=class{constructor(e,i,n){this.baseUrl=e;this.token=i;this.projectRoot=n}baseUrl;token;projectRoot;async request(e,i={}){let n={Accept:"application/json"};this.token&&(n.Authorization=`Bearer ${this.token}`),i.body&&(n["Content-Type"]="application/json");let r;try{r=await fetch(`${this.baseUrl.replace(/\/$/,"")}${e}`,{...i,headers:n})}catch(s){if(i.method&&i.method!=="GET")throw new Error(`Bridge request failed: ${s instanceof Error?s.message:String(s)}`);return null}let o=null,a=!1;try{o=await r.json(),a=!0}catch{a=!1}if(!r.ok){let s=o&&typeof o=="object"&&!Array.isArray(o)?o:{},l=typeof s.error=="string"&&s.error||typeof s.message=="string"&&s.message||`HTTP ${r.status}`;throw new Error(l)}return a?o:null}async fetchState(){let e=new URLSearchParams;this.projectRoot&&e.set("project_root",this.projectRoot),e.set("window","5h");let i=await this.request(`/api/state?${e.toString()}`);return i?tt(i):null}async setGranularity(e){await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"set_granularity",granularity:e})})}async cancelJob(e){await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"cancel",job_id:e})})}async getJobDetails(e){let i=await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"get_details",job_id:e,log_tail_lines:12})});if(!i)return null;let n=i.result;if(!n||typeof n!="object"||Array.isArray(n))return null;let r=n,o=r.git&&typeof r.git=="object"?r.git:{},a=o.changed_files??o.changedFiles??r.changed_files,s=Array.isArray(a)?a.map(d=>typeof d=="string"?d:"").filter(Boolean):void 0;return{summary:typeof r.last_message=="string"?r.last_message:typeof r.summary=="string"?r.summary:void 0,stdout_tail:typeof r.stdout_tail=="string"?r.stdout_tail:void 0,stderr_tail:typeof r.stderr_tail=="string"?r.stderr_tail:void 0,changed_files:s}}async updateMonitorSettings(e){await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"update_monitor_settings",settings:e})})}async updateSettings(e){let i=await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"update_settings",settings:e})}),n=i&&typeof i=="object"?i:{};if(n.ok===!1)throw new Error(typeof n.error=="string"?n.error:"Settings were rejected.");let r=i?tt(i):null;return r?{settings:r.settings,state:r}:{}}async resetSettings(){let e=await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"reset_settings"})}),i=e&&typeof e=="object"?e:{};if(i.ok===!1)throw new Error(typeof i.error=="string"?i.error:"Reset was rejected.");let n=e?tt(e):null;return n?{settings:n.settings,state:n}:{}}async dismissAttention(e){await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"dismiss_attention",job_id:e})})}async refresh(){await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"refresh"})})}};var Cr=`/* ============================================================
   GeminIron Cockpit \xB7 shared styles for the drawer and embedded modes.
   Host Antigravity theme tokens come from public CSS custom properties
   (\`--color-background-*\`, \`--color-text-*\`, \u2026) with obsidian/light fallbacks.
   Nothing here prefixes a global selector, so it is Shadow-DOM safe and
   inlined verbatim into \`dist/ui/cockpit-widget.js\`.
   ============================================================ */

.gi-cockpit {
  --gi-canvas: var(--color-background-primary, #0c0c0f);
  --gi-pill: var(--color-background-secondary, #141417);
  --gi-pill-hover: var(--color-background-tertiary, #1a1a1f);
  --gi-surface-raised: var(--color-background-secondary, #121215);
  --gi-surface-overlay: var(--color-background-elevated, #0d0d10);
  --gi-surface-control: var(--color-background-tertiary, #17171b);
  --gi-border: var(--color-border-primary, rgba(255, 255, 255, 0.08));
  --gi-border-strong: var(--color-border-secondary, rgba(255, 255, 255, 0.16));
  --gi-dot: color-mix(in srgb, var(--color-text-primary, #ffffff) 5%, transparent);
  --gi-ink: var(--color-text-primary, #ededf0);
  --gi-ink-soft: var(--color-text-secondary, #a3a3ad);
  --gi-ink-faint: var(--color-text-tertiary, #6b6b76);
  --gi-line: var(--color-border-secondary, rgba(255, 255, 255, 0.07));
  --gi-reserve: color-mix(in srgb, var(--color-text-primary, #ffffff) 11%, transparent);
  --gi-accent: #7c6bff;
  --gi-amber: #f59e0b;
  --gi-crimson: #ef4444;
  --gi-emerald: #10a37f;
  --gi-terracotta: #d97757;
  --gi-sky: #38bdf8;
  --gi-g1: #2979ff;
  --gi-g2: #ff3b30;
  --gi-g3: #ffd400;
  --gi-g4: #1ed760;
  --gi-mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace;
  --gi-font: ui-sans-serif, system-ui, -apple-system, "Segoe UI", "PingFang SC", "Noto Sans SC", sans-serif;
  --gi-ease: cubic-bezier(0.22, 0.61, 0.24, 1);
  /* 14px body baseline, 15px section titles, 12.5px secondary, 12px chips. */
  --gi-text-md: var(--font-text-md-size, 14px);
  --gi-text-lg: var(--font-text-lg-size, 15px);
  --gi-text-sm: var(--font-text-sm-size, 12.5px);
  --gi-text-xs: clamp(11.5px, var(--font-text-sm-size, 12px), 12.5px);
  --gi-shadow-drawer: 0 -18px 46px rgba(0, 0, 0, 0.55), 0 0 0 1px var(--gi-border-strong);
  --gi-shadow-pop: 0 14px 34px rgba(0, 0, 0, 0.45), 0 0 0 1px var(--gi-border-strong);

  color: var(--gi-ink);
  font-family: var(--gi-font);
  font-size: var(--gi-text-md);
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
}

.gi-cockpit[data-theme="light"],
:root[data-theme="light"] .gi-cockpit:not([data-theme="dark"]) {
  color-scheme: light;
  --gi-canvas: var(--color-background-primary, #ffffff);
  --gi-pill: var(--color-background-secondary, #f3f3f6);
  --gi-pill-hover: var(--color-background-tertiary, #eaeaf0);
  --gi-surface-raised: var(--color-background-secondary, #f7f7fa);
  --gi-surface-overlay: var(--color-background-elevated, #ffffff);
  --gi-surface-control: var(--color-background-tertiary, #eeeef3);
  --gi-border: var(--color-border-primary, rgba(20, 20, 28, 0.1));
  --gi-border-strong: var(--color-border-secondary, rgba(20, 20, 28, 0.18));
  --gi-dot: color-mix(in srgb, var(--color-text-primary, #1b1b1f) 5%, transparent);
  --gi-ink: var(--color-text-primary, #1b1b1f);
  --gi-ink-soft: var(--color-text-secondary, #55555f);
  --gi-ink-faint: var(--color-text-tertiary, #85858f);
  --gi-line: var(--color-border-secondary, rgba(20, 20, 28, 0.08));
  --gi-reserve: color-mix(in srgb, var(--color-text-primary, #1b1b1f) 13%, transparent);
  /* Darkened status tokens keep 4.5:1+ contrast on light host surfaces. */
  --gi-accent: #5b4ae0;
  --gi-amber: #b45309;
  --gi-crimson: #dc2626;
  --gi-emerald: #047857;
  --gi-terracotta: #b45309;
  --gi-sky: #0369a1;
  --gi-shadow-drawer: 0 -14px 36px rgba(15, 15, 25, 0.13), 0 0 0 1px var(--gi-border-strong);
  --gi-shadow-pop: 0 12px 30px rgba(15, 15, 25, 0.16), 0 0 0 1px var(--gi-border-strong);
}

.gi-cockpit .gi-light {
  color-scheme: light;
}

@media (prefers-color-scheme: light) {
  .gi-cockpit:not([data-theme="dark"]):not([data-theme="light"]) {
    --gi-canvas: var(--color-background-primary, #ffffff);
    --gi-pill: var(--color-background-secondary, #f3f3f6);
    --gi-pill-hover: var(--color-background-tertiary, #eaeaf0);
    --gi-surface-raised: var(--color-background-secondary, #f7f7fa);
    --gi-surface-overlay: var(--color-background-elevated, #ffffff);
    --gi-surface-control: var(--color-background-tertiary, #eeeef3);
    --gi-border: var(--color-border-primary, rgba(20, 20, 28, 0.1));
    --gi-border-strong: var(--color-border-secondary, rgba(20, 20, 28, 0.18));
    --gi-dot: color-mix(in srgb, var(--color-text-primary, #1b1b1f) 5%, transparent);
    --gi-ink: var(--color-text-primary, #1b1b1f);
    --gi-ink-soft: var(--color-text-secondary, #55555f);
    --gi-ink-faint: var(--color-text-tertiary, #85858f);
    --gi-line: var(--color-border-secondary, rgba(20, 20, 28, 0.08));
    --gi-reserve: color-mix(in srgb, var(--color-text-primary, #1b1b1f) 13%, transparent);
    --gi-shadow-drawer: 0 -14px 36px rgba(15, 15, 25, 0.13), 0 0 0 1px var(--gi-border-strong);
    --gi-shadow-pop: 0 12px 30px rgba(15, 15, 25, 0.16), 0 0 0 1px var(--gi-border-strong);
  }
}

.gi-cockpit[data-theme="dark"],
:root[data-theme="dark"] .gi-cockpit:not([data-theme="light"]) {
  color-scheme: dark;
  --gi-canvas: var(--color-background-primary, #0c0c0f);
  --gi-pill: var(--color-background-secondary, #141417);
  --gi-pill-hover: var(--color-background-tertiary, #1a1a1f);
  --gi-surface-raised: var(--color-background-secondary, #121215);
  --gi-surface-overlay: var(--color-background-elevated, #0d0d10);
  --gi-surface-control: var(--color-background-tertiary, #17171b);
  --gi-border: var(--color-border-primary, rgba(255, 255, 255, 0.08));
  --gi-border-strong: var(--color-border-secondary, rgba(255, 255, 255, 0.16));
  --gi-dot: color-mix(in srgb, var(--color-text-primary, #ffffff) 5%, transparent);
  --gi-ink: var(--color-text-primary, #ededf0);
  --gi-ink-soft: var(--color-text-secondary, #a3a3ad);
  --gi-ink-faint: var(--color-text-tertiary, #6b6b76);
  --gi-line: var(--color-border-secondary, rgba(255, 255, 255, 0.07));
  --gi-reserve: color-mix(in srgb, var(--color-text-primary, #ffffff) 11%, transparent);
  --gi-shadow-drawer: 0 -18px 46px rgba(0, 0, 0, 0.55), 0 0 0 1px var(--gi-border-strong);
  --gi-shadow-pop: 0 14px 34px rgba(0, 0, 0, 0.45), 0 0 0 1px var(--gi-border-strong);
}

.gi-cockpit *,
.gi-cockpit *::before,
.gi-cockpit *::after {
  box-sizing: border-box;
}

.gi-cockpit [hidden] {
  display: none !important;
}

/* Keep the element reset weaker than component classes: \`.gi-btn\`,
   \`.gi-settings-back\`, \`.gi-switch\`, \`.gi-seg-btn\` and \`.gi-star-settled-bar\`
   must be able to supply their own border/background/padding. */
:where(.gi-cockpit) button {
  font: inherit;
  color: inherit;
  cursor: pointer;
  background: none;
  border: 0;
  padding: 0;
}

.gi-cockpit code,
.gi-cockpit .mono {
  font-family: var(--gi-mono);
  font-variant-numeric: tabular-nums;
}

/* ---------------------------------------------------------- *
 * L1 capsule bar \xB7 fixed 30px
 * ---------------------------------------------------------- */

.gi-dock {
  position: relative;
}

.gi-bar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  height: 30px;
  user-select: none;
}

.gi-bar.is-embedded {
  height: 34px;
  padding: 0 2px;
}

.gi-group {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.gi-group:nth-child(2) {
  flex: 1 1 auto;
  min-width: 0;
}

.gi-group.right {
  flex: none;
}

.gi-pill {
  height: 26px;
  min-width: 0;
  padding: 0 9px;
  border: 1px solid var(--gi-border);
  border-radius: 999px;
  background: var(--gi-pill);
  color: var(--gi-ink-soft);
  font-size: var(--gi-text-xs);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  transition: background 140ms var(--gi-ease), border-color 140ms var(--gi-ease), color 140ms var(--gi-ease), opacity 160ms var(--gi-ease);
}

/* The embedded panel sits on a slightly lighter host surface; keep the pill
   outline opaque enough to stay crisp at 1x instead of dissolving into it. */
.gi-cockpit.is-embedded .gi-pill {
  border-color: color-mix(in srgb, var(--gi-ink) 16%, transparent);
  background: color-mix(in srgb, var(--gi-pill) 88%, var(--gi-surface-raised));
}

.gi-pill:hover {
  background: var(--gi-pill-hover);
  border-color: var(--gi-border-strong);
  color: var(--gi-ink);
}

.gi-pill.is-open {
  background: var(--gi-surface-control);
  border-color: color-mix(in srgb, var(--gi-accent) 55%, transparent);
  color: var(--gi-ink);
}

.gi-pulse {
  max-width: 320px;
}

.gi-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-pulse.is-done {
  border-color: color-mix(in srgb, var(--gi-emerald) 40%, transparent);
  background: color-mix(in srgb, var(--gi-emerald) 9%, var(--gi-pill));
  color: var(--gi-emerald);
}

.gi-pulse.is-warn {
  border-color: color-mix(in srgb, var(--gi-amber) 45%, transparent);
  background: color-mix(in srgb, var(--gi-amber) 10%, var(--gi-pill));
  color: var(--gi-amber);
}

.gi-pulse.is-tripped {
  border-color: color-mix(in srgb, var(--gi-crimson) 48%, transparent);
  background: color-mix(in srgb, var(--gi-crimson) 9%, var(--gi-pill));
  color: var(--gi-crimson);
}

.gi-pulse.is-idle {
  opacity: 0.64;
}

.gi-pulse.is-idle:hover {
  opacity: 1;
}

.gi-orb-16 {
  display: block;
  width: 16px;
  height: 16px;
  flex: none;
}

.gi-center {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
}

.gi-center.is-warn {
  border-color: color-mix(in srgb, var(--gi-amber) 40%, transparent);
  color: var(--gi-amber);
}

.gi-center.is-bad {
  border-color: color-mix(in srgb, var(--gi-crimson) 40%, transparent);
  color: var(--gi-crimson);
}

.gi-mini-gauge {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  width: 38px;
  height: 6px;
  flex: none;
}

.gi-mini-gauge i {
  display: block;
  width: 3px;
  height: 6px;
  border-radius: 1px;
  background: color-mix(in srgb, var(--gi-ink) 12%, transparent);
  transition: background 180ms var(--gi-ease);
}

.gi-mini-gauge i.on {
  background: var(--gi-emerald);
}

.gi-mini-gauge i.on.warn {
  background: var(--gi-amber);
}

.gi-mini-gauge i.on.bad {
  background: var(--gi-crimson);
}

.gi-sep {
  opacity: 0.4;
}

.gi-narrow-cache {
  display: none;
}

.gi-cache-dot {
  width: 5px;
  height: 5px;
  flex: none;
  border-radius: 50%;
  background: var(--gi-crimson);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--gi-crimson) 22%, transparent);
  cursor: pointer;
}

.gi-ttl-chip {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border: 1px solid color-mix(in srgb, var(--gi-amber) 38%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--gi-amber) 10%, transparent);
  color: var(--gi-amber);
  font-size: var(--gi-text-xs);
  white-space: nowrap;
  animation: gi-ttl-pulse 3.2s var(--gi-ease) infinite;
}

.gi-ttl-chip.is-dead {
  border-color: color-mix(in srgb, var(--gi-crimson) 42%, transparent);
  background: color-mix(in srgb, var(--gi-crimson) 10%, transparent);
  color: var(--gi-crimson);
  animation: none;
}

.gi-quick {
  height: 26px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: 999px;
  font-size: var(--gi-text-xs);
  font-weight: 550;
  white-space: nowrap;
  flex: none;
}

.gi-quick.is-compact {
  border-color: color-mix(in srgb, var(--gi-amber) 44%, transparent);
  background: color-mix(in srgb, var(--gi-amber) 11%, transparent);
  color: var(--gi-amber);
}

.gi-quick.is-takeover {
  border-color: color-mix(in srgb, var(--gi-crimson) 44%, transparent);
  background: color-mix(in srgb, var(--gi-crimson) 10%, transparent);
  color: var(--gi-crimson);
}

.gi-icon-btn {
  width: 26px;
  height: 26px;
  flex: none;
  border: 1px solid var(--gi-border);
  border-radius: 999px;
  background: var(--gi-pill);
  color: var(--gi-ink-soft);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: var(--gi-text-sm);
  transition: background 140ms var(--gi-ease), border-color 140ms var(--gi-ease), color 140ms var(--gi-ease);
}

.gi-icon-btn:hover,
.gi-icon-btn.is-open {
  background: var(--gi-pill-hover);
  border-color: var(--gi-border-strong);
  color: var(--gi-ink);
}

.gi-cockpit.is-refreshing [data-refresh] {
  animation: gi-spin 0.7s linear;
}

@keyframes gi-spin {
  to {
    transform: rotate(360deg);
  }
}

.gi-gear {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--gi-ink-soft);
  font-size: var(--gi-text-lg);
}

.gi-gear {
  font-size: var(--gi-text-sm);
}

.gi-close:hover,
.gi-gear:hover,
.gi-gear.is-open {
  background: var(--gi-pill-hover);
  color: var(--gi-ink);
}

/* Drawer mode owns its own internal scroller; the embedded page scrolls as a unit. */
.gi-drawer-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  scrollbar-width: thin;
}

.gi-drawer-foot {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px;
  border-top: 1px solid var(--gi-line);
  background: color-mix(in srgb, var(--gi-pill) 34%, var(--gi-surface-overlay));
}

.gi-drawer-foot { font-size: var(--gi-text-xs); color: var(--gi-ink-faint); }

.gi-drawer-foot > span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-drawer-foot .gi-btn {
  flex: none;
  white-space: nowrap;
}

/* ---------------------------------------------------------- *
 * Embedded: the side panel docks the same vertical page inline
 * ---------------------------------------------------------- */

.gi-cockpit.is-embedded {
  display: block;
  border: 0;
}

.gi-embedded-shell {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 0;
  border-radius: 12px;
  background: transparent;
  overflow: visible;
}

/* The pulse bar is the ONE sticky element: it pins while the page scrolls. */
.gi-cockpit.is-embedded .gi-bar.is-embedded {
  position: sticky;
  top: 0;
  z-index: 20;
  height: 34px;
  padding: 0 2px;
  border-bottom: 1px solid var(--gi-line);
  background: color-mix(in srgb, var(--gi-canvas) 88%, transparent);
  backdrop-filter: blur(10px);
}

.gi-page {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 8px 0 4px;
}

.gi-page-topo {
  min-width: 0;
}

/* Compact two-line Context summary card: collapsed by default, expands the full breakdown on click. */
.gi-ctx-chip {
  display: flex;
  flex-direction: column;
  width: 100%;
  padding: 9px 12px 10px;
  border: 1px solid var(--gi-border);
  border-radius: 10px;
  background: color-mix(in srgb, var(--gi-ink) 2.5%, var(--gi-surface));
  color: var(--gi-ink);
  text-align: left;
  cursor: pointer;
  transition: border-color 140ms var(--gi-ease), background 140ms var(--gi-ease);
}

.gi-ctx-chip:hover {
  border-color: var(--gi-border-strong);
  background: color-mix(in srgb, var(--gi-ink) 4.5%, var(--gi-surface));
}

.gi-ctx-chip-collapsed {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.gi-ctx-chip-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
}

.gi-ctx-chip-left {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.gi-ctx-chip-pct {
  color: var(--gi-ink);
  font-size: var(--gi-text-lg);
  font-weight: 650;
  line-height: 1.1;
  letter-spacing: -0.015em;
  font-variant-numeric: tabular-nums;
}

.gi-ctx-chip-pct small {
  margin-left: 2px;
  font-size: var(--gi-text-xs);
  font-weight: 500;
  letter-spacing: 0;
  color: var(--gi-ink-faint);
}

.gi-ctx-chip[data-tone="warn"] .gi-ctx-chip-pct,
.gi-ctx-chip[data-tone="warn"] .gi-ctx-chip-icon {
  color: var(--gi-amber);
}

.gi-ctx-chip[data-tone="bad"] .gi-ctx-chip-pct,
.gi-ctx-chip[data-tone="bad"] .gi-ctx-chip-icon {
  color: var(--gi-crimson);
}

.gi-ctx-chip[data-tone="warn"] {
  border-color: color-mix(in srgb, var(--gi-amber) 35%, var(--gi-border));
}

.gi-ctx-chip[data-tone="bad"] {
  border-color: color-mix(in srgb, var(--gi-crimson) 38%, var(--gi-border));
}

.gi-ctx-chip-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--gi-ink-faint);
}

.gi-ctx-chip-right {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.gi-ctx-chip-cap {
  color: var(--gi-ink-faint);
}

.gi-ctx-chip-caret {
  display: inline-block;
  font-size: var(--gi-text-xs);
  color: var(--gi-ink-faint);
}

.gi-ctx-chip-bar {
  display: flex;
  align-items: stretch;
  gap: 1.5px;
  width: 100%;
  height: 6px;
  overflow: hidden;
  border-radius: 999px;
  background: color-mix(in srgb, var(--gi-ink) 9%, transparent);
}

.gi-ctx-chip-seg {
  height: 100%;
  min-width: 0;
  border-radius: 2px;
  transition: width 320ms var(--gi-ease);
}

.gi-ctx-chip-seg:first-child {
  border-radius: 999px 2px 2px 999px;
}

.gi-ctx-chip-seg.is-reserve {
  background: #52525b;
  opacity: 0.65;
}

.gi-ctx-chip-expanded {
  display: none;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  font-size: var(--gi-text-xs);
  color: var(--gi-ink-faint);
}

.gi-ctx-chip-collapse {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.gi-ctx-chip.is-open {
  padding: 5px 10px;
  border-radius: 8px;
}

.gi-ctx-chip.is-open .gi-ctx-chip-collapsed {
  display: none;
}

.gi-ctx-chip.is-open .gi-ctx-chip-expanded {
  display: flex;
}

.gi-page-telemetry[hidden] {
  display: none;
}

.gi-page-telemetry {
  display: flex;
  flex-direction: column;
  gap: 0;
  min-width: 0;
}

.gi-page-ledger {
  min-width: 0;
  padding-bottom: 6px;
  margin-bottom: 6px;
  border-bottom: 1px solid var(--gi-line);
}

.gi-page-monitor {
  min-width: 0;
}

.gi-page-monitor:empty {
  display: none;
}

.gi-cockpit.is-embedded .gi-inline-foot:empty {
  display: none;
}

.gi-cockpit.is-embedded .gi-inline-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 2px 8px;
  border-top: 1px solid var(--gi-line);
  font-size: var(--gi-text-xs);
  color: var(--gi-ink-faint);
}


/* Quick settings popover */
.gi-settings {
  position: absolute;
  top: 38px;
  right: 8px;
  z-index: 45;
  width: 260px;
  padding: 10px;
  border-radius: 11px;
  background: var(--gi-surface-overlay);
  box-shadow: var(--gi-shadow-pop);
  display: flex;
  flex-direction: column;
  gap: 9px;
  animation: gi-rise 130ms var(--gi-ease);
}

.gi-cockpit.is-embedded .gi-settings {
  position: relative;
  top: auto;
  right: auto;
  width: auto;
  margin: 0 10px 10px;
  box-shadow: 0 0 0 1px var(--gi-border);
}

.gi-settings-title {
  font-size: var(--gi-text-xs);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--gi-ink-faint);
}

.gi-settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: var(--gi-text-md);
}

.gi-settings-row.col {
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
}

.gi-settings-row strong {
  display: block;
  font-size: var(--gi-text-xs);
  font-weight: 550;
  color: var(--gi-ink);
}

.gi-settings-row span {
  display: block;
  font-size: var(--gi-text-xs);
  color: var(--gi-ink-faint);
  line-height: 1.35;
}

.gi-settings-hr {
  height: 1px;
  background: var(--gi-line);
  margin: 1px 0;
}

.gi-switch {
  position: relative;
  width: 32px;
  height: 18px;
  flex: none;
  border: 1px solid var(--gi-border);
  border-radius: 999px;
  background: var(--gi-surface-control);
  transition: background 160ms var(--gi-ease), border-color 160ms var(--gi-ease);
}

.gi-switch > span {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--gi-ink-faint);
  transition: left 160ms var(--gi-ease), background 160ms var(--gi-ease);
}

.gi-switch.is-on {
  border-color: color-mix(in srgb, var(--gi-accent) 50%, transparent);
  background: color-mix(in srgb, var(--gi-accent) 35%, transparent);
}

.gi-switch.is-on > span {
  left: 16px;
  background: var(--gi-ink);
}

.gi-seg-mini {
  display: inline-flex;
  padding: 2px;
  gap: 2px;
  border: 1px solid var(--gi-border);
  border-radius: 7px;
  background: var(--gi-pill);
}

.gi-seg-mini button {
  height: 20px;
  padding: 0 7px;
  border-radius: 5px;
  color: var(--gi-ink-soft);
  font-size: var(--gi-text-xs);
  white-space: nowrap;
}

.gi-seg-mini button.is-active {
  background: var(--gi-surface-overlay);
  color: var(--gi-ink);
  box-shadow: 0 0 0 1px var(--gi-border);
}

/* ---------------------------------------------------------- *
 * Orb topology \xB7 ultra-compact canvas + idle standby strip
 * ---------------------------------------------------------- */

.gi-topo {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gi-topo-canvas {
  position: relative;
  flex: none;
  /* Keep a generous default even before JS paints a measured height. The
     miniTopo layout grows this further for DAGs / wrapped sibling rows. */
  height: 224px;
  border: 1px solid var(--gi-line);
  border-radius: 11px;
  background-color: color-mix(in srgb, var(--gi-canvas) 42%, var(--gi-surface-raised));
  background-image: radial-gradient(circle, var(--gi-dot) 0.7px, transparent 1px);
  background-size: 14px 14px;
  overflow: hidden;
  outline: none;
}

.gi-topo-canvas.is-idle {
  height: 196px;
}

/* Standby strip: one line (~40px) replacing the canvas while the session idles. */
.gi-topo-standby {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 4px 8px;
  border: 1px solid var(--gi-line);
  border-radius: 10px;
  background: color-mix(in srgb, var(--gi-canvas) 40%, var(--gi-surface-raised));
}

.gi-standby-orb-wrap {
  display: inline-flex;
  flex: none;
  width: 28px;
  height: 28px;
}

.gi-standby-orb {
  display: block;
  width: 28px;
  height: 28px;
}

.gi-standby-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
  gap: 1px;
}

.gi-standby-title {
  color: var(--gi-ink);
  font-size: var(--gi-text-xs);
  font-weight: 550;
  white-space: nowrap;
}

.gi-standby-sub {
  overflow: hidden;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-standby-toggle {
  flex: none;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-sm);
  line-height: 1;
  transition: background 130ms var(--gi-ease), color 130ms var(--gi-ease);
}

.gi-standby-toggle:hover {
  background: var(--gi-pill-hover);
  color: var(--gi-ink);
}

.gi-cockpit.is-embedded .gi-topo-standby {
  min-height: 42px;
  padding: 3px 9px;
}

/* Expanded idle canvas (user peeked): keep the standby strip above it. */
.gi-topo.is-standby.is-standby-collapsed .gi-topo-canvas {
  display: none;
}

.gi-topo-canvas:focus-visible {
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--gi-accent) 55%, transparent);
}

/* Active canvas in the unified side panel: height is set by miniTopo's
   vertical stack, so the orbs stay legible instead of being compressed. */
.gi-cockpit.is-embedded .gi-topo-canvas {
  height: auto;
  border-radius: 10px;
}

.gi-cockpit.is-embedded .gi-topo-canvas.is-idle {
  height: 176px;
}

.gi-cockpit.is-embedded .gi-orb-node {
  gap: 0;
  padding: 5px;
}

/* Embedded bar stays sleek: keep pulse visible even on 420px sidebars. */
.gi-cockpit.is-embedded .gi-bar > .gi-group:first-child {
  display: flex;
  flex: 1 1 auto;
  min-width: 0;
}

.gi-topo-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.gi-edge {
  fill: none;
  stroke-width: 1.25;
  stroke-linecap: round;
}

.gi-edge.is-run {
  stroke: color-mix(in srgb, var(--gi-accent) 62%, transparent);
}

.gi-edge.is-verify {
  stroke: color-mix(in srgb, var(--gi-accent) 52%, transparent);
}

.gi-edge.is-queued {
  stroke: color-mix(in srgb, var(--gi-ink) 22%, transparent);
  stroke-dasharray: 3 5;
}

.gi-edge.is-pass {
  stroke: color-mix(in srgb, var(--gi-emerald) 48%, transparent);
}

.gi-edge.is-warn {
  stroke: color-mix(in srgb, var(--gi-amber) 48%, transparent);
}

.gi-edge.is-fail {
  stroke: color-mix(in srgb, var(--gi-crimson) 52%, transparent);
}

.gi-edge-flow {
  fill: none;
  stroke: var(--gi-ink);
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-dasharray: 2.5 97.5;
  animation: gi-edge-travel 1.7s linear infinite;
}

.gi-orb-node {
  position: absolute;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 5px 4px;
  border-radius: 10px;
  outline: none;
  transform: translate(-50%, -50%);
  transition: background 140ms var(--gi-ease), box-shadow 140ms var(--gi-ease);
}

.gi-orb-node:hover {
  background: color-mix(in srgb, var(--gi-ink) 4%, transparent);
}

.gi-orb-node:focus-visible {
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--gi-accent) 60%, transparent);
}

.gi-orb-node.is-selected {
  background: color-mix(in srgb, var(--gi-accent) 8%, transparent);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--gi-accent) 42%, transparent);
}

.gi-orb-node.is-icon-only {
  gap: 0;
  padding: 5px;
  border-radius: 999px;
}

/* Short title + live timer, centered under every orb and counted in layout. */
.gi-orb-label {
  position: absolute;
  top: calc(100% + 2px);
  left: 50%;
  z-index: 4;
  display: flex;
  width: 84px;
  max-width: 84px;
  flex-direction: column;
  align-items: center;
  gap: 0;
  transform: translateX(-50%);
  pointer-events: auto;
}

.gi-orb-label-title {
  display: block;
  max-width: 100%;
  overflow: hidden;
  color: var(--gi-ink-soft);
  font-size: var(--gi-text-xs);
  font-weight: 520;
  line-height: 1.2;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-orb-label[data-tone="run"] .gi-orb-label-title,
.gi-orb-label[data-tone="verify"] .gi-orb-label-title { color: var(--gi-sky); }
.gi-orb-label[data-tone="warn"] .gi-orb-label-title { color: var(--gi-amber); }
.gi-orb-label[data-tone="fail"] .gi-orb-label-title { color: var(--gi-crimson); }
.gi-orb-label[data-tone="pass"] .gi-orb-label-title { color: var(--gi-emerald); }

/* Per-agent elapsed timer: ticks client-side, static once the job finishes. */
.gi-node-timer {
  display: block;
  padding: 0 2px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--gi-canvas) 78%, transparent);
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
  line-height: 1.3;
  letter-spacing: 0.02em;
  white-space: nowrap;
  pointer-events: none;
}

.gi-node-timer[hidden] {
  display: none;
}

/* Compact attempt-count marker for a folded resume chain. */
.gi-node-attempt-badge {
  position: absolute;
  top: -4px;
  right: -4px;
  z-index: 5;
  min-width: 17px;
  height: 14px;
  padding: 0 3px;
  border: 1px solid color-mix(in srgb, var(--gi-accent) 48%, transparent);
  border-radius: 7px;
  background: color-mix(in srgb, var(--gi-canvas) 88%, var(--gi-accent));
  color: var(--gi-accent);
  font-size: var(--gi-text-xs);
  font-weight: 650;
  line-height: 12px;
  text-align: center;
  white-space: nowrap;
  pointer-events: none;
}

.gi-node-attempt-badge[hidden] {
  display: none;
}

.gi-node-timer.is-live { color: var(--gi-sky); }
.gi-node-timer[data-tone="run"] { color: var(--gi-sky); }
.gi-node-timer[data-tone="verify"] { color: var(--gi-accent); }
.gi-node-timer[data-tone="warn"] { color: var(--gi-amber); }
.gi-node-timer[data-tone="fail"] { color: var(--gi-crimson); }
.gi-node-timer[data-tone="pass"] { color: var(--gi-emerald); }

.gi-model-badge {
  position: absolute;
  right: -2px;
  bottom: -2px;
  z-index: 3;
  display: grid;
  place-items: center;
  width: 19px;
  height: 19px;
  box-sizing: border-box;
  border-radius: 50%;
  border: 2px solid var(--gi-canvas);
  background: #0a0c10;
  color: var(--gi-ink-soft);
  box-shadow:
    0 0 0 1.5px var(--badge-state, color-mix(in srgb, var(--gi-ink) 38%, transparent)),
    0 3px 7px rgba(0, 0, 0, 0.55);
}

.gi-model-badge svg {
  display: block;
  width: 11px;
  height: 11px;
  color: var(--badge-brand, currentColor);
}

.gi-model-badge[data-provider="anthropic"] { --badge-brand: #d97757; }
.gi-model-badge[data-provider="openai"] { --badge-brand: #10a37f; }
.gi-model-badge[data-provider="google"] { --badge-brand: #4796e3; }
.gi-model-badge[data-provider="deepseek"] { --badge-brand: #4d6bfe; }

.gi-model-badge.is-run { --badge-state: var(--gi-sky); }
.gi-model-badge.is-pass { --badge-state: var(--gi-emerald); }
.gi-model-badge.is-warn { --badge-state: var(--gi-amber); }
.gi-model-badge.is-fail { --badge-state: var(--gi-crimson); }
.gi-model-badge.is-verify { --badge-state: var(--gi-accent); }

.gi-cockpit[data-theme="light"] .gi-model-badge,
:root[data-theme="light"] .gi-cockpit:not([data-theme="dark"]) .gi-model-badge {
  background: #f7f7fa;
}

.gi-orb-hover-tip {
  position: absolute;
  z-index: 40;
  min-width: 156px;
  max-width: 240px;
  padding: 7px 9px;
  border: 1px solid var(--gi-border-strong);
  border-radius: 9px;
  background: var(--gi-surface-overlay);
  box-shadow: var(--gi-shadow-pop);
  transform: translate(-50%, -100%);
  pointer-events: none;
  animation: gi-rise 110ms var(--gi-ease);
}

.gi-orb-hover-tip.is-below {
  transform: translate(-50%, 0);
}

.gi-orb-tip-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.gi-orb-tip-head strong {
  min-width: 0;
  overflow: hidden;
  color: var(--gi-ink);
  font-size: var(--gi-text-xs);
  font-weight: 560;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-orb-tip-sub {
  margin-top: 3px;
  color: var(--gi-ink-soft);
  font-size: var(--gi-text-xs);
  line-height: 1.38;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.gi-orb-tip-model {
  margin-top: 2px;
  color: var(--gi-ink-soft);
  font-family: var(--gi-mono);
  font-size: var(--gi-text-xs);
  letter-spacing: 0.01em;
}

.gi-orb-tip-hint {
  margin-top: 3px;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
}

.gi-orb-node .orb,
.gi-orb-node .orb-canvas {
  display: block;
  width: var(--orb-size, 32px);
  height: var(--orb-size, 32px);
}

/* The L1 pulse orb is 16px regardless of the node-orb defaults. */
.gi-orb-16.orb,
canvas.gi-orb-16 {
  width: 16px;
  height: 16px;
}

.gi-orb-name {
  color: var(--gi-ink);
  font-size: var(--gi-text-xs);
  font-weight: 550;
  line-height: 1.2;
  white-space: nowrap;
}

.gi-orb-node.is-quiet .gi-orb-name {
  color: var(--gi-ink-soft);
  font-weight: 500;
}

.gi-orb-cap {
  font-size: var(--gi-text-xs);
  line-height: 1.2;
  white-space: nowrap;
  color: var(--gi-ink-faint);
}

.gi-orb-cap.is-run { color: var(--gi-sky); }
.gi-orb-cap.is-pass { color: var(--gi-emerald); }
.gi-orb-cap.is-warn { color: var(--gi-amber); }
.gi-orb-cap.is-fail { color: var(--gi-crimson); }
.gi-orb-cap.is-verify { color: var(--gi-accent); }

.gi-cockpit.is-embedded .gi-orb-cap {
  display: none;
}

.gi-cockpit.is-embedded .gi-orb-name {
  max-width: 84px;
  overflow: hidden;
  font-size: var(--gi-text-xs);
  font-weight: 500;
  text-overflow: ellipsis;
}

.gi-cockpit.is-embedded .gi-orb-node {
  border-radius: 8px;
}

.gi-topo-canvas.is-narrow .gi-orb-cap {
  display: none;
}

.gi-pill.is-run { color: var(--gi-sky); border-color: color-mix(in srgb, var(--gi-sky) 34%, transparent); background: color-mix(in srgb, var(--gi-sky) 8%, transparent); }
.gi-pill.is-pass { color: var(--gi-emerald); border-color: color-mix(in srgb, var(--gi-emerald) 34%, transparent); background: color-mix(in srgb, var(--gi-emerald) 8%, transparent); }
.gi-pill.is-warn { color: var(--gi-amber); border-color: color-mix(in srgb, var(--gi-amber) 36%, transparent); background: color-mix(in srgb, var(--gi-amber) 8%, transparent); }
.gi-pill.is-fail { color: var(--gi-crimson); border-color: color-mix(in srgb, var(--gi-crimson) 38%, transparent); background: color-mix(in srgb, var(--gi-crimson) 8%, transparent); }
.gi-pill.is-verify { color: var(--gi-accent); border-color: color-mix(in srgb, var(--gi-accent) 36%, transparent); background: color-mix(in srgb, var(--gi-accent) 9%, transparent); }

.gi-topo-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: var(--gi-text-xs);
  color: var(--gi-ink-faint);
}

.gi-drawer-foot.gi-topo-footer,
.gi-inline-foot.gi-topo-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: var(--gi-text-xs);
  color: var(--gi-ink-faint);
}

/* node card \u2014 one compact inspector directly under the canvas */
.gi-cockpit.is-embedded .gi-topo-card {
  gap: 5px;
  padding: 7px 9px 8px;
  border-radius: 9px;
}

.gi-topo-card {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 8px 10px 9px;
  border: 1px solid var(--gi-border);
  border-radius: 10px;
  background: var(--gi-surface-raised);
  animation: gi-rise 130ms var(--gi-ease);
}

.gi-node-card-head {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  column-gap: 6px;
  row-gap: 3px;
  min-width: 0;
}

.gi-node-card-title {
  grid-column: 1;
  grid-row: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--gi-ink);
  font-size: var(--gi-text-xs);
  font-weight: 550;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-node-card-sub {
  grid-column: 1 / -1;
  grid-row: 2;
  min-width: 0;
  overflow: hidden;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-node-attempts {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  min-width: 0;
}

.gi-node-attempts[hidden] {
  display: none;
}

.gi-attempt-label {
  flex: none;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
}

.gi-attempt-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 3px;
  min-width: 0;
}

.gi-attempt-tab {
  height: 19px;
  padding: 0 6px;
  border: 1px solid var(--gi-border);
  border-radius: 5px;
  background: var(--gi-pill);
  color: var(--gi-ink-soft);
  font-size: var(--gi-text-xs);
  white-space: nowrap;
}

.gi-attempt-tab:hover {
  border-color: var(--gi-border-strong);
  color: var(--gi-ink);
}

.gi-attempt-tab.is-active {
  border-color: color-mix(in srgb, var(--gi-accent) 45%, transparent);
  background: color-mix(in srgb, var(--gi-accent) 10%, transparent);
  color: var(--gi-accent);
}

.gi-node-attempt-meta {
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
}

.gi-node-attempt-meta[hidden] {
  display: none;
}

.gi-node-card-close {
  grid-column: 3;
  grid-row: 1;
  width: 20px;
  height: 20px;
  flex: none;
  border-radius: 5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-md);
}

.gi-node-card-head > .gi-pill {
  grid-column: 2;
  grid-row: 1;
  justify-self: end;
}

.gi-node-card-close:hover {
  background: var(--gi-pill-hover);
  color: var(--gi-ink);
}

.gi-node-gate-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.gi-node-note {
  color: var(--gi-ink-soft);
  font-size: var(--gi-text-xs);
  line-height: 1.45;
}

.gi-node-note.is-pass { color: var(--gi-emerald); }
.gi-node-note.is-warn { color: var(--gi-amber); }
.gi-node-note.is-fail { color: var(--gi-crimson); }

.gi-node-files {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.gi-node-files:empty {
  display: none;
}

.gi-node-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.gi-node-hint {
  margin-left: auto;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
  white-space: nowrap;
}

.gi-gate-pill {
  height: 19px;
  flex: none;
  padding: 0 7px;
  border: 1px solid var(--gi-border);
  border-radius: 999px;
  background: var(--gi-pill);
  color: var(--gi-ink-soft);
  font-size: var(--gi-text-xs);
  display: inline-flex;
  align-items: center;
  gap: 3px;
  white-space: nowrap;
}

.gi-gate-pill.is-pass { color: var(--gi-emerald); border-color: color-mix(in srgb, var(--gi-emerald) 35%, transparent); background: color-mix(in srgb, var(--gi-emerald) 9%, transparent); }
.gi-gate-pill.is-fail { color: var(--gi-crimson); border-color: color-mix(in srgb, var(--gi-crimson) 38%, transparent); background: color-mix(in srgb, var(--gi-crimson) 9%, transparent); }
.gi-gate-pill.is-warn { color: var(--gi-amber); border-color: color-mix(in srgb, var(--gi-amber) 38%, transparent); background: color-mix(in srgb, var(--gi-amber) 9%, transparent); }
.gi-gate-pill.is-pending,
.gi-gate-pill.is-missing { color: var(--gi-ink-faint); }

.gi-cockpit.is-embedded .gi-gate-pill,
.gi-cockpit.is-embedded .gi-review,
.gi-cockpit.is-embedded .gi-file-chip {
  border-color: color-mix(in srgb, var(--gi-ink) 14%, transparent);
}

.gi-review {
  height: 19px;
  padding: 0 7px;
  border: 1px solid var(--gi-border);
  border-radius: 999px;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.gi-review.is-approved { color: var(--gi-emerald); border-color: color-mix(in srgb, var(--gi-emerald) 34%, transparent); background: color-mix(in srgb, var(--gi-emerald) 8%, transparent); }
.gi-review.is-rejected { color: var(--gi-crimson); border-color: color-mix(in srgb, var(--gi-crimson) 36%, transparent); background: color-mix(in srgb, var(--gi-crimson) 8%, transparent); }

.gi-file-chip {
  height: 21px;
  max-width: 250px;
  padding: 0 6px;
  border: 1px solid var(--gi-border);
  border-radius: 6px;
  background: var(--gi-pill);
  color: var(--gi-ink-soft);
  font-family: var(--gi-mono);
  font-size: var(--gi-text-xs);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: border-color 130ms var(--gi-ease), color 130ms var(--gi-ease);
}

.gi-file-chip:hover {
  border-color: color-mix(in srgb, var(--gi-accent) 55%, transparent);
  color: var(--gi-ink);
}

.gi-file-chip.is-outside {
  border-color: color-mix(in srgb, var(--gi-amber) 48%, transparent);
  background: color-mix(in srgb, var(--gi-amber) 8%, transparent);
  color: var(--gi-amber);
}

.gi-fpath {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-add { color: var(--gi-emerald); }
.gi-del { color: var(--gi-crimson); }

.gi-track-tag {
  height: 16px;
  padding: 0 5px;
  flex: none;
  border-radius: 4px;
  font-size: var(--gi-text-xs);
  letter-spacing: 0.04em;
  display: inline-flex;
  align-items: center;
}

.gi-track-tag.is-zero {
  border: 1px solid color-mix(in srgb, var(--gi-emerald) 28%, transparent);
  background: color-mix(in srgb, var(--gi-emerald) 9%, transparent);
  color: var(--gi-emerald);
}

.gi-track-tag.is-brain {
  border: 1px solid color-mix(in srgb, var(--gi-accent) 30%, transparent);
  background: color-mix(in srgb, var(--gi-accent) 10%, transparent);
  color: var(--gi-accent);
}

.gi-track-tag.is-history {
  border: 1px solid color-mix(in srgb, var(--gi-ink) 18%, transparent);
  background: color-mix(in srgb, var(--gi-ink) 5%, transparent);
  color: var(--gi-ink-faint);
}

.gi-btn {
  height: 23px;
  padding: 0 8px;
  border: 1px solid var(--gi-border-strong);
  border-radius: 6px;
  background: var(--gi-surface-control);
  color: var(--gi-ink);
  font-size: var(--gi-text-xs);
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  transition: background 130ms var(--gi-ease), border-color 130ms var(--gi-ease);
}

.gi-btn:hover {
  background: var(--gi-pill-hover);
}

.gi-btn.is-armed {
  border-color: color-mix(in srgb, var(--gi-crimson) 60%, transparent);
  background: color-mix(in srgb, var(--gi-crimson) 16%, transparent);
  color: var(--gi-crimson);
}

.gi-btn.quiet {
  border-color: transparent;
  background: transparent;
  color: var(--gi-ink-soft);
}

.gi-btn.quiet:hover {
  background: var(--gi-pill);
  color: var(--gi-ink);
}

.gi-log-tail {
  margin: 0;
  max-height: 132px;
  padding: 7px 9px;
  border: 1px solid var(--gi-line);
  border-radius: 7px;
  background: var(--gi-canvas);
  color: var(--gi-ink-soft);
  font-family: var(--gi-mono);
  font-size: var(--gi-text-xs);
  line-height: 1.55;
  overflow: auto;
  white-space: pre-wrap;
}

/* ---------------------------------------------------------- *
 * Context & savings ledger (always visible, above the telemetry body)
 * ---------------------------------------------------------- */

.gi-ledger {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gi-ctx-meter,
.gi-spark,
.gi-ledger-card {
  border: 1px solid var(--gi-line);
  border-radius: 10px;
  background: var(--gi-surface-raised);
}

.gi-ctx-meter {
  padding: 9px 11px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.gi-ctx-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
}

.gi-ctx-head strong {
  color: var(--gi-ink);
  font-size: var(--gi-text-xs);
  font-weight: 550;
}

.gi-ctx-stack {
  height: 10px;
  display: flex;
  gap: 1px;
  overflow: hidden;
  border-radius: 999px;
  background: color-mix(in srgb, var(--gi-ink) 7%, transparent);
}

.gi-ctx-seg {
  height: 100%;
  min-width: 2px;
  cursor: help;
  transition: filter 140ms var(--gi-ease);
}

.gi-ctx-seg:hover {
  filter: brightness(1.35);
}

.gi-ctx-seg.is-reserve,
.gi-ctx-legend .is-reserve {
  background: repeating-linear-gradient(135deg, var(--gi-reserve) 0 3px, transparent 3px 6px);
}

.gi-ctx-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 10px;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
}

.gi-ctx-legend span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.gi-ctx-legend i {
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 2px;
}

.gi-ctx-sub {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
}

.gi-ctx-sub .warn { color: var(--gi-amber); }
.gi-ctx-sub .bad { color: var(--gi-crimson); }

.gi-ttl-live {
  color: var(--gi-amber);
  font-family: var(--gi-mono);
}

.gi-ttl-live.is-dead {
  color: var(--gi-crimson);
}

.gi-spark {
  padding: 8px 11px 9px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.gi-spark-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
}

.gi-spark-head strong {
  color: var(--gi-ink);
  font-size: var(--gi-text-xs);
  font-weight: 550;
}

.gi-spark-wrap {
  position: relative;
  height: 32px;
}

.gi-spark-bars {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: flex-end;
  gap: 3px;
}

.gi-spark-bar {
  flex: 1;
  min-width: 0;
  border-radius: 2px 2px 0 0;
  cursor: help;
  transition: filter 130ms var(--gi-ease);
}

.gi-spark-bar:hover {
  filter: brightness(1.3);
}

.gi-spark-bar.is-hi { background: color-mix(in srgb, var(--gi-emerald) 78%, transparent); }
.gi-spark-bar.is-mid { background: color-mix(in srgb, var(--gi-amber) 72%, transparent); }
.gi-spark-bar.is-bad { background: color-mix(in srgb, var(--gi-crimson) 82%, transparent); }

.gi-spark-divider {
  position: absolute;
  top: -2px;
  bottom: -2px;
  width: 0;
  border-left: 1px dashed color-mix(in srgb, var(--gi-ink) 28%, transparent);
  pointer-events: none;
}

.gi-spark-divider::after {
  position: absolute;
  top: -9px;
  left: 3px;
  color: var(--gi-ink-faint);
  content: "/compact";
  font-size: var(--gi-text-xs);
  white-space: nowrap;
}

.gi-spark-legend {
  display: flex;
  gap: 10px;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
}

.gi-spark-legend span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.gi-spark-legend i {
  width: 6px;
  height: 6px;
  border-radius: 1px;
}

.gi-spark-legend i.is-divider {
  width: 0;
  height: 0;
}

.gi-spark-empty {
  padding: 6px 0;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
}

.gi-savings {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}

.gi-ledger-card {
  padding: 8px 11px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.gi-ledger-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
}

.gi-ledger-value {
  color: var(--gi-ink);
  font-family: var(--gi-mono);
  font-size: var(--gi-text-lg);
  font-weight: 600;
  letter-spacing: -0.02em;
}

.gi-ledger-sub {
  color: var(--gi-ink-soft);
  font-size: var(--gi-text-xs);
  line-height: 1.35;
}

.gi-callout {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid color-mix(in srgb, var(--gi-emerald) 30%, transparent);
  border-radius: 9px;
  background: color-mix(in srgb, var(--gi-emerald) 7%, transparent);
  font-size: var(--gi-text-xs);
  line-height: 1.45;
}

.gi-callout.is-warn {
  border-color: color-mix(in srgb, var(--gi-amber) 38%, transparent);
  background: color-mix(in srgb, var(--gi-amber) 8%, transparent);
}

.gi-callout-actions {
  display: flex;
  flex: none;
  gap: 5px;
}

.gi-usage-foot {
  display: flex;
  align-items: center;
  gap: 8px;
}

.gi-usage-num {
  color: var(--gi-ink-soft);
  font-size: var(--gi-text-xs);
  white-space: nowrap;
}

.gi-link {
  margin-left: auto;
  color: var(--gi-ink-soft);
  font-size: var(--gi-text-xs);
  white-space: nowrap;
}

.gi-link:hover {
  color: var(--gi-ink);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.gi-tip {
  position: fixed;
  z-index: 9999;
  max-width: 300px;
  padding: 5px 8px;
  border: 1px solid var(--gi-border-strong);
  border-radius: 7px;
  background: var(--gi-surface-overlay);
  color: var(--gi-ink);
  font-size: var(--gi-text-xs);
  line-height: 1.4;
  box-shadow: var(--gi-shadow-pop);
  pointer-events: none;
  animation: gi-rise 110ms var(--gi-ease);
}

.gi-toast {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 90;
  max-width: 420px;
  padding: 8px 12px;
  border: 1px solid var(--gi-border-strong);
  border-radius: 9px;
  background: var(--gi-surface-overlay);
  color: var(--gi-ink);
  font-size: var(--gi-text-xs);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.35);
  animation: gi-rise 150ms var(--gi-ease);
}

.gi-cockpit.is-embedded .gi-toast {
  position: sticky;
  right: auto;
  bottom: 0;
  margin: 0 10px 8px;
}

/* ---------------------------------------------------------- *
 * Narrow (<560px)
 * ---------------------------------------------------------- */

.gi-cockpit.is-narrow .gi-mini-gauge { display: none; }
.gi-cockpit.is-narrow .gi-wide { display: none; }
.gi-cockpit.is-narrow .gi-narrow-cache { display: inline; }
.gi-cockpit:not(.is-embedded).is-narrow .gi-bar > .gi-group:first-child { display: none; }
.gi-cockpit.is-narrow .gi-center { max-width: none; }
.gi-cockpit.is-narrow .gi-orb-cap { display: none; }
.gi-cockpit.is-narrow .gi-scope { display: none; }
.gi-cockpit.is-narrow .gi-spark-legend { flex-wrap: wrap; gap: 4px 10px; }

@media (max-width: 560px) {
  .gi-cockpit [data-gran-full] { display: none; }
  .gi-cockpit .gi-mini-gauge { display: none; }
  .gi-cockpit .gi-wide { display: none; }
  .gi-cockpit .gi-narrow-cache { display: inline; }
  .gi-cockpit:not(.is-embedded) .gi-bar > .gi-group:first-child { display: none; }
  .gi-cockpit .gi-center { max-width: none; }
  .gi-cockpit .gi-orb-cap { display: none; }
  .gi-cockpit .gi-scope { display: none; }
}

/* ---------------------------------------------------------- *
 * Keyframes
 * ---------------------------------------------------------- */

@keyframes gi-rise {
  from { opacity: 0; transform: translateY(8px) scale(0.992); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

@keyframes gi-edge-travel {
  from { stroke-dashoffset: 100; }
  to { stroke-dashoffset: 0; }
}

@keyframes gi-hair-flow {
  from { background-position: -60% 0; }
  to { background-position: 160% 0; }
}

@keyframes gi-gleam {
  0% { background-position: 100% 0; opacity: 1; }
  75% { opacity: 0.85; }
  100% { background-position: 0 0; opacity: 0; }
}

@keyframes gi-ttl-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.68; }
}

@media (prefers-reduced-motion: reduce) {
  .gi-cockpit *,
  .gi-cockpit *::before,
  .gi-cockpit *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
  }
}

/* Idle state: a single serene brain orb centered in the canvas. */
.gi-topo-idle {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 8px;
  pointer-events: none;
}

.gi-orb-node.is-static {
  position: static;
  transform: none;
  pointer-events: auto;
}

/* Coexist mode: smoothly collapse the duplicate center fuel gauge. */
.gi-bar.is-coexist .gi-center {
  width: 0;
  max-width: 0;
  gap: 0;
  padding-right: 0;
  padding-left: 0;
  border-width: 0;
  opacity: 0;
  overflow: hidden;
  pointer-events: none;
}

/* ---------------------------------------------------------- *
 * Session scorecard \xB7 deferred-completion inbox \xB7 task list
 * ---------------------------------------------------------- */

.gi-scorecard {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 9px 11px 10px;
  border: 1px solid var(--gi-border);
  border-radius: 10px;
  background: color-mix(in srgb, var(--gi-ink) 2.5%, var(--gi-surface));
}

.gi-scorecard.is-empty {
  display: block;
  padding: 7px 11px;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
  line-height: 1.4;
}

.gi-scorecard-empty {
  display: block;
}

.gi-scorecard-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  color: var(--gi-ink-soft);
  font-size: var(--gi-text-xs);
  letter-spacing: 0.02em;
}

.gi-scorecard-scope {
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
}

.gi-scorecard-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.gi-score-cell {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 1px;
  padding: 5px 7px;
  border-radius: 7px;
  background: color-mix(in srgb, var(--gi-ink) 3.5%, transparent);
}

.gi-score-label {
  overflow: hidden;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-score-value {
  overflow: hidden;
  color: var(--gi-ink);
  font-size: var(--gi-text-sm);
  font-weight: 620;
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-score-sub {
  overflow: hidden;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ---------------- Pending Action Capsule (inside the Star Map) ---------------- */

/*
 * The capsule is a normal-flow HUD strip below the orb canvas, not an absolute
 * overlay: it can never cover the Brain/subagent orbs, even at 360px. The
 * dropdown expands in-flow and pushes the footer down instead of covering it.
 */
.gi-star-pending-host {
  position: relative;
  width: 100%;
  margin-top: 7px;
}

.gi-star-pending-host[hidden] {
  display: none;
}

.gi-star-pending {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  padding: 7px 8px;
  border: 1px solid color-mix(in srgb, #f0b44d 55%, var(--gi-p3-border-soft));
  border-radius: 10px;
  background:
    linear-gradient(180deg, color-mix(in srgb, #f0b44d 13%, var(--gi-p3-surface)), var(--gi-p3-surface));
  box-shadow:
    0 0 0 1px color-mix(in srgb, #f0b44d 10%, transparent),
    0 4px 14px color-mix(in srgb, #000 22%, transparent);
  /* Nothing inside a 320px capsule may paint outside its rounded border. */
  overflow: hidden;
  animation: gi-pending-glow 2.6s ease-in-out infinite;
}

/*
 * Single item: a strict two-row layout. Row 1 = bell + summary + \xD7,
 * row 2 = task title + Report. The copy column truncates with an ellipsis and
 * the buttons never shrink, so text can never slide under a button even at
 * 320px. (The previous one-row flex let the non-wrapping summary collide with
 * the Report pill at ~325px.)
 */
.gi-star-pending-single {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.gi-star-pending-single-head,
.gi-star-pending-single-body {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.gi-star-pending-single .gi-star-pending-title {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-star-pending-single .gi-star-pending-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-star-pending-single .gi-star-pending-dismiss,
.gi-star-pending-single .gi-star-pending-report {
  flex: 0 0 auto;
  white-space: nowrap;
}

.gi-star-pending-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex-wrap: nowrap;
}

.gi-star-pending-summary {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--gi-p3-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.gi-star-pending-pulse {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: color-mix(in srgb, #f0b44d 18%, transparent);
  color: #f0b44d;
  font-size: var(--gi-text-xs);
  line-height: 1;
  filter: drop-shadow(0 0 5px color-mix(in srgb, #f0b44d 65%, transparent));
  animation: gi-pending-pulse 1.5s ease-in-out infinite;
}

.gi-star-pending-copy {
  display: flex;
  flex: 1 1 auto;
  min-width: 0;
  flex-direction: column;
  gap: 1px;
}

.gi-star-pending-title {
  min-width: 0;
  overflow: hidden;
  color: #e8b45d;
  font-size: var(--gi-text-xs);
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-star-pending-name {
  min-width: 0;
  overflow: hidden;
  color: var(--gi-p3-text);
  font-size: var(--gi-text-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-star-pending-chevron {
  flex: none;
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
}

.gi-star-pending-dismiss {
  display: inline-flex;
  width: 22px;
  height: 22px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px solid color-mix(in srgb, #f0b44d 38%, var(--gi-p3-border-soft));
  border-radius: 999px;
  background: transparent;
  color: var(--gi-p3-muted);
  font: inherit;
  font-size: var(--gi-text-sm);
  line-height: 1;
  cursor: pointer;
}

.gi-star-pending-dismiss:hover,
.gi-star-pending-dismiss:focus-visible {
  border-color: #f0b44d;
  color: var(--gi-p3-text);
  outline: none;
}

.gi-star-pending-list {
  display: flex;
  max-height: 180px;
  flex-direction: column;
  gap: 4px;
  padding-top: 4px;
  border-top: 1px dashed color-mix(in srgb, #f0b44d 30%, var(--gi-p3-border-soft));
  overflow: auto;
}

.gi-star-pending-item {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.gi-star-pending-item-title {
  flex: 1 1 auto;
  overflow: hidden;
  color: var(--gi-p3-text);
  font-size: var(--gi-text-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-star-pending-item-actions {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 4px;
}

.gi-star-pending-foot {
  display: flex;
  justify-content: flex-end;
  gap: 5px;
  padding-top: 3px;
}

.gi-star-pending button[disabled] {
  opacity: 0.55;
  cursor: progress;
}

/* The capsule clips overflow, so keep keyboard focus rings inside its border. */
.gi-star-pending-single .gi-star-pending-report:focus-visible,
.gi-star-pending-single .gi-star-pending-dismiss:focus-visible,
.gi-star-pending-summary:focus-visible,
.gi-star-pending-foot .gi-btn:focus-visible,
.gi-star-pending-item-actions .gi-btn:focus-visible {
  outline: 1.5px solid var(--gi-p3-accent, #60a5fa);
  outline-offset: -2px;
}

/* Distinct pulsing amber notification halo/dot for matching orbs & gems. */
.gi-star-node.has-pending::after,
.gi-star-gem.has-pending::after {
  content: "";
  position: absolute;
  z-index: 6;
  top: -3px;
  right: -3px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #f0b44d;
  box-shadow:
    0 0 0 2px color-mix(in srgb, #f0b44d 28%, transparent),
    0 0 10px color-mix(in srgb, #f0b44d 85%, transparent);
  animation: gi-pending-pulse 1.5s ease-in-out infinite;
  pointer-events: none;
}

.gi-pop-pending {
  display: flex;
  align-items: center;
  gap: 5px;
  margin: 5px 0;
  padding: 4px 6px;
  border-radius: 6px;
  background: color-mix(in srgb, #f0b44d 12%, transparent);
  color: #e8b45d;
  font-size: var(--gi-text-xs);
}

.gi-pop-pending-dot {
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #f0b44d;
  box-shadow: 0 0 7px color-mix(in srgb, #f0b44d 80%, transparent);
  animation: gi-pending-pulse 1.5s ease-in-out infinite;
}

@keyframes gi-pending-pulse {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.22); opacity: 0.65; }
}

@keyframes gi-pending-glow {
  0%, 100% { box-shadow: 0 0 0 1px color-mix(in srgb, #f0b44d 10%, transparent), 0 4px 14px color-mix(in srgb, #000 22%, transparent); }
  50% { box-shadow: 0 0 0 1px color-mix(in srgb, #f0b44d 34%, transparent), 0 4px 20px color-mix(in srgb, #f0b44d 20%, transparent); }
}

.gi-task-list,
.gi-topo-list {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  padding: 4px;
  border: 1px solid var(--gi-line);
  border-radius: 9px;
  background: color-mix(in srgb, var(--gi-canvas) 32%, transparent);
}

.gi-topo-list[hidden] {
  display: none;
}

.gi-task-row {
  display: flex;
  width: 100%;
  min-width: 0;
  align-items: center;
  gap: 7px;
  padding: 4px 6px;
  border-radius: 6px;
  color: var(--gi-ink);
  text-align: left;
  transition: background 130ms var(--gi-ease);
}

.gi-task-row:hover {
  background: color-mix(in srgb, var(--gi-ink) 5%, transparent);
}

.gi-task-row.is-selected {
  background: color-mix(in srgb, var(--gi-accent) 10%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--gi-accent) 34%, transparent);
}

.gi-task-orb {
  display: inline-flex;
  width: 20px;
  height: 20px;
  flex: none;
}

.gi-task-orb .orb,
.gi-task-orb .orb-canvas {
  display: block;
  width: 20px;
  height: 20px;
}

.gi-task-main {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 0;
}

.gi-task-title {
  overflow: hidden;
  color: var(--gi-ink);
  font-size: var(--gi-text-xs);
  font-weight: 520;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-task-meta {
  overflow: hidden;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-task-badges {
  display: inline-flex;
  max-width: 46%;
  flex: none;
  align-items: center;
  justify-content: flex-end;
  gap: 3px;
  overflow: hidden;
}

.gi-list-gate {
  flex: none;
  padding: 0 4px;
  border-radius: 4px;
  background: var(--gi-pill);
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
  line-height: 15px;
  white-space: nowrap;
}

.gi-list-gate.is-pass { color: var(--gi-emerald); }
.gi-list-gate.is-warn { color: var(--gi-amber); }
.gi-list-gate.is-fail { color: var(--gi-crimson); }
.gi-list-gate.is-approved { color: var(--gi-emerald); }
.gi-list-gate.is-pending { color: var(--gi-sky); }
.gi-list-gate.is-rejected { color: var(--gi-crimson); }

.gi-task-caret {
  flex: none;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
}

/* Node card: conclusion first, files collapsed */
.gi-node-summary {
  padding: 6px 8px;
  border-radius: 7px;
  background: color-mix(in srgb, var(--gi-ink) 4%, transparent);
  color: var(--gi-ink);
  font-size: var(--gi-text-xs);
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}

.gi-node-summary[hidden] {
  display: none;
}

.gi-node-files-block {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.gi-node-files-block[hidden] {
  display: none;
}

.gi-node-files-toggle {
  width: 100%;
  padding: 4px 7px;
  border: 1px solid var(--gi-border);
  border-radius: 6px;
  background: var(--gi-pill);
  color: var(--gi-ink-soft);
  font-size: var(--gi-text-xs);
  text-align: left;
}

.gi-node-files-toggle:hover:not(:disabled) {
  border-color: var(--gi-border-strong);
  color: var(--gi-ink);
}

.gi-node-files-toggle:disabled {
  cursor: default;
  color: var(--gi-ink-faint);
  opacity: 0.72;
}

.gi-node-files[hidden] {
  display: none;
}

.gi-brain-overview {
  display: flex;
  width: 100%;
  flex-direction: column;
  gap: 3px;
}

.gi-brain-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  color: var(--gi-ink-faint);
  font-size: var(--gi-text-xs);
}

.gi-brain-row strong {
  overflow: hidden;
  color: var(--gi-ink);
  font-size: var(--gi-text-xs);
  font-weight: 540;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-brain-ctx.is-warn { color: var(--gi-amber); }
.gi-brain-ctx.is-bad { color: var(--gi-crimson); }

.gi-btn.is-danger {
  border-color: color-mix(in srgb, var(--gi-amber) 38%, transparent);
  color: var(--gi-amber);
}

.gi-btn.is-primary {
  border-color: color-mix(in srgb, var(--gi-emerald) 38%, transparent);
  background: color-mix(in srgb, var(--gi-emerald) 10%, transparent);
  color: var(--gi-emerald);
}

.gi-ctx-chip-expanded-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

/* ==================================================================
 * Phase 3 \u2014 dual-bar scorecard, Star Map, Execution Graph, Settings
 * ================================================================== */

.gi-cockpit {
  --gi-p3-surface: var(--color-background-secondary, var(--gi-pill, #1b1f2a));
  --gi-p3-surface-raised: var(--color-background-primary, var(--gi-surface-raised, #232838));
  --gi-p3-text: var(--color-text-primary, var(--gi-ink, #e8ecf4));
  --gi-p3-muted: var(--color-text-secondary, var(--gi-ink-faint, #8b94a6));
  --gi-p3-border: var(--color-border-primary, rgba(148, 163, 184, 0.22));
  --gi-p3-border-soft: var(--color-border-secondary, rgba(148, 163, 184, 0.12));
  --gi-p3-accent: var(--color-accent, var(--gi-accent, #60a5fa));
  --gi-p3-track: color-mix(in srgb, var(--gi-p3-text) 9%, transparent);
  position: relative;
}

.gi-cockpit.is-embedded .side-cockpit,
.gi-cockpit.is-embedded .gi-page {
  padding: 0;
}

.gi-cockpit.is-embedded .gi-embedded-shell {
  display: block;
  min-height: 0;
}

.gi-cockpit.is-embedded .gi-page {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* ---------------- equal-scale dual-bar scorecard ---------------- */

.gi-dual-scorecard {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 9px;
  border: 1px solid var(--gi-p3-border-soft);
  border-radius: 10px;
  background: var(--gi-p3-surface);
  color: var(--gi-p3-text);
  min-height: 84px;
  box-sizing: border-box;
}

.gi-dual-scorecard.is-empty {
  align-items: center;
  justify-content: center;
  min-height: 68px;
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
}

.gi-dual-row {
  display: flex;
  width: 100%;
  min-width: 0;
  flex-direction: column;
  gap: 4px;
  font-size: var(--gi-text-sm, 12.5px);
  line-height: 1.2;
}

/* Line 1: identity + total on the left, cache hit rate on the right. */
.gi-dual-head {
  display: flex;
  width: 100%;
  min-width: 0;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.gi-dual-identity {
  display: inline-flex;
  min-width: 0;
  flex: 1 1 auto;
  align-items: baseline;
  gap: 6px;
  overflow: hidden;
}

.gi-dual-label {
  flex: 0 1 auto;
  overflow: hidden;
  color: var(--gi-p3-text);
  font-size: var(--gi-text-md, 14px);
  font-weight: 620;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-dual-value {
  flex: 0 0 auto;
  color: var(--gi-p3-text);
  font-size: var(--gi-text-md, 14px);
  font-weight: 700;
  letter-spacing: -0.01em;
  text-align: right;
  white-space: nowrap;
}

.gi-dual-cache {
  flex: 0 0 auto;
  margin-left: auto;
  overflow: hidden;
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs, 12px);
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Line 3: full-width muted metadata, never squeezed by the bar row. */
.gi-dual-meta {
  width: 100%;
  min-width: 0;
  margin: 0;
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs, 12px);
  line-height: 1.2;
  text-align: left;
  white-space: normal;
  overflow-wrap: anywhere;
}

/* One 100%-wide track per row: left origins and right boundaries align. */
.gi-dual-track {
  position: relative;
  display: block;
  width: 100%;
  height: 9px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--gi-p3-track);
}

.gi-dual-bar {
  display: flex;
  height: 100%;
  min-width: 0;
  overflow: hidden;
  border-radius: 999px;
  transition: width 320ms cubic-bezier(0.22, 1, 0.36, 1);
}

.gi-dual-bar:not(.is-empty) {
  min-width: 6px;
}

.gi-dual-bar.is-empty {
  opacity: 0.35;
}

.gi-dual-cached {
  display: block;
  height: 100%;
  min-width: 0;
  background: color-mix(in srgb, var(--gi-p3-accent) 42%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--gi-p3-accent) 34%, transparent);
}

.gi-dual-net {
  display: block;
  height: 100%;
  min-width: 0;
  background: var(--gi-p3-accent);
}

.gi-dual-row.is-subagents .gi-dual-cached {
  background: color-mix(in srgb, var(--gi-emerald, #34d399) 40%, transparent);
}

.gi-dual-row.is-subagents .gi-dual-net {
  background: var(--gi-emerald, #34d399);
}

/* ---------------- Star Map ---------------- */

.gi-star-map {
  position: relative;
  width: 100%;
}

.gi-star-canvas {
  position: relative;
  width: 100%;
  /* Give the three tiers (Brain / Primary / Settled) real vertical air. */
  min-height: 380px;
  overflow: visible;
  border: 1px solid var(--gi-p3-border-soft);
  border-radius: 12px;
  background:
    radial-gradient(circle at 50% 4%, color-mix(in srgb, var(--gi-p3-accent) 11%, transparent), transparent 44%),
    var(--gi-p3-surface);
  box-sizing: border-box;
}

.gi-star-canvas:focus-visible {
  outline: 1px solid var(--gi-p3-accent);
  outline-offset: -2px;
}

.gi-star-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}

.gi-star-tether {
  fill: none;
  stroke: color-mix(in srgb, var(--gi-p3-text) 16%, transparent);
  stroke-width: 0.9;
  stroke-dasharray: 2.5 3.5;
}

.gi-star-tether.is-active {
  stroke: color-mix(in srgb, var(--gi-p3-accent) 42%, transparent);
}

.gi-star-tether.is-alert {
  stroke: color-mix(in srgb, #f59e0b 50%, transparent);
  stroke-dasharray: none;
}

.gi-star-tether.is-settled {
  stroke: color-mix(in srgb, var(--gi-p3-text) 9%, transparent);
}

/* Upstream linkage is preserved: primary\u2192primary curves and settled lineage. */
.gi-star-tether.is-dependency {
  stroke: color-mix(in srgb, var(--gi-p3-accent) 42%, transparent);
  stroke-width: 1.05;
  stroke-dasharray: none;
}

.gi-star-tether.is-lineage {
  stroke: color-mix(in srgb, var(--gi-p3-text) 24%, transparent);
  stroke-width: 0.85;
  stroke-dasharray: 2 3;
}

/* Brain \u2192 promoted settled ancestor: calm, continuous lineage stroke. */
.gi-star-tether.is-brain-bridge {
  stroke: color-mix(in srgb, var(--gi-p3-text) 30%, transparent);
  stroke-width: 1;
  stroke-dasharray: 2 2.5;
}

.gi-star-tether.is-highlight {
  stroke: color-mix(in srgb, var(--gi-p3-accent) 88%, transparent);
  stroke-width: 1.5;
  opacity: 1;
}

.gi-star-tether.is-dimmed {
  opacity: 0.22;
}

.gi-star-brain,
.gi-star-node,
.gi-star-gem {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  transform: translate(-50%, -50%);
  border: 0;
  background: transparent;
  color: var(--gi-p3-text);
  cursor: pointer;
}

.gi-star-brain {
  width: 68px;
  height: 68px;
  border-radius: 50%;
}

.gi-star-brain-ring {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.gi-context-arc-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
  overflow: visible;
}

.gi-context-arc-track {
  fill: none;
  stroke: color-mix(in srgb, var(--gi-p3-text) 8%, transparent);
  stroke-width: 2.4;
}

.gi-context-arc {
  fill: none;
  stroke: var(--gi-p3-muted);
  stroke-width: 2.6;
  stroke-linecap: round;
  transition: stroke-dasharray 420ms cubic-bezier(0.22, 1, 0.36, 1), stroke 240ms ease;
}

.gi-star-brain[data-context-tone="warn"] .gi-context-arc {
  filter: drop-shadow(0 0 3px color-mix(in srgb, var(--gi-amber) 48%, transparent));
}

.gi-star-brain[data-context-tone="critical"] .gi-context-arc {
  filter: drop-shadow(0 0 4px color-mix(in srgb, var(--gi-crimson) 52%, transparent));
}

.gi-star-brain-canvas {
  position: relative;
  z-index: 1;
  width: 58px;
  height: 58px;
}

/* State-driven Brain Orb palette: silver idle, indigo working, amber/crimson. */
.gi-star-brain {
  --brain-hue: #9fb0c4;
  --brain-accent: #e4edf7;
  --brain-glow: rgba(174, 192, 212, 0.34);
  --brain-arc: #9aafc5;
  transition: filter 260ms ease;
}

.gi-star-brain::before {
  position: absolute;
  inset: -7px;
  z-index: 0;
  border-radius: 50%;
  background: radial-gradient(circle, var(--brain-glow), transparent 68%);
  opacity: 0.8;
  content: "";
  pointer-events: none;
}

.gi-star-brain .gi-context-arc {
  stroke: var(--brain-arc);
}

.gi-star-brain[data-brain-state="working"] {
  filter: saturate(1.08);
}

.gi-star-brain[data-brain-state="working"]::before {
  animation: gi-brain-breathe 2.6s ease-in-out infinite;
}

.gi-star-brain[data-brain-state="working"] .gi-star-brain-ring::after {
  position: absolute;
  inset: 1px;
  border: 1px solid color-mix(in srgb, var(--brain-accent) 58%, transparent);
  border-radius: 50%;
  box-shadow: 0 0 10px color-mix(in srgb, var(--brain-accent) 32%, transparent);
  content: "";
  animation: gi-brain-ring 2.4s ease-in-out infinite;
  pointer-events: none;
}

.gi-star-brain[data-brain-state="warning"]::before {
  opacity: 1;
}

.gi-star-brain[data-brain-state="error"]::before {
  opacity: 1;
}

.gi-star-brain[data-brain-state="error"] .gi-star-brain-ring::after {
  position: absolute;
  inset: -2px;
  border: 1px solid color-mix(in srgb, var(--brain-arc) 62%, transparent);
  border-radius: 50%;
  content: "";
  pointer-events: none;
}

@keyframes gi-brain-breathe {
  0%, 100% { opacity: 0.55; transform: scale(0.98); }
  50% { opacity: 0.95; transform: scale(1.04); }
}

@keyframes gi-brain-ring {
  0%, 100% { opacity: 0.28; transform: scale(0.96); }
  50% { opacity: 0.8; transform: scale(1.03); }
}

.gi-context-badge {
  position: absolute;
  top: calc(100% + 2px);
  left: 50%;
  z-index: 2;
  padding: 1px 5px;
  border: 1px solid var(--gi-p3-border-soft);
  border-radius: 999px;
  background: var(--gi-p3-surface-raised);
  color: var(--gi-p3-text);
  font-size: var(--gi-text-xs);
  line-height: 1.4;
  white-space: nowrap;
  transform: translateX(-50%);
}

.gi-context-ttl {
  position: absolute;
  top: calc(100% + 24px);
  left: 50%;
  z-index: 2;
  padding: 0 5px;
  border-radius: 999px;
  background: color-mix(in srgb, #e0a84f 18%, transparent);
  color: #e0a84f;
  font-size: var(--gi-text-xs);
  line-height: 1.35;
  white-space: nowrap;
  transform: translateX(-50%);
}

.gi-star-node {
  width: var(--star-size, 58px);
  height: var(--star-size, 58px);
  border-radius: 50%;
}

.gi-star-node .orb,
.gi-star-node .orb-canvas {
  width: var(--star-size, 58px);
  height: var(--star-size, 58px);
}

.gi-star-node .orb {
  position: relative;
  display: block;
}

.gi-star-node.is-alert {
  border-radius: 50%;
  box-shadow:
    0 0 0 1px color-mix(in srgb, #e05555 45%, transparent),
    0 0 0 4px color-mix(in srgb, #e05555 12%, transparent);
  animation: gi-alert-pulse 2.4s ease-in-out infinite;
}

.gi-star-node[data-tone="warn"].is-alert {
  box-shadow:
    0 0 0 1px color-mix(in srgb, #e0a84f 48%, transparent),
    0 0 0 4px color-mix(in srgb, #e0a84f 13%, transparent);
}

.gi-star-node.is-selected,
.gi-star-gem.is-selected {
  outline: 1.5px solid var(--gi-p3-accent);
  outline-offset: 3px;
}

.gi-star-caption {
  position: absolute;
  top: calc(100% + 3px);
  left: 50%;
  display: flex;
  width: 84px;
  flex-direction: column;
  align-items: center;
  gap: 0;
  pointer-events: none;
  transform: translateX(-50%);
}

.gi-star-title {
  max-width: 84px;
  overflow: hidden;
  color: var(--gi-p3-text);
  font-size: var(--gi-text-xs);
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-star-timer {
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
  line-height: 1.2;
}

.gi-star-timer.is-live {
  color: var(--gi-p3-accent);
}

.gi-star-model {
  position: absolute;
  right: -2px;
  bottom: -2px;
  display: inline-flex;
  width: 15px;
  height: 15px;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--gi-p3-surface-raised);
  box-shadow: 0 0 0 1px var(--gi-p3-border-soft);
}

.gi-star-model svg {
  width: 10px;
  height: 10px;
}

.gi-star-gem {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  cursor: pointer;
  transition: transform 120ms ease, filter 160ms ease;
}

/* ---- in-stage settled bridge micro-orb (compact, calm halo, no caption) ---- */
.gi-star-node.is-bridge {
  width: var(--star-size, 16px);
  height: var(--star-size, 16px);
  border-radius: 50%;
  transition: filter 160ms ease, transform 140ms ease;
}

.gi-star-node.is-bridge .orb,
.gi-star-node.is-bridge .orb-canvas {
  width: var(--star-size, 16px);
  height: var(--star-size, 16px);
  border-radius: 50%;
}

.gi-star-node.is-bridge .gi-star-bridge-ring {
  position: absolute;
  inset: -1.5px;
  border: 1px solid color-mix(in srgb, var(--gi-p3-text) 34%, transparent);
  border-radius: 50%;
  pointer-events: none;
}

.gi-star-node.is-bridge .gi-star-bridge-glow {
  position: absolute;
  inset: -4px;
  z-index: -1;
  border-radius: 50%;
  background: color-mix(in srgb, var(--gi-p3-accent) 42%, transparent);
  opacity: 0.2;
  filter: blur(4px);
  pointer-events: none;
}

.gi-star-node.is-bridge:hover,
.gi-star-node.is-bridge:focus-visible {
  z-index: 4;
  filter: brightness(1.22);
  outline: 1px solid color-mix(in srgb, var(--gi-p3-accent) 60%, transparent);
  outline-offset: 2px;
}

.gi-star-node.is-bridge.is-related {
  filter: brightness(1.12);
}

.gi-star-node.is-bridge.is-related .gi-star-bridge-ring {
  border-color: color-mix(in srgb, var(--gi-p3-accent) 58%, transparent);
  box-shadow: 0 0 8px color-mix(in srgb, var(--gi-p3-accent) 26%, transparent);
}

.gi-star-node.is-bridge.is-hovered .gi-star-bridge-ring {
  border-color: color-mix(in srgb, var(--gi-p3-accent) 82%, transparent);
}

.gi-star-gem:hover,
.gi-star-gem:focus-visible {
  z-index: 4;
  filter: brightness(1.2);
  outline: 1px solid color-mix(in srgb, var(--gem-color) 72%, transparent);
  outline-offset: 2px;
  transform: translate(-50%, -50%) scale(1.18);
}

.gi-star-gem.is-related {
  outline: 1px solid color-mix(in srgb, var(--gi-p3-accent) 62%, transparent);
  outline-offset: 2px;
  filter: brightness(1.16);
}

.gi-star-node.is-related {
  filter: brightness(1.1);
}

.gi-star-node.is-related .orb {
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--gi-p3-accent) 36%, transparent),
    0 0 12px color-mix(in srgb, var(--gi-p3-accent) 22%, transparent);
  border-radius: 50%;
}

.gi-star-node.is-hovered {
  filter: brightness(1.08);
}

.gi-star-gem .orb,
.gi-star-gem canvas {
  width: 14px;
  height: 14px;
  border-radius: 50%;
}

.gi-star-gem-glow {
  position: absolute;
  inset: -3px;
  z-index: -1;
  border-radius: 50%;
  background: var(--gem-color, var(--gi-p3-accent));
  opacity: 0.18;
  filter: blur(4px);
}

.gi-star-gem.is-resolved-failure .gi-star-gem-glow {
  background: #b45a5a;
  opacity: 0.28;
}

.gi-star-gem.is-resolved-failure {
  filter: saturate(0.45) brightness(0.9);
}

.gi-star-gem.just-settled,
.gi-star-node.just-settled {
  animation: gi-settle-halo 2s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

.gi-star-settled {
  display: contents;
}

.gi-star-settled[hidden] {
  display: none;
}

.gi-star-gems {
  display: contents;
}

/* Sleek interactive strip: label left, \u201Copen graph \u203A\u201D right. */
.gi-star-settled-bar {
  position: absolute;
  right: 14px;
  left: 14px;
  top: var(--settled-header-y, 0);
  z-index: 3;
  display: flex;
  height: 22px;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 0 7px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--gi-p3-muted);
  font: inherit;
  cursor: pointer;
  transition: border-color 140ms ease, background 140ms ease, color 140ms ease;
}

.gi-star-settled-bar:hover,
.gi-star-settled-bar:focus-visible {
  border-color: color-mix(in srgb, var(--gi-p3-accent) 34%, transparent);
  background: color-mix(in srgb, var(--gi-p3-accent) 7%, transparent);
  color: var(--gi-p3-text);
  outline: none;
}

.gi-star-settled-label {
  display: inline-flex;
  flex: 1 1 auto;
  align-items: center;
  gap: 8px;
  color: inherit;
  font-size: var(--gi-text-sm);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  white-space: nowrap;
}

.gi-star-settled-label::after {
  height: 1px;
  flex: 1 1 auto;
  min-width: 18px;
  background: linear-gradient(
    to right,
    color-mix(in srgb, var(--gi-p3-text) 13%, transparent),
    transparent
  );
  content: "";
}

.gi-star-settled-hint {
  flex: none;
  color: color-mix(in srgb, var(--gi-p3-text) 48%, transparent);
  font-size: var(--gi-text-xs);
  white-space: nowrap;
}

.gi-star-settled-bar:hover .gi-star-settled-hint {
  color: var(--gi-p3-accent);
}

.gi-star-empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
  text-align: center;
}

/* ---------------- floating detail popover ---------------- */

.gi-star-popover {
  position: absolute;
  z-index: 40;
  width: min(280px, calc(100% - 16px));
  max-height: 320px;
  padding: 9px 10px;
  overflow: auto;
  border: 1px solid var(--gi-p3-border);
  border-radius: 11px;
  background: var(--gi-p3-surface-raised);
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.32);
  color: var(--gi-p3-text);
  font-size: var(--gi-text-xs);
  line-height: 1.4;
}

.gi-pop-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 5px;
}

.gi-pop-head strong {
  min-width: 0;
  font-size: var(--gi-text-lg);
  line-height: 1.3;
}

.gi-pop-relations {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 5px;
}

.gi-pop-rel-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.gi-pop-rel {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 2px 5px;
  border: 1px solid transparent;
  border-radius: 5px;
  background: color-mix(in srgb, var(--gi-p3-text) 4%, transparent);
  color: var(--gi-p3-text);
  font: inherit;
  font-size: var(--gi-text-xs);
  text-align: left;
}

.gi-pop-rel:hover {
  border-color: color-mix(in srgb, var(--gi-p3-accent) 26%, transparent);
}

.gi-pop-rel em {
  flex: none;
  color: var(--gi-p3-muted);
  font-style: normal;
}

.gi-pop-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 6px;
}

.gi-pop-tags .gi-pill,
.gi-pop-review {
  padding: 1px 5px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--gi-p3-text) 7%, transparent);
  font-size: var(--gi-text-xs);
}

.gi-pop-review.is-approved {
  color: var(--gi-emerald, #34d399);
}

.gi-pop-review.is-rejected {
  color: #e05555;
}

.gi-pop-executor {
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
}

.gi-pop-kv-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
  margin: 4px 0 6px;
}

.gi-pop-kv {
  display: flex;
  min-width: 0;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
}

.gi-pop-kv > span {
  min-width: 0;
  flex: 1 1 auto;
  overflow-wrap: anywhere;
}

.gi-pop-kv strong {
  flex: 0 0 auto;
  color: var(--gi-p3-text);
  font-weight: 560;
  white-space: nowrap;
}

.gi-pop-section-title {
  margin: 5px 0 3px;
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-sm);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.gi-pop-summary {
  display: -webkit-box;
  overflow: hidden;
  color: var(--gi-p3-text);
  font-size: var(--gi-text-xs);
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.gi-pop-buckets {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.gi-pop-bucket {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 2px 6px;
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
}

.gi-pop-bucket-bar {
  grid-column: 1 / -1;
  height: 3px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--gi-p3-track);
}

.gi-pop-bucket-bar i {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--gi-p3-accent);
}

.gi-pop-recommend {
  margin-top: 6px;
  padding: 5px 6px;
  border-radius: 7px;
  background: color-mix(in srgb, #e0a84f 12%, transparent);
  color: #d8a04a;
  font-size: var(--gi-text-xs);
}

.gi-pop-recommend.is-critical {
  background: color-mix(in srgb, #e05555 14%, transparent);
  color: #e47a7a;
}

.gi-pop-attempts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 3px;
  margin: 5px 0;
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
}

.gi-pop-attempt {
  padding: 0 5px;
  border: 1px solid var(--gi-p3-border-soft);
  border-radius: 999px;
  background: transparent;
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
  cursor: pointer;
}

.gi-pop-attempt.is-active {
  border-color: var(--gi-p3-accent);
  color: var(--gi-p3-text);
}

.gi-graph-file {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 6px;
  padding: 2px 4px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--gi-p3-muted);
  font: inherit;
  font-size: var(--gi-text-xs);
  text-align: left;
  cursor: pointer;
}

.gi-graph-file:hover {
  background: color-mix(in srgb, var(--gi-p3-text) 7%, transparent);
  color: var(--gi-p3-text);
}

.gi-graph-fpath {
  overflow: hidden;
  flex: 1;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.diff-add {
  color: var(--gi-emerald, #34d399);
}

.diff-del {
  color: #e07a7a;
}

.gi-graph-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 7px;
}

.gi-pop-empty,
.gi-graph-muted {
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
}

/* ---------------- Execution Graph ---------------- */

.gi-git-graph {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--gi-p3-border-soft);
  border-radius: 12px;
  background: var(--gi-p3-surface);
  color: var(--gi-p3-text);
}

.gi-graph-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 9px;
  border-bottom: 1px solid var(--gi-p3-border-soft);
}

.gi-graph-back {
  padding: 1px 4px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--gi-p3-text);
  font: inherit;
  font-size: var(--gi-text-xs);
  cursor: pointer;
}

.gi-graph-back:hover {
  background: color-mix(in srgb, var(--gi-p3-text) 7%, transparent);
}

.gi-graph-count {
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
  white-space: nowrap;
}

.gi-graph-body {
  --graph-track-width: 48px;
  position: relative;
  display: block;
  padding-left: var(--graph-track-width);
}

.gi-graph-svg {
  position: absolute;
  top: 0;
  left: 0;
  display: block;
  overflow: visible;
  pointer-events: none;
}

.gi-graph-rows {
  position: relative;
  min-width: 0;
  padding-left: 0;
  overflow-x: hidden;
}

.gi-graph-row {
  position: relative;
  border-bottom: 1px solid var(--gi-p3-border-soft);
}

.gi-graph-row:last-child {
  border-bottom: 0;
}

/*
 * Two-line row header: title on top, a wrapping metadata line below
 * (engine \xB7 status \xB7 elapsed \xB7 time \xB7 diff \xB7 retries) and the chevron
 * right-aligned beside the title. Flex + wrap keeps every pill at its natural
 * width and lets narrow 320\u2013360px panels push surplus pills onto another meta
 * line instead of squeezing them into clipped, overlapping slivers.
 */
.gi-graph-row-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  min-height: 46px;
  padding: 9px 7px 4px;
  border: 0;
  background: transparent;
  color: var(--gi-p3-text);
  font: inherit;
  font-size: var(--gi-text-md);
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  box-sizing: border-box;
}

.gi-graph-row-head > * {
  min-width: 0;
}

/* One flex row per header line: title + chevron, then the meta rail. */
.gi-graph-meta {
  display: flex;
  flex: 1 0 100%;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  min-width: 0;
  max-width: 100%;
}

.gi-graph-meta > * {
  flex-shrink: 0;
  white-space: nowrap;
  max-width: 100%;
}

.gi-graph-row-head > .gi-graph-engine,
.gi-graph-row-head > .gi-graph-status,
.gi-graph-meta > .gi-graph-engine,
.gi-graph-meta > .gi-graph-status {
  max-width: 100%;
  white-space: nowrap;
}

.gi-graph-row-head:hover {
  background: color-mix(in srgb, var(--gi-p3-text) 4%, transparent);
}

.gi-graph-title {
  flex: 1 1 auto;
  min-width: 0;
  align-self: center;
  overflow: hidden;
  font-size: var(--gi-text-md);
  font-weight: 560;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-graph-engine {
  padding: 1px 5px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--gi-p3-text) 7%, transparent);
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
  white-space: nowrap;
}

.gi-graph-engine[data-provider="anthropic"] { color: var(--gi-terracotta, #d97757); }
.gi-graph-engine[data-provider="openai"] { color: var(--gi-emerald, #34d399); }
.gi-graph-engine[data-provider="deepseek"] { color: var(--gi-sky, #38bdf8); }

.gi-graph-status {
  padding: 1px 5px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--gi-p3-text) 7%, transparent);
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
  white-space: nowrap;
}

.gi-graph-status.is-run,
.gi-graph-status.is-verify { color: var(--gi-p3-accent); }
.gi-graph-status.is-pass { color: var(--gi-emerald, #34d399); }
.gi-graph-status.is-fail,
.gi-graph-status.is-alert { color: #e07a7a; }
.gi-graph-status.is-warn { color: #e0a84f; }

/* The trunk header is the Brain, never a task waiting for attention. */
.gi-graph-status.is-brain {
  background: color-mix(in srgb, var(--gi-p3-accent) 10%, transparent);
  color: var(--gi-p3-muted);
}

.gi-graph-status.is-brain.is-run {
  color: var(--gi-p3-accent);
}

.gi-graph-status.is-brain.is-warn {
  color: #e0a84f;
}

.gi-graph-status.is-brain.is-fail {
  color: #e07a7a;
}

.gi-graph-elapsed,
.gi-graph-diff {
  justify-self: start;
}

.gi-graph-elapsed,
.gi-graph-time,
.gi-graph-diff,
.gi-graph-retry {
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-sm);
  white-space: nowrap;
}

/* Relative/absolute task time: always its own in-flow flex item, never an
 * absolutely positioned overlay that could sit on top of a status pill. */
.gi-graph-time {
  flex-shrink: 0;
  font-size: var(--gi-text-xs);
  white-space: nowrap;
  opacity: 0.82;
}

.gi-graph-diff em {
  color: #e07a7a;
  font-style: normal;
}

.gi-graph-retry {
  padding: 0 4px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--gi-p3-accent) 12%, transparent);
  color: var(--gi-p3-accent);
}

.gi-graph-chevron {
  flex: 0 0 auto;
  align-self: center;
  justify-self: end;
  margin-left: auto;
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
}

.gi-graph-row.is-alert .gi-graph-row-head {
  background: color-mix(in srgb, #e05555 4%, transparent);
}

.gi-graph-row.is-settled {
  opacity: 0.82;
}

.gi-graph-accordion {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 2px 8px 9px;
  border-top: 1px dashed var(--gi-p3-border-soft);
}

.gi-graph-summary {
  margin: 4px 0 0;
  color: var(--gi-p3-text);
  font-size: var(--gi-text-xs);
  line-height: 1.45;
}

.gi-graph-checks,
.gi-graph-attempts {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
}

.gi-graph-check {
  padding: 1px 5px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--gi-p3-text) 6%, transparent);
}

.gi-graph-check.is-pass { color: var(--gi-emerald, #34d399); }
.gi-graph-check.is-fail { color: #e07a7a; }
.gi-graph-check.is-warn,
.gi-graph-check.is-pending { color: #e0a84f; }

.gi-graph-attempt {
  padding: 0 5px;
  border: 1px solid var(--gi-p3-border-soft);
  border-radius: 999px;
  background: transparent;
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
  cursor: pointer;
}

.gi-graph-attempt.is-active {
  border-color: var(--gi-p3-accent);
  color: var(--gi-p3-text);
}

.gi-graph-section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 2px;
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.gi-graph-files {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.gi-graph-resolved {
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
}

.gi-graph-empty {
  padding: 22px 10px;
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
  text-align: center;
}

.gi-lane-line {
  stroke: var(--lane-color, var(--gi-p3-border));
  stroke-width: 1.2;
  opacity: 0.55;
}

.gi-lane-line.is-trunk {
  stroke: color-mix(in srgb, var(--gi-p3-accent) 72%, transparent);
  stroke-width: 1.7;
  opacity: 0.9;
}

/* Child lanes are short-lived branch segments, never full-height spines. */
.gi-lane-line.is-branch {
  opacity: 0.42;
  stroke-dasharray: none;
}

.gi-lane-node {
  fill: var(--lane-color, var(--gi-p3-accent));
  stroke: var(--gi-p3-surface);
  stroke-width: 1.2;
}

.gi-lane-node.is-brain {
  fill: var(--gi-p3-accent);
}

.gi-lane-node.is-settled {
  opacity: 0.62;
}

.gi-lane-node.is-resolved-failure {
  fill: #b45a5a;
  opacity: 0.6;
}

.gi-lane-node.is-alert {
  fill: #e05555;
  stroke: #f0a0a0;
  stroke-width: 1.6;
}

.gi-lane-pulse {
  fill: none;
  stroke: var(--lane-color, var(--gi-p3-accent));
  stroke-width: 1;
  opacity: 0.45;
  animation: gi-lane-pulse 2s ease-out infinite;
}

.gi-lane-alert-ring {
  fill: none;
  stroke: #e05555;
  stroke-width: 1.2;
  opacity: 0.7;
}

.gi-lane-link {
  fill: none;
  stroke: var(--lane-color, var(--gi-p3-border));
  stroke-width: 1;
  opacity: 0.45;
}

/* Fork elbows leave the trunk near the root row; merges are solid and clear. */
.gi-lane-link.is-fork {
  stroke-width: 1.4;
  opacity: 0.75;
}

.gi-lane-link.is-merge {
  stroke-width: 1.6;
  opacity: 0.82;
  stroke-dasharray: none;
}

.gi-lane-merge-dot {
  fill: var(--lane-color, var(--gi-p3-accent));
  opacity: 0.95;
}

/* Junction where a root task forks out of the trunk; follows the row bottom. */
.gi-lane-fork-dot {
  fill: var(--lane-color, var(--gi-p3-accent));
  opacity: 0.85;
}

.gi-lane-link.is-spawn {
  stroke-dasharray: 3 2;
}

.gi-lane-link.is-cross {
  stroke-dasharray: 1 2;
}

/* ---------------- Settings slide-over ---------------- */

.gi-settings-host {
  position: fixed;
  inset: 0;
  z-index: 120;
  overflow: auto;
  background: var(--gi-p3-surface, #1b1f2a);
  color: var(--gi-p3-text, #e8ecf4);
  overscroll-behavior: contain;
}

.gi-settings-panel {
  display: flex;
  min-height: 100%;
  flex-direction: column;
}

.gi-settings-top {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border-bottom: 1px solid var(--gi-p3-border-soft);
  background: var(--gi-p3-surface);
}

.gi-settings-back {
  flex: none;
  padding: 5px 9px;
  border: 1px solid var(--gi-p3-border);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gi-p3-text) 5%, transparent);
  color: var(--gi-p3-text);
  font: inherit;
  font-size: var(--gi-text-sm);
  line-height: 1.15;
  white-space: nowrap;
  transition: background 140ms ease, border-color 140ms ease;
  cursor: pointer;
}

.gi-settings-back:hover,
.gi-settings-back:focus-visible {
  border-color: color-mix(in srgb, var(--gi-p3-accent) 60%, transparent);
  background: color-mix(in srgb, var(--gi-p3-accent) 12%, transparent);
  outline: none;
}

.gi-settings-title {
  display: flex;
  min-width: 0;
  flex-direction: column;
}

.gi-settings-title {
  text-transform: none;
  letter-spacing: normal;
  color: var(--gi-p3-text);
}

.gi-settings-title strong {
  font-size: var(--gi-text-lg);
}

.gi-settings-title span {
  overflow: hidden;
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-settings-body {
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding: 10px 12px 24px;
}

.gi-settings-section {
  padding: 9px 10px;
  border: 1px solid var(--gi-p3-border-soft);
  border-radius: 10px;
  background: var(--gi-p3-surface-raised);
}

.gi-settings-section-head h3 {
  margin: 0 0 6px;
  color: var(--gi-p3-text);
  font-size: var(--gi-text-lg);
  font-weight: 600;
}

.gi-settings-hint {
  margin: 5px 0 0;
  font-size: var(--gi-text-sm);
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
  line-height: 1.4;
}

.gi-appearance-auto {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--gi-p3-text);
  font-size: var(--gi-text-xs);
}

.gi-theme-dot {
  width: 12px;
  height: 12px;
  border: 1px solid var(--gi-p3-border);
  border-radius: 50%;
  background: linear-gradient(135deg, #f5f7fb 50%, #161a25 50%);
}

.gi-seg-control {
  display: flex;
  width: 100%;
  gap: 3px;
  padding: 3px;
  overflow: hidden;
  border: 1px solid var(--gi-p3-border-soft);
  border-radius: 999px;
  background: color-mix(in srgb, var(--gi-p3-text) 5%, transparent);
  box-sizing: border-box;
}

.gi-seg-btn {
  min-width: 0;
  flex: 1 1 0;
  padding: 5px 8px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--gi-p3-muted);
  font: inherit;
  font-size: var(--gi-text-sm);
  line-height: 1.2;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: background 140ms ease, color 140ms ease, box-shadow 140ms ease;
  cursor: pointer;
}

.gi-seg-btn.is-active {
  background: color-mix(in srgb, var(--gi-p3-accent) 20%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--gi-p3-accent) 36%, transparent);
  color: var(--gi-p3-text);
  font-weight: 600;
}

.gi-range-row {
  display: grid;
  grid-template-columns: 68px minmax(0, 1fr) 38px;
  align-items: center;
  gap: 7px;
  margin-top: 5px;
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-md);
}

.gi-range-row input[type="range"] {
  width: 100%;
  accent-color: var(--gi-p3-accent);
}

.gi-range-row output {
  color: var(--gi-p3-text);
  font-size: var(--gi-text-sm);
  text-align: right;
}

.gi-settings-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--gi-p3-text);
  font-size: var(--gi-text-md);
}

.gi-switch {
  position: relative;
  width: 32px;
  height: 18px;
  flex: none;
  padding: 0;
  border: 1px solid color-mix(in srgb, var(--gi-p3-text) 16%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--gi-p3-text) 14%, transparent);
  box-sizing: border-box;
  transition: background 160ms ease, border-color 160ms ease;
  cursor: pointer;
}

.gi-switch span {
  position: absolute;
  top: 1px;
  left: 1px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--gi-p3-text);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  transition: transform 160ms ease;
}

.gi-switch.is-on {
  border-color: color-mix(in srgb, var(--gi-p3-accent) 70%, transparent);
  background: var(--gi-p3-accent);
}

.gi-switch.is-on span {
  left: 1px;
  background: var(--gi-p3-surface);
  transform: translateX(14px);
}

.gi-agent-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.gi-agent-row {
  display: grid;
  grid-template-columns: 8px minmax(48px, 1fr) auto minmax(40px, 1fr) auto;
  align-items: center;
  gap: 6px;
  min-height: 26px;
  font-size: var(--gi-text-md);
}

.gi-agent-row.is-missing {
  opacity: 0.55;
}

.gi-agent-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--gi-p3-muted);
}

.gi-agent-dot.is-on {
  background: var(--gi-emerald, #34d399);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--gi-emerald, #34d399) 16%, transparent);
}

.gi-agent-name {
  font-weight: 560;
}

.gi-badge {
  padding: 0 5px;
  border-radius: 999px;
  font-size: var(--gi-text-xs);
  white-space: nowrap;
}

.gi-badge.is-ok {
  background: color-mix(in srgb, var(--gi-emerald, #34d399) 14%, transparent);
  color: var(--gi-emerald, #34d399);
}

.gi-badge.is-muted {
  background: color-mix(in srgb, var(--gi-p3-text) 7%, transparent);
  color: var(--gi-p3-muted);
}

.gi-agent-version {
  overflow: hidden;
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-agent-default {
  display: inline-flex;
  min-height: 20px;
  align-items: center;
  justify-content: center;
  padding: 2px 8px;
  border: 1px solid var(--gi-p3-border-soft);
  border-radius: 999px;
  background: transparent;
  color: var(--gi-p3-muted);
  font: inherit;
  font-size: var(--gi-text-xs);
  line-height: 1.1;
  white-space: nowrap;
  transition: background 140ms ease, border-color 140ms ease, color 140ms ease;
  cursor: pointer;
}

.gi-agent-default.is-action:hover,
.gi-agent-default.is-action:focus-visible {
  border-color: color-mix(in srgb, var(--gi-p3-accent) 55%, transparent);
  background: color-mix(in srgb, var(--gi-p3-accent) 9%, transparent);
  color: var(--gi-p3-text);
  outline: none;
}

.gi-agent-default.is-active {
  border-color: transparent;
  background: var(--gi-p3-accent);
  box-shadow: 0 1px 2px color-mix(in srgb, var(--gi-p3-accent) 38%, transparent);
  color: var(--gi-p3-surface);
  font-weight: 650;
  cursor: default;
}

.gi-agent-default:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.gi-settings-secondary {
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--gi-p3-border);
  border-radius: 7px;
  background: color-mix(in srgb, var(--gi-p3-text) 4%, transparent);
  color: var(--gi-p3-text);
  font-size: var(--gi-text-sm);
  line-height: 1;
  white-space: nowrap;
  transition: background 140ms ease, border-color 140ms ease;
  cursor: pointer;
}

.gi-settings-secondary:hover,
.gi-settings-secondary:focus-visible {
  border-color: color-mix(in srgb, var(--gi-p3-accent) 58%, transparent);
  background: color-mix(in srgb, var(--gi-p3-accent) 11%, transparent);
  outline: none;
}

.gi-agent-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 7px;
}

.gi-agent-foot .gi-settings-hint {
  margin: 0;
}

.gi-scorecard-slot {
  flex: none;
}

@keyframes gi-alert-pulse {
  0%, 100% { opacity: 0.88; }
  50% { opacity: 1; }
}

@keyframes gi-settle-halo {
  0% {
    box-shadow: 0 0 0 0 color-mix(in srgb, var(--gi-p3-accent) 42%, transparent);
    filter: brightness(1.8);
  }
  35% {
    box-shadow: 0 0 0 8px color-mix(in srgb, var(--gi-p3-accent) 0%, transparent);
    filter: brightness(1.25);
  }
  100% {
    box-shadow: 0 0 0 0 transparent;
    filter: brightness(1);
  }
}

@keyframes gi-lane-pulse {
  0% { opacity: 0.45; r: 5; }
  100% { opacity: 0; r: 10; }
}

@media (max-width: 520px) {
  .gi-star-caption {
    width: 72px;
  }

  .gi-star-title {
    max-width: 72px;
  }

  .gi-graph-diff,
  .gi-graph-elapsed {
    display: none;
  }

  /* At 440px the timestamp stays visible: it is the most compact signal. */
  .gi-graph-time {
    font-size: var(--gi-text-xs);
  }

  .gi-settings-body {
    padding: 8px 9px 20px;
  }
}


/* ---------------- Brain palette \xB7 light Antigravity theme ---------------- */

.gi-cockpit[data-theme="light"] .gi-star-brain[data-brain-state="idle"],
:root[data-theme="light"] .gi-cockpit:not([data-theme="dark"]) .gi-star-brain[data-brain-state="idle"] {
  filter: brightness(0.9) saturate(1.12);
}

@media (prefers-color-scheme: light) {
  .gi-cockpit:not([data-theme="dark"]):not([data-theme="light"]) .gi-star-brain[data-brain-state="idle"] {
    filter: brightness(0.9) saturate(1.12);
  }
}

.gi-cockpit[data-theme="light"] .gi-star-brain[data-brain-state="warning"]::before,
.gi-cockpit[data-theme="light"] .gi-star-brain[data-brain-state="error"]::before,
:root[data-theme="light"] .gi-cockpit:not([data-theme="dark"]) .gi-star-brain[data-brain-state="warning"]::before,
:root[data-theme="light"] .gi-cockpit:not([data-theme="dark"]) .gi-star-brain[data-brain-state="error"]::before {
  opacity: 0.62;
}

/* ---------------- inline Git Graph accordion ---------------- */

.gi-inline-graph {
  border: 1px solid var(--gi-p3-border-soft);
  border-radius: 11px;
  background: var(--gi-p3-surface);
  overflow: hidden;
}

.gi-inline-graph-head {
  display: flex;
  width: 100%;
  min-height: 34px;
  align-items: center;
  gap: 8px;
  padding: 4px 9px;
  border: 0;
  background: transparent;
  color: var(--gi-p3-text);
  font: inherit;
  font-size: var(--gi-text-sm);
  text-align: left;
  cursor: pointer;
}

.gi-inline-graph-head:hover,
.gi-inline-graph-head:focus-visible {
  background: color-mix(in srgb, var(--gi-p3-text) 5%, transparent);
  outline: none;
}

.gi-inline-graph-title {
  flex: 0 0 auto;
  color: var(--gi-p3-text);
  font-size: var(--gi-text-lg);
  font-weight: 620;
  white-space: nowrap;
}

.gi-inline-graph-meta {
  min-width: 0;
  flex: 1 1 auto;
  overflow: hidden;
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-inline-graph-chevron {
  flex: none;
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-sm);
  transition: transform 160ms var(--gi-ease);
}

.gi-inline-graph.is-open .gi-inline-graph-chevron {
  transform: rotate(180deg);
}

.gi-inline-graph.is-open .gi-inline-graph-head {
  border-bottom: 1px solid var(--gi-p3-border-soft);
}

.gi-inline-graph .gi-git-graph {
  border: 0;
  border-radius: 0 0 11px 11px;
}

.gi-page-graph[hidden] {
  display: none;
}

/* ---------------- terminal failure diagnostics ---------------- */

.gi-failure-banner {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin: 5px 0 6px;
  padding: 7px 8px;
  border: 1px solid color-mix(in srgb, #e05555 34%, var(--gi-p3-border-soft));
  border-left: 3px solid #e05555;
  border-radius: 8px;
  background: color-mix(in srgb, #e05555 8%, transparent);
  color: var(--gi-p3-text);
  font-size: var(--gi-text-sm);
  line-height: 1.4;
}

.gi-failure-banner.is-timed_out,
.gi-failure-banner.is-idle_timeout,
.gi-failure-banner.is-loop_guard {
  border-color: color-mix(in srgb, #e0a84f 40%, var(--gi-p3-border-soft));
  border-left-color: #e0a84f;
  background: color-mix(in srgb, #e0a84f 9%, transparent);
}

.gi-failure-banner.is-cancelled {
  border-color: var(--gi-p3-border-soft);
  border-left-color: var(--gi-p3-muted);
  background: color-mix(in srgb, var(--gi-p3-text) 4%, transparent);
}

.gi-failure-head {
  display: flex;
  align-items: flex-start;
  gap: 6px;
}

.gi-failure-head strong {
  min-width: 0;
  font-weight: 620;
  word-break: break-word;
}

.gi-failure-icon {
  display: inline-flex;
  width: 16px;
  height: 16px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: color-mix(in srgb, #e05555 18%, transparent);
  color: #e47a7a;
  font-size: var(--gi-text-xs);
  font-weight: 700;
  line-height: 1;
}

.gi-failure-banner.is-timed_out .gi-failure-icon,
.gi-failure-banner.is-idle_timeout .gi-failure-icon,
.gi-failure-banner.is-loop_guard .gi-failure-icon {
  background: color-mix(in srgb, #e0a84f 20%, transparent);
  color: #d8a04a;
}

.gi-failure-hint,
.gi-failure-detail {
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
}

.gi-failure-detail {
  max-height: 4.2em;
  overflow: hidden;
  word-break: break-word;
}

/* ---------------- inline file disclosure / reveal ---------------- */

.gi-graph-files-toggle {
  display: flex;
  width: 100%;
  min-height: 26px;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 3px 7px;
  border: 1px solid var(--gi-p3-border-soft);
  border-radius: 7px;
  background: transparent;
  color: var(--gi-p3-text);
  font: inherit;
  font-size: var(--gi-text-sm);
  text-align: left;
  cursor: pointer;
}

.gi-graph-files-toggle:hover,
.gi-graph-files-toggle:focus-visible {
  border-color: color-mix(in srgb, var(--gi-p3-accent) 38%, var(--gi-p3-border-soft));
  background: color-mix(in srgb, var(--gi-p3-accent) 6%, transparent);
  outline: none;
}

.gi-graph-row.is-revealed {
  animation: gi-graph-reveal 1.6s var(--gi-ease);
}

.gi-star-gem.is-hovered {
  z-index: 4;
  outline: 1.5px solid var(--gi-p3-accent);
  outline-offset: 2px;
  filter: brightness(1.25);
}

.gi-pop-files-summary {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-top: 5px;
  padding-top: 5px;
  border-top: 1px dashed var(--gi-p3-border-soft);
  color: var(--gi-p3-muted);
  font-size: var(--gi-text-xs);
}

.gi-pop-attempts em {
  color: var(--gi-p3-text);
  font-style: normal;
}

.gi-pop-ttl.is-alert {
  color: #d8a04a;
}

@keyframes gi-graph-reveal {
  0% {
    background: color-mix(in srgb, var(--gi-p3-accent) 20%, transparent);
    box-shadow: inset 3px 0 0 var(--gi-p3-accent);
  }
  100% {
    background: transparent;
    box-shadow: inset 3px 0 0 transparent;
  }
}

/* Keep the narrow 440px panel free of cramped header remnants. */
@media (max-width: 520px) {
  .gi-graph-files-toggle,
  .gi-graph-row-head {
    font-size: var(--gi-text-sm);
  }
}

/* ------------------------------------------------------------------ *
 * Header session switcher
 * ------------------------------------------------------------------ */

.gi-session-popover {
  position: absolute;
  z-index: 40;
  top: calc(100% + 6px);
  left: 0;
  width: min(280px, calc(100vw - 24px));
  padding: 5px;
  border: 1px solid var(--gi-border-strong);
  border-radius: 10px;
  background: var(--surface-strong, var(--surface, #17181d));
  box-shadow: var(--gi-shadow-pop);
  color: var(--ink);
  font-size: var(--gi-text-sm);
}

.gi-session-option {
  display: flex;
  width: 100%;
  min-height: 28px;
  align-items: center;
  gap: 6px;
  padding: 5px 7px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font: inherit;
  text-align: left;
}

.gi-session-option:hover,
.gi-session-option:focus-visible {
  background: color-mix(in srgb, var(--ink) 9%, transparent);
  outline: none;
}

.gi-session-option.is-active {
  color: var(--gi-accent, #60a5fa);
}

.gi-session-option-title {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-session-badge {
  flex: none;
  padding: 0 5px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--ink) 12%, transparent);
  color: var(--ink-soft, var(--ink));
  font-size: var(--gi-text-xs);
}

.gi-session-project {
  flex: none;
  max-width: 82px;
  overflow: hidden;
  padding: 0 5px;
  border: 1px solid color-mix(in srgb, var(--ink) 14%, transparent);
  border-radius: 999px;
  color: var(--ink-faint);
  font-size: var(--gi-text-xs);
  font-weight: 500;
  letter-spacing: 0.01em;
  opacity: 0.82;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gi-session-check {
  flex: none;
  width: 12px;
  text-align: center;
}

.gi-session-divider {
  height: 1px;
  margin: 4px 2px;
  background: var(--gi-border);
}

.gi-session-heading {
  padding: 3px 7px;
  color: var(--ink-faint);
  font-size: var(--gi-text-xs);
  letter-spacing: 0.02em;
}

.gi-session-empty {
  padding: 4px 7px 6px;
  color: var(--ink-faint);
  font-size: var(--gi-text-xs);
}

.side-loading {
  padding: 18px 14px;
  color: var(--ink-faint);
  font-size: var(--gi-text-sm);
}

.side-loading[hidden] {
  display: none;
}

/* ---------------- Manual \`+\` open: waiting to bind ---------------- */

.gi-unbound {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 320px;
  margin: 4px 0 8px;
  padding: 28px 22px;
  text-align: center;
  border: 1px dashed var(--gi-p3-border-soft);
  border-radius: 12px;
  background:
    radial-gradient(circle at 50% 0%, color-mix(in srgb, var(--gi-p3-accent) 9%, transparent), transparent 52%),
    var(--gi-p3-surface);
  box-sizing: border-box;
}

.gi-unbound-pulse {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  margin-bottom: 2px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--gi-p3-accent) 14%, transparent);
}

.gi-unbound-pulse span {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--gi-p3-accent);
  animation: gi-unbound-breathe 2.4s ease-in-out infinite;
}

@keyframes gi-unbound-breathe {
  0%, 100% { opacity: 0.45; transform: scale(0.72); }
  50% { opacity: 1; transform: scale(1); }
}

@media (prefers-reduced-motion: reduce) {
  .gi-unbound-pulse span { animation: none; opacity: 0.9; }
}

.gi-unbound-title {
  margin: 0;
  font-size: var(--gi-text-lg);
  font-weight: 600;
  letter-spacing: 0.01em;
  color: var(--gi-p3-text);
}

.gi-unbound-body {
  max-width: 34ch;
  margin: 0;
  font-size: var(--gi-text-sm);
  line-height: 1.6;
  color: var(--gi-p3-muted);
}

.gi-unbound-listening {
  margin: 0;
  font-size: var(--gi-text-xs);
  letter-spacing: 0.04em;
  color: color-mix(in srgb, var(--gi-p3-muted) 78%, transparent);
}

.gi-unbound-pick {
  margin-top: 8px;
  font-size: var(--gi-text-xs);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--gi-p3-muted);
}

.gi-unbound-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  max-width: 340px;
}

.gi-unbound-session {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--gi-p3-border-soft);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gi-p3-surface) 82%, transparent);
  color: var(--gi-p3-text);
  text-align: left;
  cursor: pointer;
  transition: border-color 140ms ease, background 140ms ease;
}

.gi-unbound-session:hover,
.gi-unbound-session:focus-visible {
  border-color: color-mix(in srgb, var(--gi-p3-accent) 55%, transparent);
  background: color-mix(in srgb, var(--gi-p3-accent) 8%, transparent);
  outline: none;
}

.gi-unbound-session-title {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--gi-text-sm);
}

.gi-unbound-session-project,
.gi-unbound-session-count {
  flex: 0 0 auto;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: var(--gi-text-xs);
  color: var(--gi-p3-muted);
  background: color-mix(in srgb, var(--gi-p3-text) 7%, transparent);
}

/* An unbound panel paints ONLY the bind card: no stale scorecard/graph chrome. */
.gi-cockpit.is-unbound .gi-scorecard-slot,
.gi-cockpit.is-unbound .gi-inline-graph {
  display: none;
}

/* Hook guards + Reset-to-defaults (Settings drawer) */
.gi-settings-error {
  margin: 0 18px 10px;
  padding: 9px 12px;
  border: 1px solid color-mix(in srgb, var(--gi-crimson, #dc2626) 46%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gi-crimson, #dc2626) 10%, transparent);
  color: var(--gi-crimson, #dc2626);
  font-size: var(--gi-text-sm);
  line-height: 1.45;
}

.gi-settings-reset {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 18px 4px;
  border-top: 1px solid var(--gi-p3-border);
}

.gi-settings-danger {
  align-self: flex-start;
  height: 30px;
  padding: 0 12px;
  border: 1px solid color-mix(in srgb, var(--gi-crimson, #dc2626) 52%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--gi-crimson, #dc2626) 8%, transparent);
  color: var(--gi-crimson, #dc2626);
  font-size: var(--gi-text-sm);
  cursor: pointer;
  transition: background 140ms ease, border-color 140ms ease;
}

.gi-settings-danger:hover,
.gi-settings-danger:focus-visible {
  border-color: var(--gi-crimson, #dc2626);
  background: color-mix(in srgb, var(--gi-crimson, #dc2626) 16%, transparent);
  outline: none;
}

.gi-settings-guard {
  align-items: center;
}

/* Hook Safety Guards: keep the two pill switches from touching vertically */
.gi-settings-guards {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.gi-settings-guard {
  align-items: center;
  padding: 2px 0;
}

.gi-settings-guards + .gi-settings-hint {
  margin-top: 10px;
}
`;var Rl=2500;function Mr(t,e,i={}){return{fetchState:()=>e.fetchState(),setGranularity:n=>e.setGranularity(n),cancelJob:n=>e.cancelJob(n),getJobDetails:n=>e.getJobDetails(n),updateMonitorSettings:n=>e.updateMonitorSettings(n),updateSettings:e.updateSettings?n=>e.updateSettings(n):void 0,resetSettings:e.resetSettings?()=>e.resetSettings():void 0,probeExecutors:e.probeExecutors?()=>e.probeExecutors():void 0,dismissAttention:e.dismissAttention?n=>e.dismissAttention(n):void 0,openFile:e.openFile?(n,r)=>e.openFile(n,r):void 0,openFileDiff:e.openFileDiff?n=>e.openFileDiff(n):void 0,prefillOrSendPrompt:async n=>{if(i.onPrefill?.(n),e.prefillOrSendPrompt){await e.prefillOrSendPrompt(n);return}t.dispatchEvent(new CustomEvent("geminiron-prefill",{detail:{text:n},bubbles:!0,composed:!0}))},openFullPanel:n=>{i.onOpenPanel?.(n),e.openFullPanel?.(n)}}}var bt=class extends HTMLElement{static observedAttributes=["api-url","api-token","project-root","theme","coexist","poll-ms"];controller=null;adapter=null;root=null;stylesInjected=!1;connectedCallback(){if(!this.root){let e=this.attachShadow({mode:"open"});if(!this.stylesInjected){let n=document.createElement("style");n.textContent=Cr,e.appendChild(n),this.stylesInjected=!0}let i=document.createElement("div");i.className="gi-cockpit is-drawer",i.setAttribute("data-theme",this.getAttribute("theme")??"auto"),e.appendChild(i),this.root=i}this.applyTheme(),this.adapter||(this.adapter=this.buildHttpAdapter()),this.mount()}disconnectedCallback(){this.controller?.dispose(),this.controller=null}attributeChangedCallback(e){e==="theme"&&this.applyTheme(),e==="poll-ms"&&this.isConnected&&(this.controller?.dispose(),this.controller=null,this.mount())}setAdapter(e){this.adapter=e,this.controller?.dispose(),this.controller=null,this.isConnected&&this.mount()}refresh(){this.controller?.dispose(),this.controller=null,this.isConnected&&this.mount()}applyTheme(){if(!this.root)return;let e=this.getAttribute("theme")??"auto";this.root.setAttribute("data-theme",e),this.style.colorScheme=e==="auto"?"light dark":e}buildHttpAdapter(){let e=this.getAttribute("api-url");if(!e)return{fetchState:async()=>null,setGranularity:async()=>{},cancelJob:async()=>{},getJobDetails:async()=>null,updateMonitorSettings:async()=>{}};let i=new We(e,this.getAttribute("api-token")??"",this.getAttribute("project-root")??"");return Mr(this,i)}mount(){if(!this.root||!this.adapter)return;let e=Number(this.getAttribute("poll-ms"))||Rl;this.controller=new qt(this.root,{mode:"drawer",adapter:this.adapter,pollMs:e,notify:i=>this.controller?.showToast(i)})}},Tr=!1;function ji(){typeof customElements>"u"||Tr||(Tr=!0,customElements.get("geminiron-cockpit")||customElements.define("geminiron-cockpit",bt))}var El={element:"geminiron-cockpit",GeminIronCockpitElement:bt,HttpCockpitAdapter:We,register:ji,normalizeCockpitState:tt};typeof window<"u"&&(window.GeminIronCockpit=El,ji());return Or(Ll);})();

