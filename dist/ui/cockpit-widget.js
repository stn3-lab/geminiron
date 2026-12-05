"use strict";var GeminIronCockpitBundle=(()=>{var Ut=Object.defineProperty;var Mr=Object.getOwnPropertyDescriptor;var Tr=Object.getOwnPropertyNames;var _r=Object.prototype.hasOwnProperty;var Er=(t,e)=>{for(var n in e)Ut(t,n,{get:e[n],enumerable:!0})},Rr=(t,e,n,i)=>{if(e&&typeof e=="object"||typeof e=="function")for(let r of Tr(e))!_r.call(t,r)&&r!==n&&Ut(t,r,{get:()=>e[r],enumerable:!(i=Mr(e,r))||i.enumerable});return t};var Lr=t=>Rr(Ut({},"__esModule",{value:!0}),t);var Ml={};Er(Ml,{GeminIronCockpitElement:()=>ht,HttpCockpitAdapter:()=>ut,registerCockpitElement:()=>Hn,withWidgetEvents:()=>Sr});var Q={dsh:{id:"dsh",displayName:"DeepSeek Harness",badge:"DSH",provider:"deepseek",hue:"#4D6BFE",accent:"#9DB4FF"},claude:{id:"claude",displayName:"Claude Code",badge:"Claude",provider:"anthropic",hue:"#D97757",accent:"#F4B79A"},codex:{id:"codex",displayName:"Codex CLI",badge:"Codex",provider:"openai",hue:"#10A37F",accent:"#7BE3C4"},agy:{id:"agy",displayName:"Antigravity",badge:"AGY",provider:"google",hue:"#4796E3",accent:"#A78BFA"}};var $r="dsh",Or={dsh:"dsh","deepseek-harness":"dsh",deepseek_harness:"dsh","deepseek harness":"dsh",deepseek:"dsh",claude:"claude","claude-code":"claude",claude_code:"claude",anthropic:"claude",codex:"codex","codex-cli":"codex",openai:"codex",agy:"agy",google:"agy",gemini:"agy",antigravity:"agy",orchestrator:"agy"};function Ce(t){let e=t.trim().toLowerCase();return Or[e]??$r}function Ar(t){return Q[Ce(t)]}function Fe(t){return Ar(t).badge}function E(t){return t.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;")}var Fn={"app.name":"GeminIron","app.session":"\u5F53\u524D\u4F1A\u8BDD","app.currentSession":"\u5F53\u524D\u4F1A\u8BDD","session.switch":"\u5207\u6362\u4F1A\u8BDD","session.auto":"\u81EA\u52A8\u8DDF\u968F\u5F53\u524D\u4F1A\u8BDD","session.recent":"\u6700\u8FD1\u4F1A\u8BDD","session.none":"\u6682\u65E0\u53EF\u5207\u6362\u7684\u4F1A\u8BDD","session.jobCount":"{n} \u4E2A\u5B50\u4EE3\u7406","unbound.title":"\u7B49\u5F85\u7ED1\u5B9A\u5F53\u524D\u4F1A\u8BDD","unbound.body":"\u8FD9\u662F\u624B\u52A8\u6253\u5F00\u7684\u4FA7\u8FB9\u9762\u677F\u3002\u5728\u5DE6\u4FA7\u53D1\u9001\u4E00\u6761\u6D88\u606F\u5373\u53EF\u81EA\u52A8\u7ED1\u5B9A\uFF0C\u6216\u8005\u5728\u4E0B\u9762\u9009\u62E9\u4E00\u4E2A\u6700\u8FD1\u4F1A\u8BDD\u3002","unbound.or":"\u6216","unbound.pick":"\u9009\u62E9\u4E00\u4E2A\u6700\u8FD1\u4F1A\u8BDD","unbound.listening":"\u6B63\u5728\u7B49\u5F85\u5DE6\u4FA7\u4F1A\u8BDD\u7684\u6D3B\u52A8\u2026","tab.cockpit":"\u9A7E\u9A76\u8231","tab.trajectory":"\u8F68\u8FF9","tab.stats":"\u7EDF\u8BA1","view.starMap":"\u25CE \u661F\u56FE","view.graph":"\u2387 \u8C31\u7CFB","view.starMapShort":"\u661F\u56FE","view.graphShort":"\u8C31\u7CFB","view.settings":"\u8BBE\u7F6E","view.refresh":"\u5237\u65B0","view.back":"\u2190 \u8FD4\u56DE","live.idle":"\u7A7A\u95F2","live.running":"\u8FD0\u884C\u4E2D","live.pending":"\u5F85\u63A5\u7EED","pending.title":"\u5DF2\u5B8C\u6210 \xB7 \u5F85\u5904\u7406","pending.item":"1 \u9879\u5DF2\u5B8C\u6210\u5F85\u5904\u7406","pending.summary":"{n} \u9879\u5DF2\u5B8C\u6210\u5F85\u5904\u7406","pending.report":"\u6C47\u62A5\u7ED9\u4E3B\u8111","pending.reportShort":"\u6C47\u62A5","pending.reportAll":"\u5168\u90E8\u6C47\u62A5","pending.dismiss":"\u5FFD\u7565","pending.dismissAll":"\u5168\u90E8\u5FFD\u7565","pending.dismissItem":"\u5FFD\u7565\u6B64\u9879","pending.expand":"\u5C55\u5F00\u5F85\u5904\u7406\u4EFB\u52A1","pending.collapse":"\u6536\u8D77\u5F85\u5904\u7406\u4EFB\u52A1","pending.untitled":"\u5DF2\u5B8C\u6210\u4EFB\u52A1","pending.awaitingShort":"\u6709\u5F85\u5904\u7406\u6C47\u62A5\uFF0C\u7B49\u5F85\u4F60\u786E\u8BA4","pending.failedReport":"\u6C47\u62A5\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002","pending.failedDismiss":"\u64CD\u4F5C\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002","live.title":"\u5F53\u524D\u4F1A\u8BDD\u72B6\u6001","common.on":"\u5F00","common.off":"\u5173","common.auto":"\u81EA\u52A8","common.none":"\u65E0","common.unknown":"\u672A\u77E5","common.loading":"\u52A0\u8F7D\u4E2D\u2026","common.retry":"\u91CD\u8BD5","common.refresh":"\u5237\u65B0","common.close":"\u5173\u95ED","common.cancel":"\u53D6\u6D88","common.save":"\u4FDD\u5B58","common.recheck":"\u91CD\u65B0\u68C0\u6D4B","common.minutes":"{n} \u5206\u949F","common.tokens":"token","common.files":"{n} \u4E2A\u6587\u4EF6","common.waiting":"\u7B49\u5F85\u9996\u4E2A\u4EFB\u52A1\u2026","scorecard.label":"\u7701\u6D41\u6210\u7EE9\u5355","scorecard.brain":"\u4E3B\u8111 \xB7 AGY","scorecard.subagents":"\u5B50\u4EE3\u7406","scorecard.cacheHit":"\u7F13\u5B58\u547D\u4E2D {pct}%","scorecard.cacheHitNone":"\u7F13\u5B58\u547D\u4E2D --","scorecard.meta":"{subagents} \xB7 {tools}","scorecard.oneSubagent":"1 \u4E2A\u5B50\u4EE3\u7406","scorecard.subagentCount":"{n} \u4E2A\u5B50\u4EE3\u7406","scorecard.oneTool":"1 \u6B21\u5DE5\u5177","scorecard.tools":"{n} \u6B21\u5DE5\u5177","scorecard.oneTurn":"1 \u8F6E\u5BF9\u8BDD","scorecard.turns":"{n} \u8F6E\u5BF9\u8BDD","scorecard.delegated":"\u6D3E\u53D1 {n} \u6B21\u5B50\u4EE3\u7406","scorecard.delegatedOne":"\u6D3E\u53D1 1 \u6B21\u5B50\u4EE3\u7406","scorecard.brainMeta":"{turns} \xB7 {delegated}","scorecard.brainMetaNoSubagents":"{turns} \xB7 \u672A\u6D3E\u53D1\u5B50\u4EE3\u7406","scorecard.empty":"\u7B49\u5F85\u9996\u4E2A\u4EFB\u52A1\u2026","scorecard.tip":"\u540C\u4E00\u523B\u5EA6\u5BF9\u7167\u4E3B\u8111\u4E0E\u5B50\u4EE3\u7406\u7684\u771F\u5B9E token \u6D88\u8017","context.badge":"{pct}% \xB7 {tokens}","context.ttlPill":"TTL {n}m","context.used":"\u5DF2\u7528","context.limit":"\u4E0A\u9650","context.buckets":"\u6784\u6210","context.ttlRemaining":"\u7F13\u5B58 TTL \u9884\u8BA1\u5269\u4F59","context.warnThreshold":"\u9884\u8B66\u9608\u503C","context.criticalThreshold":"\u4E34\u754C\u9608\u503C","context.compact":"\u4E0A\u4E0B\u6587\u5DF2\u8FC7\u9884\u8B66\u7EBF\uFF0C\u5EFA\u8BAE\u5C3D\u5FEB\u6267\u884C /compact \u7CBE\u7B80\u4F1A\u8BDD\u3002","context.compactCritical":"\u4E0A\u4E0B\u6587\u63A5\u8FD1\u4E0A\u9650\uFF0C\u8BF7\u7ACB\u5373\u6267\u884C /compact \u6216\u6536\u53E3\u5F53\u524D\u4EFB\u52A1\u3002","context.noData":"\u6682\u672A\u8BFB\u53D6\u5230\u4E0A\u4E0B\u6587\u9065\u6D4B","context.arc":"\u4E3B\u8111\u4E0A\u4E0B\u6587\u5360\u7528","context.ttlExpired":"\u5DF2\u8FC7\u671F","context.bucket.messages":"\u5BF9\u8BDD\u6D88\u606F","context.bucket.system_prompt":"\u7CFB\u7EDF\u63D0\u793A","context.bucket.system_tools":"\u5185\u7F6E\u5DE5\u5177","context.bucket.mcp_tools":"MCP \u5DE5\u5177","context.bucket.skills":"\u6280\u80FD","context.bucket.rules_memory":"\u89C4\u5219\u4E0E\u8BB0\u5FC6","context.bucket.memory_files":"\u8BB0\u5FC6\u6587\u4EF6","context.bucket.host_context":"\u5BBF\u4E3B\u4E0A\u4E0B\u6587","star.settled":"\u5DF2\u6C89\u6DC0","star.settledCount":"\u5DF2\u6C89\u6DC0 \xB7 {n}","star.openGraph":"\u70B9\u51FB\u5C55\u5F00/\u6536\u8D77\u8C31\u7CFB \u203A","star.empty":"\u63D0\u51FA\u9700\u6C42\u540E\uFF0C\u4E3B\u8111\u4F1A\u5728\u8FD9\u91CC\u6D3E\u53D1\u5B50\u4EE3\u7406","star.active":"\u6D3B\u8DC3","star.attention":"\u5F85\u5904\u7406","star.settledGem":"\u5DF2\u6C89\u6DC0","star.hoverHint":"\u60AC\u505C\u9884\u89C8 \xB7 \u70B9\u51FB\u8282\u70B9\u67E5\u770B\u8C31\u7CFB","status.running":"\u8FD0\u884C\u4E2D","status.queued":"\u6392\u961F\u4E2D","status.verifying":"\u9A8C\u8BC1\u4E2D","status.succeeded":"\u5DF2\u5B8C\u6210","status.completed":"\u5DF2\u5B8C\u6210","status.cancelled":"\u5DF2\u53D6\u6D88","status.failed":"\u5931\u8D25","status.attention":"\u5F85\u5904\u7406","status.resolved":"\u5DF2\u89E3\u51B3","status.archived":"\u5DF2\u5F52\u6863","status.dismissed":"\u5DF2\u5FFD\u7565","status.superseded":"\u65E7\u6279\u6B21\u5F52\u6863","status.retry":"\u91CD\u8BD5\u89E3\u51B3","status.downstream":"\u4E3B\u8111\u4FEE\u590D","status.pendingReview":"\u5F85\u5BA1\u67E5","status.reviewing":"\u5BA1\u67E5\u4E2D","status.approved":"\u5BA1\u67E5\u901A\u8FC7","status.crossApproved":"\u8DE8\u5BA1\u901A\u8FC7","status.changesRequested":"\u5F85\u4FEE\u6539","status.brainFixed":"\u5DF2\u7531\u4E3B\u8111\u4FEE\u590D","status.brainResolved":"\u4E3B\u8111\u5DF2\u88C1\u5B9A\u89E3\u51B3","status.batchProgressed":"\u6279\u6B21\u5DF2\u63A8\u8FDB\u89E3\u51B3","status.crossRejected":"\u8DE8\u5BA1\u6253\u56DE","popover.executor":"\u6267\u884C\u5668","popover.model":"\u6A21\u578B","popover.status":"\u72B6\u6001","popover.review":"\u5BA1\u67E5","popover.elapsed":"\u8017\u65F6","popover.tokens":"Token","popover.cache":"\u7F13\u5B58","popover.attempts":"\u7EED\u8DD1","popover.attempt":"\u7B2C {n} \u8F6E","graph.runs":"{n} \u8F6E","graph.runsTitle":"\u5171\u6267\u884C {n} \u8F6E\uFF08\u542B\u7EED\u8DD1/\u4FEE\u590D\uFF09","graph.runLabel":"\u7B2C {n} \u8F6E","popover.summary":"\u6458\u8981","popover.noSummary":"\u8BE5\u4EFB\u52A1\u6682\u672A\u7559\u4E0B\u6458\u8981\u3002","popover.files":"\u6539\u52A8\u6587\u4EF6","popover.filesSummary":"+{add} -{del} \xB7 {n} \u4E2A\u6587\u4EF6","popover.noFiles":"\u672A\u4FEE\u6539\u6587\u4EF6","popover.dismiss":"\u6807\u8BB0\u5DF2\u89E3\u51B3 / \u5F52\u6863","popover.openFile":"\u5728\u53F3\u4FA7\u6253\u5F00","failure.duration.sec":"{n} \u79D2","failure.duration.min":"{n} \u5206\u949F","failure.duration.hour":"{h} \u5C0F\u65F6 {m} \u5206","failure.timedOut":"\u8FD0\u884C\u6EE1 {duration}\u8D85\u65F6","failure.idleTimeout":"\u7A7A\u95F2 {duration}\u65E0\u8F93\u51FA","failure.loopGuard":"\u89E6\u53D1\u5FAA\u73AF\u4FDD\u62A4\uFF0C\u5DF2\u6682\u505C","failure.failed":"\u6267\u884C\u5931\u8D25","failure.cancelled":"\u4EFB\u52A1\u5DF2\u53D6\u6D88","failure.touchedFiles":"\u5DF2\u6539\u52A8\u4EE3\u7801","failure.noTouchedFiles":"\u672A\u6539\u52A8\u4EE3\u7801","failure.headline":"{reason}\uFF08{touched}\uFF09","failure.hint":"\u53EF\u8BA9\u4E3B\u8111\u7EE7\u7EED\u5904\u7406\uFF0C\u70B9\u51FB\u4E0B\u65B9\u5C55\u5F00\u8BE6\u60C5","failure.graphHint":"\u53EF\u8BA9\u4E3B\u8111\u7EE7\u7EED\u5904\u7406\uFF0C\u6216\u5728\u6B64\u6807\u8BB0\u5DF2\u89E3\u51B3","popover.dependsOn":"\u524D\u7F6E\u4F9D\u8D56","popover.blocks":"\u4E0B\u6E38\u4EFB\u52A1","popover.noLinked":"\u6682\u65E0\u5173\u8054\u4EFB\u52A1","popover.archived":"\u5DF2\u5F52\u6863","popover.attentionResolved":"\u5DF2\u6807\u8BB0\u4E3A\u89E3\u51B3","graph.trunk":"\u4E3B\u4F1A\u8BDD","graph.title":"\u6267\u884C\u8C31\u7CFB","graph.toggle":"\u5C55\u5F00/\u6536\u8D77\u6267\u884C\u8C31\u7CFB","graph.taskCount":"{n} \u4E2A\u4EFB\u52A1","graph.brainIdle":"\u4E3B\u8111 \xB7 \u7A7A\u95F2","graph.brainWorking":"\u4E3B\u8111 \xB7 \u5DE5\u4F5C\u4E2D","graph.brainWarning":"\u4E3B\u8111 \xB7 \u9884\u8B66","graph.brainError":"\u4E3B\u8111 \xB7 \u5F85\u5904\u7406","graph.branch":"\u5B50\u4EE3\u7406\u5206\u652F","graph.depends":"\u4F9D\u8D56","graph.review":"\u8DE8\u5BA1","graph.lane":"\u6CF3\u9053 {n}","graph.empty":"\u8FD8\u6CA1\u6709\u53EF\u5C55\u793A\u7684\u4EFB\u52A1\u8C31\u7CFB","graph.expand":"\u5C55\u5F00\u8BE6\u60C5","graph.collapse":"\u6536\u8D77\u8BE6\u60C5","graph.verification":"\u9A8C\u6536\u68C0\u67E5","graph.files":"\u6539\u52A8\u6587\u4EF6","graph.filesToggle":"\u6539\u52A8\u4E86 {n} \u4E2A\u6587\u4EF6","graph.noChecks":"\u6682\u65E0\u9A8C\u6536\u6570\u636E","graph.check.tests":"\u5355\u6D4B","graph.check.typecheck":"\u7C7B\u578B\u68C0\u67E5","graph.check.build":"\u6784\u5EFA","graph.check.lint":"\u89C4\u8303\u68C0\u67E5","graph.check.diffScope":"\u8303\u56F4","graph.check.diff_scope":"\u8303\u56F4","settings.title":"\u8BBE\u7F6E","settings.subtitle":"0 Token \u5373\u65F6\u751F\u6548 \xB7 \u81EA\u52A8\u8DDF\u968F\u5BBF\u4E3B","settings.appearance.title":"\u5916\u89C2","settings.appearance.auto":"\u5DF2\u81EA\u52A8\u8DDF\u968F Antigravity \xB7 {theme}","settings.appearance.dark":"\u6DF1\u8272","settings.appearance.light":"\u6D45\u8272","settings.appearance.hint":"\u4E3B\u9898\u7531\u5BBF\u4E3B\u4E0A\u4E0B\u6587\u5B9E\u65F6\u540C\u6B65\uFF0C\u4E0D\u63D0\u4F9B\u624B\u52A8\u5207\u6362\u3002","settings.granularity.title":"\u8C03\u5EA6\u7C92\u5EA6","settings.granularity.coarse":"\u7C97\u653E","settings.granularity.balanced":"\u5747\u8861","settings.granularity.fine":"\u7CBE\u7EC6","settings.granularity.hint.coarse":"\u5F3A\u8026\u5408\u4EFB\u52A1\u4EA4\u7ED9\u5355\u4E2A\u6267\u884C\u5668\u7AEF\u5230\u7AEF\u5B8C\u6210\u3002","settings.granularity.hint.balanced":"\u6309\u6A21\u5757\u3001\u524D\u540E\u7AEF\u4E0E\u5BA1\u67E5\u7684\u81EA\u7136\u8FB9\u754C\u62C6\u5206\u3002","settings.granularity.hint.fine":"\u62C6\u6210\u6700\u5C0F\u72EC\u7ACB\u6539\u52A8\uFF0C\u6700\u5927\u5316\u5E76\u884C\u4E0E\u77ED\u4E0A\u4E0B\u6587\u3002","settings.env.locked":"\u7531\u73AF\u5883\u53D8\u91CF {env} \u9501\u5B9A","settings.context.title":"\u4E0A\u4E0B\u6587\u9884\u8B66","settings.context.warn":"\u9884\u8B66 %","settings.context.critical":"\u4E34\u754C %","settings.context.hint":"\u9884\u8B66 30\u201390%\uFF0C\u4E34\u754C 40\u201398%\uFF1B\u4E25\u91CD\u9608\u503C\u81F3\u5C11\u9AD8\u4E8E\u9884\u8B66\u9608\u503C 5%\u3002","settings.ttl.title":"TTL \u7F13\u5B58\u9884\u8B66\uFF08\u4F30\u7B97\uFF09","settings.ttl.enable":"\u542F\u7528 TTL \u9884\u8B66","settings.ttl.minutes":"\u4F30\u7B97 TTL \u7A97\u53E3","settings.ttl.hint":"\u4EC5\u6309\u7A7A\u95F2\u65F6\u95F4\u4F30\u7B97\u7F13\u5B58\u5269\u4F59\u5BFF\u547D\uFF0C\u907F\u514D\u989D\u5916\u8BF7\u6C42\u3002","settings.agents.title":"\u672C\u5730 Agent \u72B6\u6001","settings.agents.available":"\u53EF\u7528","settings.agents.unavailable":"\u4E0D\u53EF\u7528","settings.agents.version":"\u7248\u672C","settings.agents.default":"\u9ED8\u8BA4","settings.agents.defaultActive":"\u2713 \u9ED8\u8BA4","settings.agents.setDefault":"\u8BBE\u4E3A\u9ED8\u8BA4","settings.agents.defaultHint":"\u4EC5\u53EF\u9009\u7528\u5DF2\u68C0\u6D4B\u5230\u7684\u6267\u884C\u5668\u3002","settings.sidebar.title":"\u5DE6\u4FA7\u4F1A\u8BDD\u6807\u9898","settings.sidebar.toggle":"\u663E\u793A\u4EFB\u52A1\u72B6\u6001\u524D\u7F00","settings.sidebar.hint":"\u8FD0\u884C\u4E2D\u663E\u793A \u26A1\uFF0C\u5F85\u5904\u7406\u663E\u793A \u{1F534}\uFF0C\u6709\u5F85\u5904\u7406\u6C47\u62A5\u663E\u793A \u{1F514}\uFF1B\u5173\u95ED\u540E\u7ACB\u5373\u79FB\u9664\u5DF2\u6258\u7BA1\u524D\u7F00\u5E76\u6062\u590D\u539F\u6807\u9898\u3002","settings.developer.title":"\u5F00\u53D1\u8005\u5DE5\u5177","settings.developer.showTabs":"\u663E\u793A\u300C\u8F68\u8FF9\u300D\u4E0E\u300C\u7EDF\u8BA1\u300D\u6807\u7B7E\u9875","settings.developer.hint":"\u9ED8\u8BA4\u9690\u85CF\uFF0C\u4FDD\u6301\u9A7E\u9A76\u8231\u6781\u7B80\uFF1B\u5F00\u542F\u540E\u53EF\u68C0\u67E5\u8F68\u8FF9\u4E0E\u7EDF\u8BA1\u3002","settings.language.title":"\u754C\u9762\u8BED\u8A00","settings.language.auto":"\u8DDF\u968F\u7CFB\u7EDF","settings.language.zh":"\u7B80\u4F53\u4E2D\u6587","settings.language.en":"English","settings.language.hint":"\u5207\u6362\u540E\u6574\u4E2A\u4FA7\u8FB9\u680F\u7ACB\u5373\u751F\u6548\u3002","settings.saved":"\u8BBE\u7F6E\u5DF2\u4FDD\u5B58","settings.probing":"\u6B63\u5728\u91CD\u65B0\u68C0\u6D4B\u6267\u884C\u5668\u2026","settings.probed":"\u6267\u884C\u5668\u72B6\u6001\u5DF2\u66F4\u65B0","settings.failed":"\u8BBE\u7F6E\u540C\u6B65\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002"},Ir={"app.name":"GeminIron","app.session":"Current session","app.currentSession":"Current session","session.switch":"Switch session","session.auto":"Follow active session (Auto)","session.recent":"Recent sessions","session.none":"No other sessions to switch to","session.jobCount":"{n} subagents","unbound.title":"Waiting to bind this session","unbound.body":"Opened manually. Send a message on the left to bind automatically, or pick a recent session below.","unbound.or":"or","unbound.pick":"Pick a recent session","unbound.listening":"Listening for activity in the left conversation\u2026","tab.cockpit":"Cockpit","tab.trajectory":"Trajectory","tab.stats":"Statistics","view.starMap":"\u25CE Star Map","view.graph":"\u2387 Graph","view.starMapShort":"Star Map","view.graphShort":"Graph","view.settings":"Settings","view.refresh":"Refresh","view.back":"\u2190 Back","live.idle":"Idle","live.running":"Running","live.pending":"Pending","pending.title":"Completed \xB7 Pending action","pending.item":"1 completed \xB7 awaiting action","pending.summary":"{n} completed \xB7 awaiting action","pending.report":"Report to Brain","pending.reportShort":"Report","pending.reportAll":"Report all","pending.dismiss":"Dismiss","pending.dismissAll":"Dismiss all","pending.dismissItem":"Dismiss this item","pending.expand":"Show pending tasks","pending.collapse":"Hide pending tasks","pending.untitled":"Completed task","pending.awaitingShort":"Pending completion awaits your action","pending.failedReport":"Report failed. Please retry.","pending.failedDismiss":"Action failed. Please retry.","live.title":"Current session status","common.on":"On","common.off":"Off","common.auto":"Auto","common.none":"None","common.unknown":"Unknown","common.loading":"Loading\u2026","common.retry":"Retry","common.refresh":"Refresh","common.close":"Close","common.cancel":"Cancel","common.save":"Save","common.recheck":"Re-check","common.minutes":"{n} min","common.tokens":"tokens","common.files":"{n} files","common.waiting":"Waiting for first task\u2026","scorecard.label":"Session scorecard","scorecard.brain":"Brain \xB7 AGY","scorecard.subagents":"Subagents","scorecard.cacheHit":"Cache hit {pct}%","scorecard.cacheHitNone":"Cache hit --","scorecard.meta":"{subagents} \xB7 {tools}","scorecard.oneSubagent":"1 subagent","scorecard.subagentCount":"{n} subagents","scorecard.oneTool":"1 tool","scorecard.tools":"{n} tools","scorecard.oneTurn":"1 turn","scorecard.turns":"{n} turns","scorecard.delegated":"{n} subagents","scorecard.delegatedOne":"1 subagent","scorecard.brainMeta":"{turns} \xB7 {delegated}","scorecard.brainMetaNoSubagents":"{turns} \xB7 no subagents","scorecard.empty":"Waiting for first task\u2026","scorecard.tip":"Main-session vs subagent tokens on the exact same scale","context.badge":"{pct}% \xB7 {tokens}","context.ttlPill":"TTL {n}m","context.used":"Used","context.limit":"Limit","context.buckets":"Breakdown","context.ttlRemaining":"Estimated cache TTL remaining","context.warnThreshold":"Warning threshold","context.criticalThreshold":"Critical threshold","context.compact":"Context is past the warning line. Run /compact to slim the session.","context.compactCritical":"Context is near the limit. Run /compact now or wrap up.","context.noData":"No context telemetry yet","context.arc":"Brain context occupancy","context.ttlExpired":"Expired","context.bucket.messages":"Messages","context.bucket.system_prompt":"System prompt","context.bucket.system_tools":"Built-in tools","context.bucket.mcp_tools":"MCP tools","context.bucket.skills":"Skills","context.bucket.rules_memory":"Rules & memory","context.bucket.memory_files":"Memory files","context.bucket.host_context":"Host context","star.settled":"Settled","star.settledCount":"Settled \xB7 {n}","star.openGraph":"Toggle graph \u203A","star.empty":"Ask for something and the Brain will dispatch subagents here","star.active":"Active","star.attention":"Needs attention","star.settledGem":"Settled","star.hoverHint":"Hover to preview \xB7 click a node to inspect the graph","status.running":"Running","status.queued":"Queued","status.verifying":"Verifying","status.succeeded":"Succeeded","status.completed":"Completed","status.cancelled":"Cancelled","status.failed":"Failed","status.attention":"Needs attention","status.resolved":"Resolved","status.archived":"Archived","status.dismissed":"Dismissed","status.superseded":"Superseded batch","status.retry":"Resolved by retry","status.downstream":"Fixed downstream","status.pendingReview":"Pending review","status.reviewing":"Reviewing","status.approved":"Review passed","status.crossApproved":"Cross-review passed","status.changesRequested":"Changes requested","status.brainFixed":"Fixed by Brain","status.brainResolved":"Resolved by Brain","status.batchProgressed":"Superseded by batch progress","status.crossRejected":"Cross-review rejected","popover.executor":"Executor","popover.model":"Model","popover.status":"Status","popover.review":"Review","popover.elapsed":"Elapsed","popover.tokens":"Tokens","popover.cache":"Cache","popover.attempts":"Runs","popover.attempt":"Run {n}","graph.runs":"{n} runs","graph.runsTitle":"Executed in {n} rounds (including follow-up/resume runs)","graph.runLabel":"Run {n}","popover.summary":"Summary","popover.noSummary":"No summary was recorded for this task.","popover.files":"Changed files","popover.filesSummary":"+{add} -{del} \xB7 {n} files","popover.noFiles":"No changed files","popover.dismiss":"Mark resolved / archive","popover.openFile":"Open in right pane","failure.duration.sec":"{n}s","failure.duration.min":"{n}m","failure.duration.hour":"{h}h {m}m","failure.timedOut":"Timed out after {duration}","failure.idleTimeout":"No output for {duration}","failure.loopGuard":"Loop guard tripped; paused","failure.failed":"Execution failed","failure.cancelled":"Task cancelled","failure.touchedFiles":"code changed","failure.noTouchedFiles":"no code changed","failure.headline":"{reason} ({touched})","failure.hint":"Ask Brain to retry, click to inspect below","failure.graphHint":"Ask Brain to retry, or mark it resolved below","popover.dependsOn":"Depends on","popover.blocks":"Blocks","popover.noLinked":"No linked tasks","popover.archived":"Archived","popover.attentionResolved":"Marked as resolved","graph.trunk":"Main session","graph.title":"Execution graph","graph.toggle":"Expand / collapse execution graph","graph.taskCount":"{n} tasks","graph.brainIdle":"Brain \xB7 Idle","graph.brainWorking":"Brain \xB7 Working","graph.brainWarning":"Brain \xB7 Warning","graph.brainError":"Brain \xB7 Attention","graph.branch":"Subagent branch","graph.depends":"Depends on","graph.review":"Cross-review","graph.lane":"Lane {n}","graph.empty":"No task lineage to show yet","graph.expand":"Expand details","graph.collapse":"Collapse details","graph.verification":"Verification","graph.files":"Changed files","graph.filesToggle":"{n} files changed","graph.noChecks":"No verification data","graph.check.tests":"Tests","graph.check.typecheck":"Typecheck","graph.check.build":"Build","graph.check.lint":"Lint","graph.check.diffScope":"Scope","graph.check.diff_scope":"Scope","settings.title":"Settings","settings.subtitle":"Applies instantly at 0 tokens \xB7 follows the host","settings.appearance.title":"Appearance","settings.appearance.auto":"Auto-following Antigravity \xB7 {theme}","settings.appearance.dark":"Dark","settings.appearance.light":"Light","settings.appearance.hint":"Theme syncs live from the host context; there is no manual switch.","settings.granularity.title":"Delegation granularity","settings.granularity.coarse":"Coarse","settings.granularity.balanced":"Balanced","settings.granularity.fine":"Fine","settings.granularity.hint.coarse":"Hand tightly coupled work to one executor end-to-end.","settings.granularity.hint.balanced":"Split along modules, frontend/backend, and review boundaries.","settings.granularity.hint.fine":"Split into the smallest independent changes for maximum parallelism.","settings.env.locked":"Locked by env {env}","settings.context.title":"Context alerts","settings.context.warn":"Warning %","settings.context.critical":"Critical %","settings.context.hint":"Warning 30\u201390%, critical 40\u201398%; critical must be at least 5% above warning.","settings.ttl.title":"Cache TTL alert (Est.)","settings.ttl.enable":"Enable TTL alert","settings.ttl.minutes":"Estimated TTL window","settings.ttl.hint":"Estimated from idle time only \u2014 no extra requests are made.","settings.agents.title":"Local agents","settings.agents.available":"Available","settings.agents.unavailable":"Unavailable","settings.agents.version":"Version","settings.agents.default":"Default","settings.agents.defaultActive":"\u2713 Default","settings.agents.setDefault":"Set default","settings.agents.defaultHint":"Only detected executors can be selected.","settings.sidebar.title":"Sidebar Conversation Titles","settings.sidebar.toggle":"Show task status prefix","settings.sidebar.hint":"Shows \u26A1 while running, \u{1F534} for attention, and \u{1F514} while a completion awaits action; turning it off immediately strips managed prefixes and restores the original title.","settings.developer.title":"Developer Tools","settings.developer.showTabs":"Show Trajectory & Statistics tabs","settings.developer.hint":"Hidden by default to keep the cockpit minimal; enable to inspect trajectory and statistics.","settings.language.title":"Language","settings.language.auto":"Follow system","settings.language.zh":"\u7B80\u4F53\u4E2D\u6587","settings.language.en":"English","settings.language.hint":"The entire side panel updates immediately.","settings.saved":"Settings saved","settings.probing":"Re-checking executors\u2026","settings.probed":"Executor status updated","settings.failed":"Could not sync settings. Please retry."},Pr={zh:Fn,en:Ir},Hr=new Set(["messages","system_prompt","system_tools","mcp_tools","skills","rules_memory","memory_files","host_context"]);function Bn(t){return Hr.has(t.key)?f(`context.bucket.${t.key}`):t.label?.trim()||t.key}function Dn(t){let e=typeof t=="string"?t.trim().toLowerCase():"";return e==="zh"||e==="zh-cn"||e==="zh-hans"||e==="chinese"?"zh":e==="en"||e==="en-us"||e==="en-gb"||e==="english"?"en":"auto"}function Nr(t){return typeof t=="string"&&/^zh\b|^zh[-_]/i.test(t.trim())}function zr(t,e,n){let i=Dn(t);return i==="zh"||i==="en"?i:Nr(e||n||"")?"zh":"en"}function Fr(t,e){return e?t.replace(/\{(\w+)\}/g,(n,i)=>{let r=e[i];return r==null?n:String(r)}):t}function Gn(t){return!Number.isFinite(t)||t<=0?"0":Math.round(t).toLocaleString("en-US")}var Vt=class{language="zh";setting="auto";hostLocale=null;listeners=new Set;getLanguage(){return this.language}getSetting(){return this.setting}setHostLocale(e){this.hostLocale=typeof e=="string"&&e.trim()?e.trim():null,this.apply(this.setting)}setLanguage(e){return this.apply(Dn(e)),this.language}apply(e){this.setting=e;let n=typeof navigator<"u"&&typeof navigator.language=="string"?navigator.language:null,i=zr(e,this.hostLocale,n);if(i!==this.language){this.language=i;for(let r of this.listeners)try{r(i)}catch{}}}onChange(e){return this.listeners.add(e),()=>this.listeners.delete(e)}t(e,n){let i=Pr[this.language][e]??Fn[e]??e;return Fr(i,n)}},ft=new Vt;function f(t,e){return ft.t(t,e)}function qe(t){return ft.setLanguage(t)}function We(){return ft.getLanguage()}function mt(t){return ft.onChange(t)}function jn(t){try{globalThis.localStorage?.setItem("geminiron:language",t)}catch{}}function Jt(t,e,n){return t+(e-t)*n}function Un(t){return t-Math.floor(t)}function Kt(t,e){let n=Math.floor(t),i=Math.floor(e),r=t-n,o=e-i;r=r*r*(3-2*r),o=o*o*(3-2*o);let a=ge(n,i),s=ge(n+1,i),l=ge(n,i+1),c=ge(n+1,i+1);return a+(s-a)*r+(l-a)*o+(a-s-l+c)*r*o}function ge(t,e){let n=Math.sin(t*12.9898+e*78.233)*43758.5453;return n-Math.floor(n)}function Zt(t,e){let n=Math.PI*(3-Math.sqrt(5)),i=1-2*(t+.5)/e,r=Math.sqrt(1-i*i),o=t*n;return[r*Math.cos(o),i,r*Math.sin(o)]}function Br(t,e){return Math.atan2(Math.sin(t-e),Math.cos(t-e))}function Re(t,e,n,i,r){let o=Math.sin(e),a=Math.cos(e),s=Math.sin(t),l=Math.cos(t);return(c,g,u)=>{let p=c*l+u*s,b=-c*s+u*l,h=g*a-b*o,v=g*o+b*a;return[n+p*r,i-h*r,v]}}function Vn(t,e,n,i){if(!i){let o=Math.round((n?1-t:t)*255);return`rgba(${o},${o},${o},${e})`}let r=o=>Math.round(n?o*(1-t):o+(255-o)*t);return`rgba(${r(i.r)},${r(i.g)},${r(i.b)},${e})`}function Jn(t,e,n,i=.3,r){for(let o of e){let a=o.a??1,s=Math.min(1,Math.max(0,o.white));t.fillStyle=Vn(s,a,n,r),t.beginPath(),t.arc(o.x,o.y,o.r,0,Math.PI*2),t.fill()}}function Kn(t,e,n,i){for(let r of e){let o=r.a??1,a=Math.min(1,Math.max(0,r.white));t.strokeStyle=Vn(a,o,n,i),t.lineWidth=r.w,t.beginPath(),t.moveTo(r.x1,r.y1),t.lineTo(r.x2,r.y2),t.stroke()}}function Me(t,e,n=.3){let i=[];for(let r of t)(r.a??1)<.02||(r.r=Math.max(n,r.r),i.push(r));return i.sort((r,o)=>r.z-o.z),{dots:i,lines:e.filter(r=>(r.a??1)>=.02)}}function et(t,e,n,i){e.lines.length&&Kn(t,e.lines,n,i),Jn(t,e.dots,n,.3,i)}function Le(t,e){return(t/300)**e}var Dr=[["latRings","lonDensity"],["rings","lonDensity"],["lanes","segs"]],Gr=["orbitN","ghostN","nodeN","strandN","signals"],jr=["iconD"],qr=["rBase","rDepth","rActive","rDot","ghostR","partR","partRDepth","nodeR","nodeRDepth"];function Wr(t,e){let n={...t},i=new Set,r=Math.sqrt(e);for(let[o,a]of Dr){let s=n[o],l=n[a];s!=null&&l!=null&&!i.has(o)&&!i.has(a)&&(n[o]=Math.max(2,Math.round(s*r)),n[a]=Math.max(2,Math.round(l*r)),i.add(o),i.add(a))}for(let o of Gr){let a=n[o];a!=null&&a!==0&&!i.has(o)&&(n[o]=Math.max(1,Math.round(a*e)))}for(let o of jr){let a=n[o];a!=null&&(n[o]=Math.max(.02,a*e))}return n}function Ur(t,e){let n={...t};for(let i of qr){let r=n[i];r!=null&&(n[i]=r*e)}return n.rSizeMul=(n.rSizeMul??1)*e,n}var Vr={globe:{latRings:17,lonDensity:44,rBase:.6,rDepth:1.7,rBoost:1,inkFar:.62,inkSpan:.54,rsPow:.6,rMin:.3},orbits:{orbitN:12,ghostN:40,ghostR:.9,ghostA:.5,particles:3,partR:1.2,partRDepth:1.6,rsPow:.6,rMin:.3},rubik:{latRings:15,lonDensity:40,moveCount:14,rBase:.6,rDepth:1.7,rActive:.3,inkFar:.62,inkSpan:.54,rsPow:.6,rMin:.3},wave:{rings:15,lonDensity:40,rBase:.6,rDepth:1.7,rsPow:.6,rMin:.3},web:{nodeN:30,thr:.72,signals:5,nodeR:1.4,nodeRDepth:1.8,lineW:.8,rsPow:.6,rMin:.3},braid:{strandN:52,turns:3,ghostN:150,rBase:1.2,rDepth:1.8,rsPow:.6,rMin:.3},ribbon:{lanes:5,segs:88,ghostN:150,rBase:1.1,rDepth:1.7,rsPow:.6,rMin:.3},ring:{lanes:5,segs:88,ghostN:0,faceOn:1,rBase:1.1,rDepth:1.7,rsPow:.6,rMin:.3},morph:{rDot:.021,iconD:1,rMin:.25}},Jr=(t,e,n)=>{let i=t/2,r=t/2,o=t/2*.76,a=Re(e*.4,.3,i,r,1),s=Le(t,n.rsPow??.6),l=[],c=n.ghostN??150;for(let p=0;p<c;p++){let b=Zt(p,c),[h,v,m]=a(b[0]*o,b[1]*o,b[2]*o),C=(m/o+1)/2;l.push({x:h,y:v,z:m,r:.8*s,white:.78,a:.1+.22*C})}let g=n.strandN??52,u=n.turns??3;for(let p=0;p<3;p++){let b=p/3*2*Math.PI;for(let h=0;h<g;h++){let v=(Un(h/g+e*.045)*2-1)*.96,m=Math.sqrt(Math.max(0,1-v*v)),C=Math.min(1,(1-Math.abs(v))/.1),x=v*Math.PI*u+b,w=1+.075*Math.sin(v*Math.PI*u*2+b*2+e*.8),k=m*o*w,[T,A,L]=a(Math.cos(x)*k,v*o*w,Math.sin(x)*k),O=(L/o+1)/2;l.push({x:T,y:A,z:L,r:((n.rBase??1.2)+(n.rDepth??1.8)*O)*s,white:.55-.45*O,a:C*(.45+.55*O)})}}return Me(l,[],n.rMin)};function Kr(t,e,n,i){let r=2*e*n+i,o=t%r,a=new Array(e).fill(0),s=-1;if(o<2*e*n){let l=Math.floor(o/n),c=(o-l*n)/n,u=1-(1-Math.min(1,c/.7))**3;if(l<e){for(let p=0;p<l;p++)a[p]=1;a[l]=u,s=l}else{let p=2*e-1-l;for(let b=0;b<p;b++)a[b]=1;a[p]=1-u,s=p}}return{amount:a,active:s}}function Yr(t,e,n){let[i,r,o]=t,a=!1;for(let s=0;s<e.length;s++){if(n.amount[s]<=0)continue;let l=e[s],c=l.axis===0?i:l.axis===1?r:o;if(c<l.lo||c>=l.hi)continue;s===n.active&&(a=!0);let g=l.ang*n.amount[s],u=Math.cos(g),p=Math.sin(g);if(l.axis===0){let b=r*u-o*p;o=r*p+o*u,r=b}else if(l.axis===1){let b=i*u+o*p;o=-i*p+o*u,i=b}else{let b=i*u-r*p;r=i*p+r*u,i=b}}return[i,r,o,a]}function Xr(t){let e=[];for(let n=0;n<t;n++){let i=Math.min(2,Math.floor(ge(n,2.3)*3)),r=-1+.5*Math.min(3,Math.floor(ge(n,5.9)*4)),o=ge(n,7.7)<.5?1:-1;e.push({axis:i,lo:r,hi:r+.5,ang:o*Math.PI/2})}return e}var Zr=(t,e,n)=>{let r=t/2,o=t/2,a=t/2*.82,s=.4+.06*Math.sin(e*.35),l=Re(e*.5,s,r,o,a),c=e*(.5+(1.7-.5)*(n.scanMul??1)),g=Le(t,n.rsPow??.6),u=n.dimBase??1,p=[],b=n.latRings??17,h=n.lonDensity??44;for(let v=0;v<=b;v++){let m=-Math.PI/2+v/b*Math.PI,C=Math.cos(m),x=Math.sin(m),w=Math.max(1,Math.round(Math.abs(C)*h));for(let k=0;k<w;k++){let T=k/w*2*Math.PI,[A,L,O]=l(C*Math.cos(T),x,C*Math.sin(T)),S=(O+1)/2,$=Br(T+e*.5,c),_=Math.exp(-($*$)/.18)*Math.max(0,O);p.push({x:A,y:L,z:O,r:((n.rBase??.6)+(n.rDepth??1.7)*S+(n.rBoost??1)*_)*g,white:(n.inkFar??.62)-(n.inkSpan??.54)*S,a:u+(1-u)*Math.min(1,_)})}}return Me(p,[],n.rMin)},Qr=(t,e,n)=>{let i=t/2,r=t/2,o=t/2*.82,a=Re(e*.55,.35+.1*Math.sin(e*.9),i,r,o),s=Le(t,n.rsPow??.6),l=n.moveCount??14,c=Xr(l),g=Kr(e,l,.42,1.2),u=[],p=n.latRings??15,b=n.lonDensity??40;for(let h=0;h<=p;h++){let v=-Math.PI/2+h/p*Math.PI,m=Math.cos(v),C=Math.sin(v),x=Math.max(1,Math.round(Math.abs(m)*b));for(let w=0;w<x;w++){let k=w/x*2*Math.PI,[T,A,L,O]=Yr([m*Math.cos(k),C,m*Math.sin(k)],c,g),[S,$,_]=a(T,A,L),R=(_+1)/2;u.push({x:S,y:$,z:_,r:((n.rBase??.6)+(n.rDepth??1.7)*R+(O?n.rActive??.3:0))*s,white:(n.inkFar??.62)-(n.inkSpan??.54)*R-(O?.14:0)})}}return Me(u,[],n.rMin)},eo=(t,e,n)=>{let i=t/2,r=t/2,o=t/2*.874,a=Re(e*.18,.38,i,r,1),s=Le(t,n.rsPow??.6),l=[],c=n.rings??15,g=n.lonDensity??40;for(let u=0;u<=c;u++){let p=-Math.PI/2+u/c*Math.PI,b=Math.cos(p),h=Math.sin(p),v=.62*Math.sin(e*2.1-u*.52)+.38*Math.sin(e*1.27+u*.83),m=o*(.88+.105*v),C=Math.max(1,Math.round(Math.abs(b)*g));for(let x=0;x<C;x++){let w=x/C*2*Math.PI,[k,T,A]=a(b*Math.cos(w)*m,h*m,b*Math.sin(w)*m),L=(A/o+1)/2,O=Math.max(0,v);l.push({x:k,y:T,z:A,r:((n.rBase??.6)+(n.rDepth??1.7)*L)*(1+.4*O)*s,white:.66-.56*L-.1*O})}}return Me(l,[],n.rMin)};function to(t){return t*t*(3-2*t)}function Yn(t){let e=t.length,n=[],i=0;for(let r=0;r<e;r++){let o=t[r],a=t[(r+1)%e],s=Math.hypot(a[0]-o[0],a[1]-o[1]);n.push(s),i+=s}return r=>{let o=r*i,a=0;for(;o>n[a]&&a<e-1;)o-=n[a],a++;let s=t[a],l=t[(a+1)%e],c=n[a]?Math.min(1,o/n[a]):0;return[s[0]+(l[0]-s[0])*c,s[1]+(l[1]-s[1])*c]}}var no=t=>{let e=-Math.PI/2+t*2*Math.PI;return[Math.cos(e)*.24,Math.sin(e)*.24]},io=Yn([[0,-.26],[.24,.16],[-.24,.16]]),ro=Yn([[0,-.2],[.2,-.2],[.2,.2],[-.2,.2],[-.2,-.2]]),Yt=[no,io,ro];function oo(t){return Math.max(6,Math.round(34*t))}var Xt=1.4,Xn=.9,bt=Xt+Xn,ao=(t,e,n)=>{let i=Yt.length,r=e%(bt*i),o=n.shape!=null&&n.shape>=0&&n.shape<i?Math.floor(n.shape):-1,a=o>=0?o:Math.floor(r/bt),s=o>=0?e%bt:r-a*bt,l=o>=0?0:s>Xt?to((s-Xt)/Xn):0,c=n.spread??1,g=Yt[a],u=o>=0?g:Yt[(a+1)%i],p=160,b=[];for(let L=0;L<p;L++){let O=L/p,S=g(O),$=u(O);b.push([(S[0]+($[0]-S[0])*l)*c,(S[1]+($[1]-S[1])*l)*c])}let h=[],v=0;for(let L=0;L<p;L++){let O=b[L],S=b[(L+1)%p],$=Math.hypot(S[0]-O[0],S[1]-O[1]);h.push($),v+=$}let m=oo(n.iconD??1),C=(n.rDot??.021)*1.35*c,x=1+.02*Math.sin(s*3.1),w=[],k=t/2,T=0,A=0;for(let L=0;L<m;L++){let O=L/m*v;for(;A+h[T]<O&&T<p-1;)A+=h[T],T++;let S=b[T],$=b[(T+1)%p],_=h[T]?Math.min(1,(O-A)/h[T]):0,R=(S[0]+($[0]-S[0])*_)*x,H=(S[1]+($[1]-S[1])*_)*x;w.push({x:k+R*t,y:k+H*t,z:0,r:Math.max(.35,C*t),white:.1})}return Me(w,[],n.rMin)},so=(t,e,n)=>{let i=t/2,r=t/2,o=t/2*.82,a=Re(e*.12,.3,i,r,1),s=Le(t,n.rsPow??.6),l=[],c=n.orbitN??12,g=n.ghostN??40,u=n.particles??3;for(let p=0;p<c;p++){let b=ge(p,1.7),h=ge(p,5.2),v=ge(p,8.9),m=o*(.45+.52*b),C=b*2*Math.PI,x=Math.acos(2*h-1),w=Math.sin(x)*Math.cos(C),k=Math.cos(x),T=Math.sin(x)*Math.sin(C),A=-k,L=w,O=0,S=Math.max(1e-6,Math.sqrt(A*A+L*L));A/=S,L/=S;let $=k*O-T*L,_=T*A-w*O,R=w*L-k*A,H=(.25+.55*v)*(v>.5?1:-1);for(let B=0;B<g;B++){let F=B/g*2*Math.PI,[G,K,z]=a((A*Math.cos(F)+$*Math.sin(F))*m,(L*Math.cos(F)+_*Math.sin(F))*m,(O*Math.cos(F)+R*Math.sin(F))*m),j=(z/m+1)/2;l.push({x:G,y:K,z,r:(n.ghostR??.9)*s,white:.72,a:(n.ghostA??.5)*(.4+.6*j)})}for(let B=0;B<u;B++){let F=e*H+B/u*2*Math.PI+h*6,[G,K,z]=a((A*Math.cos(F)+$*Math.sin(F))*m,(L*Math.cos(F)+_*Math.sin(F))*m,(O*Math.cos(F)+R*Math.sin(F))*m),j=(z/m+1)/2;l.push({x:G,y:K,z,r:((n.partR??1.2)+(n.partRDepth??1.6)*j)*s,white:.3-.22*j})}}return Me(l,[],n.rMin)},qn=(t,e,n)=>{let i=t/2,r=t/2,o=t/2*.78,a=n.spin??1,s=.3,l=Re(e*.1*a,s,i,r,1),c=Le(t,n.rsPow??.6),g=[],u=n.ghostN??150;for(let R=0;R<u;R++){let H=Zt(R,u),[B,F,G]=l(H[0]*o,H[1]*o,H[2]*o),K=(G/o+1)/2;g.push({x:B,y:F,z:G,r:.8*c,white:.78,a:.1+.22*K})}let p=e*.24*a,b=n.faceOn?-s:.55+.3*Math.sin(e*.18)*a,h=Math.cos(p),v=0,m=Math.sin(p),C=-m*Math.sin(b),x=Math.cos(b),w=h*Math.sin(b),k=v*w-m*x,T=m*C-h*w,A=h*x-v*C,L=.23*(n.wobMul??1),O=n.faceOn?o/(1+.85*L):o,S=n.lanes??5,$=n.segs??88,_=Math.max(1,Math.round(S*(n.bandMul??1)));for(let R=0;R<_;R++){let H=(R-(_-1)/2)*.075,B=Math.abs(R-(_-1)/2)/Math.max(1,(_-1)/2);for(let F=0;F<$;F++){let G=F/$*2*Math.PI,K=(.16*Math.sin(G*3-e*1.7+R*.22)+.07*Math.sin(G*5+e*1.1))*(n.wobMul??1),z=n.faceOn?1+K:1,j=n.faceOn?H:H+K,D=h*Math.cos(G)+C*Math.sin(G)+k*j,ee=v*Math.cos(G)+x*Math.sin(G)+T*j,N=m*Math.cos(G)+w*Math.sin(G)+A*j,V=Math.sqrt(D*D+ee*ee+N*N),Y=O*z,[X,re,oe]=l(D/V*Y,ee/V*Y,N/V*Y),ie=(oe/o+1)/2;g.push({x:X,y:re,z:oe,r:((n.rBase??1.1)+(n.rDepth??1.7)*ie)*(1-.25*B)*c,white:.52-.44*ie+.18*B,a:.4+.6*ie})}}return Me(g,[],n.rMin)},lo=(t,e,n)=>{let i=t/2,r=t/2,o=t/2*.8*(n.spread??1),a=Re(e*.12,.32,i,r,o),s=Le(t,n.rsPow??.6),l=n.nodeN??30,c=n.thr??.72,g=n.nodeR??1.4,u=n.nodeRDepth??1.8,p=[];for(let m=0;m<l;m++){let C=Zt(m,l),x=C[0]+.3*(Kt(m*.31+9,e*.24)-.5)*2,w=C[1]+.3*(Kt(m*.53+27,e*.21)-.5)*2,k=C[2]+.3*(Kt(m*.77+55,e*.27)-.5)*2,T=Math.sqrt(x*x+w*w+k*k);p.push([x/T,w/T,k/T])}let b=[],h=[];for(let m=0;m<l;m++)for(let C=m+1;C<l;C++){let x=p[m][0]-p[C][0],w=p[m][1]-p[C][1],k=p[m][2]-p[C][2],T=Math.sqrt(x*x+w*w+k*k);if(T>=c)continue;let[A,L,O]=a(p[m][0],p[m][1],p[m][2]),[S,$,_]=a(p[C][0],p[C][1],p[C][2]),R=((O+_)/2+1)/2;b.push({x1:A,y1:L,x2:S,y2:$,white:.42,a:(1-T/c)*(.3+.55*R),w:Math.max(.6,(n.lineW??.8)*s)})}for(let m=0;m<l;m++){let[C,x,w]=a(p[m][0],p[m][1],p[m][2]),k=(w+1)/2,T=1+.25*Math.sin(e*1.4+m*2.7);h.push({x:C,y:x,z:w,r:(g+u*k)*T*s,white:.55-.45*k})}let v=n.signals??5;for(let m=0;m<v;m++){let C=Math.floor(e*.55+m*7.31),x=Math.floor(ge(C,m*3.1+1.7)*l),w=Math.floor(ge(C,m*5.7+4.2)*l);if(x===w)continue;let k=Un(e*.55+m*7.31),T=Jt(p[x][0],p[w][0],k),A=Jt(p[x][1],p[w][1],k),L=Jt(p[x][2],p[w][2],k),O=Math.max(1e-6,Math.sqrt(T*T+A*A+L*L)),[S,$,_]=a(T/O,A/O,L/O),R=(_+1)/2;h.push({x:S,y:$,z:_,r:(g*1.5+u*R)*s,white:.05,a:.5+.5*R})}return Me(h,b,n.rMin)},tt={orbits:so,globe:Zr,rubik:Qr,wave:eo,web:lo,braid:Jr,ribbon:qn,ring:qn,morph:ao},co=Object.fromEntries(Object.entries(tt).map(([t,e])=>[t,(n,i,r,o,a)=>et(n,e(i,r,a),o)])),Zn={working:"orbits",searching:"globe",solving:"rubik",listening:"wave",connecting:"web",weaving:"braid",composing:"ribbon",breathing:"ring",shaping:"morph"},po={orbits:{64:{speed:1.885,count:1,size:1},32:{speed:2.9072,count:.4251,size:1.6849},20:{speed:3.9,count:.238,size:2.4}},globe:{64:{speed:2.015,count:.42,size:1.15,extra:{scanMul:4.08,dimBase:.45}},32:{speed:2.3803,count:.1839,size:1.4769,extra:{scanMul:4.2301,dimBase:.45}},20:{speed:2.665,count:.105,size:1.75,extra:{scanMul:4.335,dimBase:.45}}},rubik:{64:{speed:1.82,count:.35,size:1.05},32:{speed:1.8964,count:.1537,size:1.4951},20:{speed:1.95,count:.088,size:1.9}},wave:{64:{speed:4.388,count:.341,size:1},32:{speed:4.1512,count:.169,size:1.3232},20:{speed:3.998,count:.105,size:1.6}},web:{64:{speed:3.315,count:1.35,size:.95},32:{speed:5.0104,count:.4942,size:1.2571},20:{speed:6.63,count:.25,size:1.52}},braid:{64:{speed:1.625,count:.5,size:1},32:{speed:2.2234,count:.2056,size:1.2011},20:{speed:2.75,count:.1125,size:1.36}},ribbon:{64:{speed:2.34,count:.25,size:.85,extra:{spin:0,bandMul:3.9,wobMul:1}},32:{speed:2.7776,count:.0969,size:.9766,extra:{spin:0,bandMul:4.49,wobMul:1}},20:{speed:3.12,count:.051,size:1.073,extra:{spin:0,bandMul:4.94,wobMul:1}}},ring:{64:{speed:3.24,count:.25,size:.956,extra:{spin:0,bandMul:3.627,wobMul:.368}},32:{speed:3.5517,count:.0678,size:1.31,extra:{spin:0,bandMul:3.8265,wobMul:.4751}},20:{speed:3.78,count:.028,size:1.622,extra:{spin:0,bandMul:3.968,wobMul:.565}}},morph:{64:{speed:2.405,count:.702,size:.395,extra:{spread:1.45}},32:{speed:2.2057,count:.5937,size:.6916,extra:{spread:1.45}},20:{speed:2.08,count:.53,size:1.011,extra:{spread:1.45}}}},Wn=new Map;function vt(t,e){let n=`${t}-${e}`,i=Wn.get(n);if(i)return i;let r=Zn[t],o=po[r][e],a={...Vr[r]};o.count!==1&&(a=Wr(a,o.count)),o.size!==1&&(a=Ur(a,o.size)),o.extra&&(a={...a,...o.extra});let s={mode:r,speed:o.speed,opts:a};return Wn.set(n,s),s}var go={idle:{state:"idle",hue:"#9fb0c4",accent:"#e4edf7",glow:"rgba(174, 192, 212, 0.34)",arc:"#9aafc5"},working:{state:"working",hue:"#5b5cf0",accent:"#a78bfa",glow:"rgba(99, 102, 241, 0.54)",arc:"#818cf8"},warning:{state:"warning",hue:"#d97706",accent:"#fbbf24",glow:"rgba(245, 158, 11, 0.48)",arc:"#f59e0b"},error:{state:"error",hue:"#dc2626",accent:"#fb7185",glow:"rgba(225, 29, 72, 0.5)",arc:"#f43f5e"}};function rt(t){let e=typeof t=="string"?t.trim().toLowerCase():"";return e==="working"||e==="warning"||e==="error"?e:"idle"}function kt(t){return go[rt(t)]}var uo={dsh:{hue:Q.dsh.hue,accent:Q.dsh.accent},claude:{hue:Q.claude.hue,accent:Q.claude.accent},codex:{hue:Q.codex.hue,accent:Q.codex.accent},agy:{hue:Q.agy.hue,accent:Q.agy.accent}},ai={anthropic:{hue:Q.claude.hue,accent:Q.claude.accent,short:"C"},openai:{hue:Q.codex.hue,accent:Q.codex.accent,short:"O"},google:{hue:Q.agy.hue,accent:Q.agy.accent,short:"G"},deepseek:{hue:Q.dsh.hue,accent:Q.dsh.accent,short:"D"}},si={slow:"#FFB020",stalled:"#9C936B",failed:"#FF453A"},ho={queued:{dim:.5,core:.58},thinking:{dim:.88,core:.82},executing:{dim:1,core:1},verifying:{dim:.94,core:.9},completed:{dim:.82,core:.92}},li={normal:{mix:0,dim:1,core:1},slow:{mix:.9,dim:.92,core:.9},stalled:{mix:.95,dim:.62,core:.5},failed:{mix:1,dim:.85,core:.45}},fo={queued:{lifecycle:"queued",health:"normal"},thinking:{lifecycle:"thinking",health:"normal"},executing:{lifecycle:"executing",health:"normal"},verifying:{lifecycle:"verifying",health:"normal"},slow_warn:{lifecycle:"thinking",health:"slow"},stalled:{lifecycle:"thinking",health:"stalled"},failed:{lifecycle:"executing",health:"failed"},completed:{lifecycle:"completed",health:"normal"}},mo={queued:"weaving",thinking:"composing",executing:"solving",verifying:"searching"},Te=Math.PI*2,Qn=6.2,xt=.84,bo=.29,vo={anthropic:.62,openai:.56,google:.55,deepseek:.58},ue=(t,e,n)=>Math.max(e,Math.min(n,t)),di=t=>{let e=ue(t,0,1);return e*e*(3-2*e)},ei=(t,e,n)=>di((n-t)/(e-t)),ve=t=>{let e=Math.sin(t*127.1+311.7)*43758.5453;return e-Math.floor(e)},ci=[[8.5,.783,.07],[47.5,.812,.122],[80.3,.787,.076],[116.8,.9,.104],[146.3,.846,.087],[180.2,.827,.047],[213.8,.781,.076],[238,.814,.058],[266.2,.801,.058],[300,.783,.081],[318.5,.802,.058],[347.2,.795,.064]];function xe(t){let e=Number.parseInt(t.slice(1),16);return[e>>16&255,e>>8&255,e&255]}function Ue(t,e,n){return[t[0]+(e[0]-t[0])*n,t[1]+(e[1]-t[1])*n,t[2]+(e[2]-t[2])*n]}function J(t,e,n){let i=r=>Math.round(r*(1-e)+255*e);return`rgba(${i(t[0])},${i(t[1])},${i(t[2])},${n})`}function xo(t,e=0){let n=uo[t];return Ue(xe(n.hue),xe(n.accent),ue((e+1)/2,0,1))}function pi(t,e=0){let n=ai[t];return Ue(xe(n.hue),xe(n.accent),ue((e+1)/2,0,1))}function gi(t,e){return e==="normal"?t:Ue(t,xe(si[e]),li[e].mix)}function rn(t,e,n=0){return gi(xo(t,n),e)}function ko(t,e,n=0){return e==="normal"?pi(t,n):xe(si[e])}function ti(t,e,n=0){return gi(pi(t,n),e)}function yo(t){return t*.18}function on(t){return .92+.06*Math.sin(t*11.7)+.03*Math.sin(t*7.3+1.4)}function ui(t,e){let n=ho[t],i=li[e];return{clock:e==="stalled"?()=>2.8:e==="slow"?yo:o=>o,dim:n.dim*i.dim,core:n.core*i.core,failed:e==="failed",stalled:e==="stalled"}}function wo(t){return Ce(t)}function So(t,e){let n=t.trim().toLowerCase();return/deepseek/.test(n)?"deepseek":/google|gemini|gemma/.test(n)?"google":/openai|gpt|^o\d/.test(n)?"openai":/anthropic|claude/.test(n)||e==="claude"?"anthropic":e==="agy"?"google":e==="dsh"?"deepseek":"openai"}function hi(t,e,n=""){let i=t.trim().toLowerCase().replace(/[\s-]+/g,"_"),r=wo(e),o=fo[i]??{lifecycle:"queued",health:"normal"};return{harness:r,model:So(n,r),lifecycle:o.lifecycle,health:o.health}}function tn(t,e,n,i,r){let o=Math.cos(i),a=Math.sin(i),s=t*o+n*a,l=-t*a+n*o,c=Math.cos(r),g=Math.sin(r);return{x:s,y:e*c-l*g,z:e*g+l*c}}var ni=t=>Qn/(Qn-t);function an(t,e,n,i,r,o,a,s,l,c){let g=Math.hypot(i,r,o)||1;return{x:t,y:e,z:n,tx:i/g,ty:r/g,tz:o/g,flow:a,arm:s,seed:l,spine:c}}function nn(t,{count:e=3e3,scale:n=.96,seedBase:i=1,edge:r=!1,edgeGain:o=1,fillRule:a="nonzero"}={}){if(typeof document>"u")return[];let s=192,l=document.createElement("canvas");l.width=l.height=s;let c=l.getContext("2d");if(!c)return[];c.translate(s/2,s/2),c.scale(s/24*n,s/24*n),c.translate(-12,-12),c.fillStyle="#fff",c.fill(new Path2D(t),a);let g=c.getImageData(0,0,s,s).data,u=[];for(let v=0;v<s;v++)for(let m=0;m<s;m++){let C=(k,T)=>g[(T*s+k)*4+3]??0;if(C(m,v)<=110||r&&!(C(m-1,v)<=110||C(m+1,v)<=110||C(m,v-1)<=110||C(m,v+1)<=110))continue;let x=(m+.5-s/2)/(s/2),w=-(v+.5-s/2)/(s/2);x*x+w*w>.94*.94||u.push([x,w])}if(!u.length)return[];let p=[],b=Math.min(e,u.length),h=7919;for(let v=0;v<b;v++){let[m,C]=u[v*h%u.length],x=Math.hypot(m,C)||1e-6,w=Math.sqrt(Math.max(0,1-x*x)),k=ve(i*131.7+v*7.13),T=ue(x/.96,0,1),A=an(m,C,w,m/x,C/x,w/x,T,v%12,k,x>.7||v%37===0);r&&(A.edgeGain=o),p.push(A)}return p}function Co(){let t=[];return ci.forEach(([e,n,i],r)=>{let o=e*Math.PI/180,a=Math.cos(o),s=Math.sin(o),l=.2*n,c=430;for(let g=0;g<c;g++){let u=(g+ve(r*13.7+g*.61))/c,p=Math.sqrt((l*l+u*(n*n-l*l))/(n*n)),b=(.62+.38*ei(.22,.34,p))*(1-.2*ei(.8,1,p)),h=ve(r*31.7+g*7.3)*2-1,v=(ve(r*53.1+g*11.9)-.5)*.004,m=i*b*h+v,C=p*n,x=a*C-s*m,w=s*C+a*m,k=Math.sqrt(Math.max(0,1-x*x-w*w));t.push(an(x,w,k,-s,a,0,p,r,ve(r*71.3+g*17.1),Math.abs(h)>.88||p>.94))}}),t}var it={anthropic:"m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z",openai:"M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z",google:"M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81",deepseek:"M23.748 4.651c-.254-.124-.364.113-.512.233-.051.04-.094.09-.137.137-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.155-.708-.311-.955-.65-.172-.24-.219-.509-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.094.172.187.129.323-.082.28-.18.553-.266.833-.055.179-.137.218-.328.14a5.5 5.5 0 0 1-1.737-1.179c-.857-.828-1.631-1.743-2.597-2.46a12 12 0 0 0-.689-.47c-.985-.957.13-1.743.387-1.836.27-.098.094-.433-.778-.428-.872.003-1.67.295-2.687.685a3 3 0 0 1-.465.136 9.6 9.6 0 0 0-2.883-.101c-1.885.21-3.39 1.1-4.497 2.622C.082 8.776-.231 10.854.152 13.02c.403 2.284 1.568 4.175 3.36 5.653 1.857 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.132-.284 4.994-1.86.47.234.962.328 1.78.398.629.058 1.235-.031 1.705-.129.735-.155.684-.836.418-.961-2.155-1.004-1.682-.595-2.112-.926 1.095-1.295 2.768-3.598 3.284-6.733.05-.346.115-.834.108-1.114-.004-.171.035-.238.23-.257a4.2 4.2 0 0 0 1.545-.475c1.397-.763 1.96-2.016 2.093-3.517.02-.23-.004-.467-.247-.588M11.58 18.168c-2.088-1.642-3.101-2.183-3.52-2.16-.39.024-.32.472-.234.763.09.288.207.487.371.74.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.168-1.361-.801-2.5-1.86-3.301-3.306-.775-1.393-1.225-2.888-1.299-4.482-.02-.385.094-.522.477-.592a4.7 4.7 0 0 1 1.53-.038c2.131.311 3.946 1.264 5.467 2.774.868.86 1.525 1.887 2.202 2.89.72 1.066 1.494 2.082 2.48 2.915.348.291.626.513.892.677-.802.09-2.14.109-3.055-.615zm1.001-6.44a.306.306 0 0 1 .415-.287.3.3 0 0 1 .113.074.3.3 0 0 1 .086.214c0 .17-.136.307-.308.307a.303.303 0 0 1-.306-.307m3.11 1.596c-.2.081-.4.151-.591.16a1.25 1.25 0 0 1-.798-.254c-.274-.23-.47-.358-.551-.758a1.7 1.7 0 0 1 .015-.588c.07-.327-.007-.537-.238-.727-.188-.156-.426-.199-.689-.199a.6.6 0 0 1-.254-.078.253.253 0 0 1-.114-.358 1 1 0 0 1 .192-.21c.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.392.451.462.576.685.915.176.264.336.536.446.848.066.194-.02.353-.25.45"},$e={scale:.93,edgeCount:1500,bodyCount:2200,edgeGain:1.4,bodyGain:.55,underlayAlpha:.27,underlayRadius:.8};function fi(t){return`<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${it[t]}" fill="currentColor" fill-rule="evenodd"/></svg>`}function Oe(t){return{anthropic:"Claude",openai:"OpenAI",google:"Gemini",deepseek:"DeepSeek"}[t]}function Mo(){return nn(it.openai,{count:3200,scale:.97,seedBase:7,edge:!0,edgeGain:1.55})}function To(){let t=nn(it.deepseek,{count:$e.edgeCount,scale:$e.scale,seedBase:11,edge:!0,fillRule:"evenodd"}),e=nn(it.deepseek,{count:$e.bodyCount,scale:$e.scale,seedBase:29,edge:!1,fillRule:"evenodd"});for(let n of t)n.edgeGain=$e.edgeGain;for(let n of e)n.edgeGain=$e.bodyGain;return[...t,...e]}function _o(t,e,n,i,r,o,a){let s=sn("deepseek");if(!s)return;let c=i*$e.underlayRadius*2/24,g=ue($e.underlayAlpha*o*a,0,1);if(g<=.005)return;t.save(),t.translate(e,n),t.scale(c,c),t.translate(-12,-12),t.globalAlpha=g;let u=t.createLinearGradient(3.5,2.5,20.5,22);u.addColorStop(0,J(r,.22,1)),u.addColorStop(.62,J(r,.12,1)),u.addColorStop(1,J(r,.06,1)),t.fillStyle=u,t.fill(s,"evenodd"),t.globalAlpha=g,t.strokeStyle=J(r,.34,1),t.lineWidth=.65,t.stroke(s),t.restore()}function Qt(t,e,n){let i=(t*2-1)*.87,r=1.14*Math.exp(-Math.pow((t*2-1)/.56,2))-.56,o=.16*Math.sin(t*Math.PI*2+.6);return tn(i,r,o,e,n)}function Eo(){let t=[];for(let n=0;n<1600;n++){let i=(n+.5)/1600,r=Qt(i,0,0),o=i<.998?Qt(i+.002,0,0):Qt(i-.002,0,0),a=ve(n*97.1),s=.014+.034*ve(n*7.3);t.push(an(r.x+(ve(n*23.1)*2-1)*s,r.y+(ve(n*41.9)*2-1)*s,r.z+(ve(n*61.7)*2-1)*s,o.x-r.x,o.y-r.y,o.z-r.z,i,n<1600/2?0:1,a,n%17===0))}return t}var ii=new Map;function Ro(t){let e=ii.get(t);return e||(e=t==="claude"?Co():t==="codex"?Mo():t==="dsh"?To():Eo(),ii.set(t,e)),e}var nt;function Lo(){if(nt!==void 0)return nt;if(typeof document>"u")return nt=null,null;let t=document.createElement("canvas");t.width=t.height=32;let e=t.getContext("2d");if(!e)return nt=null,null;let n=e.createRadialGradient(16,16,0,16,16,16);return n.addColorStop(0,"rgba(255,255,255,1)"),n.addColorStop(.18,"rgba(255,255,255,.92)"),n.addColorStop(.42,"rgba(255,255,255,.46)"),n.addColorStop(.72,"rgba(255,255,255,.12)"),n.addColorStop(1,"rgba(255,255,255,0)"),e.fillStyle=n,e.fillRect(0,0,32,32),nt=t,t}function $o(t,e,n,i,r){let o=e/2,a=e*.47,s=r??rn(n,i),l=o-a*.18,c=o-a*.2,g=t.createRadialGradient(l,c,0,l,c,a*1.26);g.addColorStop(0,J(s,0,.03)),g.addColorStop(.46,J(s,0,.013)),g.addColorStop(.78,J(s,0,.004)),g.addColorStop(1,J(s,0,0)),t.globalCompositeOperation="source-over",t.fillStyle=g,t.beginPath(),t.arc(l,c,a*1.26,0,Te),t.fill();let u=o+a*.24,p=o+a*.28,b=t.createRadialGradient(u,p,0,u,p,a*1.1);b.addColorStop(0,J(s,.1,.014)),b.addColorStop(.64,J(s,.1,.005)),b.addColorStop(1,J(s,.1,0)),t.fillStyle=b,t.beginPath(),t.arc(u,p,a*1.1,0,Te),t.fill()}function Oo(t,e){let n={...t},i=new Set,r=Math.sqrt(e),o=[["latRings","lonDensity"],["rings","lonDensity"],["lanes","segs"]];for(let[a,s]of o){let l=n[a],c=n[s];l!=null&&c!=null&&!i.has(a)&&!i.has(s)&&(n[a]=Math.max(2,Math.round(l*r)),n[s]=Math.max(2,Math.round(c*r)),i.add(a),i.add(s))}for(let a of["orbitN","ghostN","nodeN","strandN","signals"]){let s=n[a];s!=null&&s!==0&&!i.has(a)&&(n[a]=Math.max(1,Math.round(s*e)))}for(let a of["iconD"]){let s=n[a];s!=null&&(n[a]=Math.max(.02,s*e))}return n}function Ao(t,e){let n={...t};for(let i of["rBase","rDepth","rActive","rDot","ghostR","partR","partRDepth","nodeR","nodeRDepth"]){let r=n[i];r!=null&&(n[i]=r*e)}return n.rSizeMul=(n.rSizeMul??1)*e,n}function mi(t,e){return t<=96?e:Ao(Oo(e,Math.pow(t/96,.78)),.62)}function Io(t,e,n,i,r,o){if(r==="completed")return;let a=e>=96?64:e>=40?32:20,s=vt(mo[r],a),l=mi(e,s.opts),c=i.failed?.35:o*s.speed,g=tt[s.mode](e,c,l),u=g;if(i.failed){let h=di(ue(o/1.4,0,1)),v=1-.035*h,m=g.dots.map(C=>{let x=C.x-e/2,w=C.y-e/2;return{...C,x:e/2+x*v,y:e/2+w*v,a:(C.a??1)*(.52+.48*h)}});u={...g,dots:m}}let p={r:Math.round(n[0]),g:Math.round(n[1]),b:Math.round(n[2])};t.save();let b=i.failed?on(o):1;t.globalAlpha=ue(i.dim*(i.failed?.72*b:1),0,1),et(t,u,!0,p),t.restore()}function Po(t,e,n,i){let r=e>=96?64:e>=40?32:20,o=vt("searching",r),a=mi(e,{...o.opts,dimBase:1,scanMul:0,rBoost:0}),s=tt.globe(e,.35,a);t.save(),t.globalAlpha=ue(.62*i,0,1),et(t,s,!0,{r:Math.round(n[0]),g:Math.round(n[1]),b:Math.round(n[2])}),t.restore()}function bi(t,e,n,i,r,o=1,a){let s=e/2,l=e/2,c=e*(n==="codex"&&e<80?.362:.342),g=a??rn(n,i);n==="dsh"&&_o(t,s,l,c,g,r,o);let u=Ro(n);if(!u.length)return;let p=e>=300?4:e>=150?5:e>=80?6:e>=44?9:15,h=Math.max(1,Math.round(p*(n==="agy"?.35:n==="codex"?.6:n==="dsh"?.78:1))),v=i==="normal";if(n==="codex"&&e<80){let x=sn("openai");if(x){let w=c*xt;t.save(),t.translate(s,l);let k=w*2/24;t.scale(k,k),t.translate(-12,-12),t.fillStyle=J(g,.24,.38*r*o),t.fill(x),t.fillStyle=J(g,.48,.16*r*o),t.fill(x),t.lineWidth=.7,t.strokeStyle=J(g,.42,.34*r*o),t.stroke(x),t.restore()}}if(n==="claude")for(let[x,w,k]of ci){let T=x*Math.PI/180,A=[];for(let $ of[.2,.52,.84,1]){let _=$*w,R=Math.cos(T)*_,H=Math.sin(T)*_,B=Math.sqrt(Math.max(0,1-_*_)),F=tn(R*.93,H*.93,B*.93,.035,.025),G=ni(F.z);A.push({x:s+F.x*c*G,y:l-F.y*c*G})}let L=Math.max(.55,k*c*.12),O=A[0],S=A[3];!O||!S||(t.save(),t.lineCap="round",t.globalCompositeOperation="source-over",t.strokeStyle=J(g,.42,.3*r*o),t.lineWidth=L,t.beginPath(),t.moveTo(O.x,O.y),t.lineTo(S.x,S.y),t.stroke(),t.restore())}let m=[];for(let x=0;x<u.length;x+=h){let w=u[x];if(!w)continue;let k=tn(w.x*xt,w.y*xt,w.z*xt,.035,.025),T=ue((k.z+1)/2,0,1),A=ni(k.z);m.push({x:s+k.x*c*A,y:l-k.y*c*A,z:k.z,r:Math.max(.42,e*(.0014+.0016*T)*(n==="agy"?1.28:n==="codex"?e<80?1.5:1.16:n==="dsh"?e<80?1.4:1.12:1)),a:(.12+.29*T)*r*(v?1:.96)*(w.edgeGain??1)*o,w:v?.24+.3*T:.1})}m.sort((x,w)=>x.z-w.z);let C=e>=120?Lo():null;for(let x of m)if(!(x.a<=.008)&&(t.fillStyle=J(g,x.w,ue(x.a,0,1)),t.beginPath(),t.arc(x.x,x.y,x.r,0,Te),t.fill(),C&&x.z>.55&&x.a>.17)){let w=x.r*3;t.globalAlpha=ue(x.a*.24,0,.12),t.drawImage(C,x.x-w,x.y-w,w*2,w*2),t.globalAlpha=1}}var Be=new Map,ri=32*1024*1024,en=0;function Ho(t,e,n,i,r,o,a){if(typeof document>"u")return null;let s=ue(o,1,3),l=Math.max(1,Math.round(r)),c=Math.max(1,Math.round(l*s)),g=`${t}|${e}|${n}|${c}|${a?.join(",")??""}`,u=Be.get(g);if(u)return Be.delete(g),Be.set(g,u),u;let p=document.createElement("canvas");p.width=c,p.height=c;let b=p.getContext("2d");if(!b)return null;b.setTransform(s,0,0,s,0,0),bi(b,r,t,n,i,1,a);let h={canvas:p,bytes:c*c*4};if(h.bytes>ri)return h;for(;en+h.bytes>ri;){let v=Be.keys().next().value;if(typeof v!="string")break;let m=Be.get(v);Be.delete(v),m&&(en-=m.bytes)}return Be.set(g,h),en+=h.bytes,h}function No(t,e,n,i,r,o,a,s,l){let c=Ho(n,i,r,o,e,s,l),g=r==="failed"?on(a):1;if(!c){bi(t,e,n,r,o,g,l);return}t.save(),g!==1&&(t.globalAlpha=g),t.drawImage(c.canvas,0,0,e,e),t.restore()}var oi=new Map;function sn(t){let e=oi.get(t);return e===void 0&&(e=typeof document>"u"?null:new Path2D(it[t]),oi.set(t,e)),e}function zo(t,e,n,i,r,o,a,s){if(r<=2.4||o<=.02)return;let l=sn(e),c=s??ti(e,a,0),g=s?Ue(s,[255,255,255],.24):ti(e,a,1);if(t.save(),t.translate(n,i),l){let u=r*2/24;t.scale(u,u),t.translate(-12,-12);let p=t.createLinearGradient(3,2,21,22);p.addColorStop(0,J(c,.3,o)),p.addColorStop(.58,J(g,.14,o*.92)),p.addColorStop(1,J(c,.2,o*.78)),t.fillStyle=p,t.fill(l)}else{let u=ai[e].short;t.fillStyle=J(c,.36,o),t.font=`650 ${Math.max(7,Math.round(r*1.35))}px ui-monospace, Menlo, monospace`,t.textAlign="center",t.textBaseline="middle",t.fillText(u,0,r*.04)}t.restore()}function Fo(t,e,n,i,r,o,a){if(e<22)return;let s=e/2,l=e/2,c=ui(i,r),g=c,u=c.clock(o),p=r==="failed"?.82:.9+.1*Math.sin(u*(i==="executing"?2.6:1.25)),b=a??ko(n,r),h=e*.47*bo,v=r==="failed"?on(u):1;t.save(),t.globalCompositeOperation="source-over";let m=t.createRadialGradient(s-h*.1,l-h*.12,0,s,l,h);m.addColorStop(0,"rgba(8,10,14,.72)"),m.addColorStop(.52,"rgba(5,7,11,.58)"),m.addColorStop(.86,"rgba(4,5,9,.34)"),m.addColorStop(1,"rgba(6,7,11,0)"),t.fillStyle=m,t.beginPath(),t.arc(s,l,h,0,Te),t.fill(),t.globalCompositeOperation="lighter";let C=t.createRadialGradient(s,l,0,s,l,h*1.42);C.addColorStop(0,J(b,.04,.034*g.core*p*v)),C.addColorStop(.32,J(b,.04,.019*g.core*p*v)),C.addColorStop(.7,J(b,.04,.008*g.core*v)),C.addColorStop(1,J(b,.04,0)),t.fillStyle=C,t.beginPath(),t.arc(s,l,h*1.42,0,Te),t.fill();let x=t.createRadialGradient(s-h*.18,l-h*.2,0,s,l,h);x.addColorStop(0,"rgba(185,205,225,.11)"),x.addColorStop(.44,"rgba(70,80,100,.055)"),x.addColorStop(.82,"rgba(20,24,34,.02)"),x.addColorStop(1,"rgba(255,255,255,0)"),t.fillStyle=x,t.beginPath(),t.arc(s,l,h,0,Te),t.fill();let w=t.createRadialGradient(s,l,h*.76,s,l,h*1.06);w.addColorStop(0,J(b,.18,0)),w.addColorStop(.68,J(b,.18,.005*g.core*v)),w.addColorStop(.9,J(b,.34,.03*g.core*p*v)),w.addColorStop(1,J(b,.34,0)),t.fillStyle=w,t.beginPath(),t.arc(s,l,h*1.06,0,Te),t.fill(),t.strokeStyle=J(b,.58,.13*g.core*v),t.lineWidth=Math.max(.8,e*.0018),t.beginPath(),t.arc(s,l,h*1.005,0,Te),t.stroke(),t.globalCompositeOperation="source-over";let k=h*vo[n]*(e>=120?1:.94);if(e>=36?zo(t,n,s,l,k,.6*g.core*p*v,r,a):(t.fillStyle=J(b,.38,.78*g.core),t.beginPath(),t.arc(s,l,Math.max(1.2,h*.22),0,Te),t.fill()),e>=72){t.globalCompositeOperation="lighter";let T=t.createLinearGradient(s-h*.72,l-h*.78,s+h*.24,l+h*.34);T.addColorStop(0,"rgba(255,255,255,0)"),T.addColorStop(.55,"rgba(255,255,255,.055)"),T.addColorStop(1,"rgba(255,255,255,0)"),t.strokeStyle=T,t.lineWidth=Math.max(.8,e*.0022),t.beginPath(),t.arc(s,l,h*.91,Math.PI*1.02,Math.PI*1.48),t.stroke()}t.globalCompositeOperation="source-over",t.restore()}function vi(t,e,n,i,r=1){if(e<=0)return;let o=ui(n.lifecycle,n.health),a=o.clock(i),s=n.palette?Ue(xe(n.palette.hue),xe(n.palette.accent),.42):rn(n.harness,n.health);t.clearRect(0,0,e,e);let l=n.palette?Ue(xe(n.palette.hue),xe(n.palette.accent),.42):void 0;$o(t,e,n.harness,n.health,l),n.lifecycle==="completed"&&Po(t,e,s,o.dim),No(t,e,n.harness,n.lifecycle,n.health,o.dim,a,r,l),Io(t,e,s,o,n.lifecycle,a),Fo(t,e,n.model,n.lifecycle,n.health,i,l)}var zl={agy:Q.agy.hue,dsh:Q.dsh.hue,claude:Q.claude.hue,codex:Q.codex.hue},Bo=["queued","thinking","executing","verifying","slow_warn","stalled","failed","completed"];function Je(t){let e=t.trim().toLowerCase().replace(/[\s-]+/g,"_");return Bo.includes(e)?e:e==="running"||e==="working"||e==="active"||e==="edit"?"executing":e==="queued"||e==="pending"||e==="starting"||e==="idle"?"queued":e==="done"||e==="success"||e==="succeeded"||e==="complete"?"completed":e==="error"||e==="blocked"||e==="cancelled"||e==="canceled"?"failed":e==="timeout"||e==="timed_out"||e==="freeze"?"stalled":e==="warn"||e==="warning"||e==="slow"?"slow_warn":e==="verify"||e==="checking"?"verifying":e==="think"||e==="reasoning"?"thinking":null}function De(t){return Ce(t)}function wt(t){let e=t.trim().toLowerCase();return e?/deepseek/.test(e)?"deepseek":/google|gemini|gemma/.test(e)?"google":/openai|gpt|^o\d/.test(e)?"openai":/anthropic|claude/.test(e)?"anthropic":"":""}function Do(t){return t.replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;")}function dn(t){let e=t.size??38,n=t.provider?wt(t.provider):"",i=t.key?` data-orb-key="${Do(t.key)}"`:"",r=n?` data-orb-provider="${n}"`:"",o=t.brainState?` data-orb-brain-state="${t.brainState}"`:"";return`<span class="orb" style="--orb-size:${e}px" aria-hidden="true"><canvas class="orb-canvas" data-orb data-orb-state="${t.state}" data-orb-vendor="${t.vendor}"${r}${o}${i} data-orb-size="${e}"></canvas></span>`}function St(t,e){let n=!1;if(e.orbState&&t.dataset.orbState!==e.orbState&&(t.dataset.orbState=e.orbState,n=!0),e.vendor&&t.dataset.orbVendor!==e.vendor&&(t.dataset.orbVendor=e.vendor,n=!0),e.modelProvider!==void 0){let i=wt(e.modelProvider);i&&t.dataset.orbProvider!==i?(t.dataset.orbProvider=i,n=!0):!i&&t.dataset.orbProvider&&(delete t.dataset.orbProvider,n=!0)}if(e.brainState){let i=rt(e.brainState);t.dataset.orbBrainState!==i&&(t.dataset.orbBrainState=i,n=!0)}if(n){for(let i of Ke)if(i.canvas===t){i.redraw();break}at()}}var ot=new Map;function Go(t){return t?ot.get(t)??null:null}function xi(t,e){if(t&&(ot.set(t,e),ot.size>240)){let n=ot.keys().next().value;typeof n=="string"&&n!==t&&ot.delete(n)}}var ln=class{canvas;ctx;key;state;vendor;provider="";brainState=null;size=38;dpr=0;time=0;constructor(e,n,i){this.canvas=e,this.ctx=n,this.key=e.dataset.orbKey??"",this.state=Je(e.dataset.orbState??"")??"queued",this.vendor=De(e.dataset.orbVendor??"dsh"),this.provider=e.dataset.orbProvider??"",this.brainState=e.dataset.orbBrainState?rt(e.dataset.orbBrainState):null,this.time=Go(this.key)??(i?.6:0)}readState(){let e=Je(this.canvas.dataset.orbState??""),n=De(this.canvas.dataset.orbVendor??this.vendor),i=this.canvas.dataset.orbProvider??"",r=this.canvas.dataset.orbBrainState?rt(this.canvas.dataset.orbBrainState):null;e===this.state&&n===this.vendor&&i===this.provider&&r===this.brainState||(this.state=e??this.state,this.vendor=n,this.provider=i,this.brainState=r)}measure(){let e=this.canvas.getBoundingClientRect(),n=Number(this.canvas.dataset.orbSize??38),i=Math.max(16,Math.min(512,Math.round(e.width||n))),r=Math.min(3,Math.max(1,window.devicePixelRatio||1));i===this.size&&r===this.dpr||(this.size=i,this.dpr=r,this.canvas.width=Math.round(i*r),this.canvas.height=Math.round(i*r))}draw(){let e=this.ctx;e.setTransform(this.dpr,0,0,this.dpr,0,0),e.clearRect(0,0,this.size,this.size);let n=this.brainState?kt(this.brainState):null;vi(e,this.size,{...hi(this.state,this.vendor,this.provider),...n?{palette:{hue:n.hue,accent:n.accent}}:{}},this.time,this.dpr)}prime(){this.measure(),this.draw(),xi(this.key,this.time)}step(e){this.readState(),this.measure(),this.time+=e,this.draw(),xi(this.key,this.time)}redraw(){this.readState(),this.measure(),this.draw()}},Ke=new Set,ki=new WeakSet,_e=0,Ve=0,yi=!1,yt=typeof window<"u"&&typeof window.matchMedia=="function"?window.matchMedia("(prefers-reduced-motion: reduce)"):null;function at(){_e!==0||document.hidden||yt?.matches||(_e=window.requestAnimationFrame(jo))}function jo(t){_e=0;let e=Ve===0?1/60:Math.min(.05,(t-Ve)/1e3);Ve=t;let n=!1;for(let i of Ke){if(!i.canvas.isConnected){Ke.delete(i);continue}n=!0,i.step(e)}n&&at()}function qo(){yi||typeof window>"u"||(yi=!0,window.addEventListener("resize",()=>{for(let t of Ke)t.redraw()}),document.addEventListener("visibilitychange",()=>{document.hidden?(_e!==0&&window.cancelAnimationFrame(_e),_e=0,Ve=0):(Ve=0,at())}),yt?.addEventListener("change",()=>{if(yt.matches){_e!==0&&window.cancelAnimationFrame(_e),_e=0;for(let t of Ke)t.redraw()}else Ve=0,at()}))}function Ye(t){qo();let e=t.querySelectorAll("canvas[data-orb]");for(let n of e){if(ki.has(n))continue;let i=n.getContext("2d");if(!i)continue;ki.add(n);let r=new ln(n,i,yt?.matches??!1);Ke.add(r),r.prime()}at()}function P(t){return t!==null&&typeof t=="object"&&!Array.isArray(t)?t:{}}function ne(t){return Array.isArray(t)?t:[]}function d(t,...e){for(let n of e)if(t[n]!==void 0&&t[n]!==null)return t[n]}function U(t,e=""){return typeof t=="string"?t.trim():typeof t=="number"&&Number.isFinite(t)?String(t):e}function y(t){if(typeof t=="number"&&Number.isFinite(t))return t;if(typeof t=="string"&&t.trim()){let e=Number(t);return Number.isFinite(e)?e:null}return null}function ke(t){let e=y(t);if(e!==null)return e;if(typeof t=="string"&&t.trim()){let n=Date.parse(t);if(Number.isFinite(n))return n/1e3}return null}function q(t,e=!1){if(typeof t=="boolean")return t;if(typeof t=="string"){let n=t.trim();return n?/^(1|true|yes|on)$/i.test(n):e}return e}function se(t){let e=y(t);return e===null?null:e>0&&e<=1?e*100:e}function he(t,e,n){return Math.min(n,Math.max(e,t))}function Ae(t){let e=y(t);return e===null?null:he(e,0,100)}var Si=30,Ci=90,Wo=40,cn=98,Uo=5;function Et(t,e){let n=he(Math.trunc(Number.isFinite(t)?t:60),Si,Ci),i=Math.min(cn,Math.max(Wo,n+Uo)),r=he(Math.trunc(Number.isFinite(e)?e:cn),i,cn);return{warn:n,critical:r}}function M(...t){for(let e of t){let n=U(e);if(n)return n}return""}function Mi(t){let e=U(t).toLowerCase();return e==="coarse"||e==="\u7EC6"||e==="\u7C97"?e==="\u7EC6"?"fine":"coarse":e==="fine"?"fine":"balanced"}function Ti(t){let e=U(t).toLowerCase();return e==="timed_out"||e==="timeout"?"timed_out":e==="idle_timeout"||e==="idle"?"idle_timeout":e==="loop_guard"||e==="loop"||e==="tripped"?"loop_guard":e==="cancelled"||e==="canceled"||e==="cancel"?"cancelled":e==="failed"||e==="failure"||e==="error"?"failed":null}function pn(t){let e=U(t).toLowerCase();return e==="tripped"||e==="trip"||e==="fault"||e==="p0"?"tripped":e==="warn"||e==="warning"||e==="stalled"||e==="p1"?"warn":e==="running"||e==="busy"||e==="p2"?"running":e==="done"||e==="ready"||e==="complete"||e==="p3"?"done":e==="idle"||e==="quiet"||e==="p4"?"idle":null}function fn(t){let e=Math.max(0,Math.floor(t));return e>=3600?`${Math.floor(e/3600)}h${Math.floor(e%3600/60)}m`:e>=60?`${Math.floor(e/60)}m${String(e%60).padStart(2,"0")}s`:`${e}s`}var Vo=/running|active|executing|working|in_progress|in-progress|started|queued|pending|dispatching/;function Jo(t){return ne(t).map(e=>{let n=P(e),i=M(d(n,"label","title","name","key","id"));return i?{name:M(d(n,"name","key","id"),i),label:i,status:U(d(n,"status","state"),"unknown").toLowerCase(),detail:M(d(n,"detail","message","reason","note"))}:null}).filter(e=>e!==null)}var Ko=/^[\sMADRCU?!]{1,3}\s+/;function Yo(t){if(typeof t=="string"){let i=t.trim();if(!i)return null;i=i.replace(Ko,"").trim();let r=i.includes(" -> ")?i.split(" -> ").pop()??i:i;return i=Tt(r.replace(/^"|"$/g,"").trim()),i?{path:i,additions:0,deletions:0,outside:!1}:null}let e=P(t),n=Tt(M(d(e,"path","file","name")));return n?{path:n,additions:Math.max(0,y(d(e,"additions","added","add","insertions"))??0),deletions:Math.max(0,y(d(e,"deletions","deleted","del","removed"))??0),outside:q(d(e,"outside","outside_allowed_paths"))}:null}function Mt(t,e,n){return ne(t).map(i=>{let r=Yo(i);if(!r)return null;r.outside=r.outside||e.includes(r.path);let o=n?.get(r.path);return o&&r.additions===0&&r.deletions===0&&(r.additions=Math.max(0,o.additions),r.deletions=Math.max(0,o.deletions)),r}).filter(i=>i!==null)}function Tt(t){let e=t.trim().replace(/^"|"$/g,"");return e.includes(" => ")&&(e=e.replace(/\{([^{}]*) => ([^{}]*)\}/g,"$2"),e.includes(" => ")&&(e=e.split(" => ").pop()??e)),e.trim()}function mn(t,e){let n=new Map,i=d(t,"changed_file_stats","changedFileStats","file_stats","fileStats");for(let r of ne(i)){let o=P(r),a=Tt(M(d(o,"path","file","name")));a&&n.set(a,{additions:Math.max(0,y(d(o,"additions","added","add","insertions"))??0),deletions:Math.max(0,y(d(o,"deletions","deleted","del","removed"))??0)})}if(n.size===0&&e)for(let r of e.split(/\r?\n/)){let o=/^\s*(.+?)\s*\|\s*(\d+)\s*([+-]*)\s*$/.exec(r);if(!o)continue;let a=Tt(o[1]);if(!a||/^\d+\s+files?\s+changed/.test(a))continue;let s=o[3]??"";n.set(a,{additions:(s.match(/\+/g)??[]).length,deletions:(s.match(/-/g)??[]).length})}return n}var Xo=[/codex_core::tools::router:\s*error=unsupported call:?\s*update_plan/i,/codex_core::tools::router:\s*error=failed to parse function arguments/i,/\[claude-code:unrecognized_model\]/i];function Zo(t,e){return e?t.filter(n=>!Xo.some(i=>i.test(n))):[...t]}function Xe(t){if(Array.isArray(t))return t.map(n=>U(n)).filter(Boolean).slice(-40);let e=U(t);return e?e.split(/\r?\n/).filter(Boolean).slice(-40):[]}function Qo(t){let e=P(t),n=M(d(e,"id","job_id","task_id","subtask_id"));if(!n)return null;let i=U(d(e,"status","state"),"unknown").toLowerCase(),r=P(d(e,"verification","verification_gate")),o=P(d(e,"telemetry","usage")),a=P(e.logs),s=P(d(r,"diff_scope","diffScope")),l=ne(d(s,"outside_allowed_paths","outsideAllowedPaths")).map(O=>U(O)).filter(Boolean),c=y(d(s,"files_changed","filesChanged")),g=c!==null?{filesChanged:c,insertions:y(d(s,"insertions","added"))??0,deletions:y(d(s,"deletions","deleted"))??0,outside:l}:null,u=P(d(r,"review")),p=U(d(u,"status"),"not_required").toLowerCase(),b=y(d(e,"idle_sec","idleSec"))??0,h=M(d(e,"activity_label","activityLabel","activity"),d(e,"status_text","statusText")),v=Object.keys(u).length>0?{status:p,crossReviewed:q(d(u,"cross_reviewed","crossReviewed")),reviewer:M(d(u,"reviewer_executor","reviewerExecutor")),summary:M(d(u,"summary"))}:null,m=Mt(d(e,"changed_files","changedFiles","files"),l),C=M(d(e,"diff_stat","diffStat")),x=mn(e,C),w=Mt(d(e,"changed_files","changedFiles","files"),l,x),k=[...w.length?w:m];for(let[O,S]of x){let $=k.find(_=>_.path===O);if($){$.additions===0&&$.deletions===0&&($.additions=S.additions,$.deletions=S.deletions);continue}k.push({path:O,additions:S.additions,deletions:S.deletions,outside:l.includes(O)})}let T=y(d(e,"exit_code","exitCode")),A=/(^|_)(done|completed|complete|success|succeeded)($|_)/.test(i)&&(T===null||T===0),L=[...Xe(d(e,"stdout_tail","stdoutTail")),...Xe(a.stdout),...Xe(d(e,"stderr_tail","stderrTail")),...Xe(a.stderr)].slice(-40);return{id:n,parentJobId:M(d(e,"parent_job_id","parentJobId","parent_id","parentId")),rootJobId:M(d(e,"root_job_id","rootJobId")),attemptCount:Math.max(1,y(d(e,"attempt_count","attemptCount"))??1),attemptIndex:y(d(e,"attempt_index","attemptIndex")),dependsOn:ne(d(e,"depends_on","dependsOn","dependencies")).map(O=>typeof O=="string"?O:M(d(P(O),"job_id","jobId","id"))).filter(Boolean),title:M(d(e,"task_title","taskTitle","title"),"\u6267\u884C\u4EFB\u52A1"),batchId:M(d(e,"batch_id","batchId")),executor:(U(d(e,"executor","agent"))||"dsh").toLowerCase(),vendor:De(U(d(e,"vendor","executor","agent"))),modelProvider:M(d(e,"model_provider","modelProvider","provider","model_vendor")),model:M(d(e,"resolved_model","resolvedModel","model","model_name")),status:i,stage:U(d(e,"stage"),""),orbState:Je(U(d(e,"orb_state","orbState"))),loopHealth:U(d(e,"loop_health","loopHealth"),"ok").toLowerCase(),idleSec:b,idleState:U(d(e,"idle_state","idleState"),"").toLowerCase(),summary:M(d(e,"summary","summary_preview","summaryPreview","last_message","lastMessage","message")),activity:h||(i==="unknown"?"\u7B49\u5F85\u8C03\u5EA6":""),startedAt:ke(d(e,"started_at","startedAt","created_at","createdAt")),finishedAt:ke(d(e,"finished_at","finishedAt","ended_at","endedAt")),checks:Jo(r.checks),gateStatus:U(d(r,"gate_status","gateStatus")).toLowerCase(),diffStat:C,elapsedSec:Math.max(0,y(d(e,"elapsed_sec","elapsedSec"))??0),exitCode:T,diffScope:g,review:v,files:k,logTail:Zo(L,A).slice(-40),tokens:y(d(o,"total_tokens","totalTokens"))??(y(d(o,"input_tokens","inputTokens"))??0)+(y(d(o,"output_tokens","outputTokens"))??0),netNewInput:Math.max(0,y(d(o,"net_new_input_tokens","netNewInputTokens"))??0),cachedTokens:Math.max(0,y(d(o,"cached_input_tokens","cachedInputTokens"))??0),inputTokens:Math.max(0,y(d(o,"input_tokens","inputTokens"))??0),toolCalls:Math.max(0,y(d(o,"tool_calls","toolCalls"))??0),turns:y(d(o,"turns"))??0,cost:y(d(o,"cost_usd","costUsd")),cacheHit:se(d(o,"cache_hit_rate","cacheHitRate")),effectiveCwd:M(d(e,"effective_cwd","effectiveCwd","cwd")),projectRoot:M(d(e,"project_root","projectRoot")),failureCode:Ti(d(e,"failure_code","failureCode")),failureDurationSec:y(d(e,"failure_duration_sec","failureDurationSec"))??y(d(e,"elapsed_sec","elapsedSec"))??null,failureTouchedFiles:d(e,"failure_touched_files","failureTouchedFiles")===void 0?k.length>0:q(d(e,"failure_touched_files","failureTouchedFiles")),failureDetail:M(d(e,"failure_detail","failureDetail","failure_reason","loop_warning_reason"))||null}}var _i=[{key:"unit",name:"tests",label:"\u5355\u6D4B",re:/unit|test|spec|vitest|jest|pytest|单测|测试/i},{key:"type",name:"typecheck",label:"\u7C7B\u578B\u68C0\u67E5",re:/type|tsc|类型/i},{key:"build",name:"build",label:"\u6784\u5EFA",re:/build|bundle|compile|构建/i},{key:"scope",name:"diff_scope",label:"\u8303\u56F4",re:/scope|path|diff|range|范围/i}];function dt(t){let e=t.toLowerCase();return e==="passed"||e==="pass"||e==="ok"||e==="success"?"pass":e==="failed"||e==="fail"||e==="error"?"fail":e==="warning"||e==="warn"?"warn":e==="pending"||e==="unknown"?"pending":"missing"}function Ze(t){let e=_i.map(i=>{let r=t.checks.find(o=>i.re.test(o.name)||i.re.test(o.label));return{key:i.key,name:r?.name||i.name,label:i.label,status:r?dt(r.status):"missing"}}),n=e.find(i=>i.key==="scope");return n&&n.status==="missing"&&t.diffScope&&(n.status=t.diffScope.outside.length?"warn":"pass"),e}function st(t){if(!t.review)return null;let e=t.review.status,n=e==="approved"?"approved":e==="changes_requested"||e==="rejected"?"rejected":e==="pending"?"pending":"none";if(n==="none"&&!t.review?.crossReviewed&&!t.review?.reviewer)return null;let i=ye(t.vendor),r=t.review.reviewer?ea(t.review.reviewer):"\u5BA1\u67E5\u8005";return{status:n,summary:t.review.summary,implementer:i,reviewer:r,crossReviewed:t.review.crossReviewed===!0}}function ea(t){let e=t.trim().toLowerCase();return e.includes("deepseek")||e==="dsh"?Fe("dsh"):e.includes("claude")||e.includes("anthropic")?Fe("claude"):e.includes("codex")||e.includes("openai")||e.includes("gpt")?Fe("codex"):e.includes("agy")||e.includes("gemini")||e.includes("google")?Fe("agy"):t}function ye(t){return Fe(t)}function ta(t){let e=t.map(i=>i.review?.reviewer).find(i=>!!i);if(e)return Ce(e);let n=new Set(t.map(i=>Ce(i.executor)));return n.has("dsh")?n.has("codex")?"claude":"codex":n.has("claude")?"codex":(n.has("codex"),"dsh")}function Ee(t){return Vo.test(t.status)||t.orbState==="executing"||t.orbState==="thinking"||t.orbState==="verifying"}function He(t){return/(^|_)(done|completed|complete|success|succeeded|passed|finished)($|_)/.test(t.status)||t.orbState==="completed"}function we(t){return t.loopHealth==="tripped"||/fail|error|cancel|timeout|blocked|tripped/.test(t.status)||t.orbState==="failed"}function Ie(t){return!Ee(t)||!(t.idleSec>0)?!1:t.idleState==="warn"||t.idleState==="stalled"||t.idleState==="slow"||t.orbState==="stalled"||t.orbState==="slow_warn"}function Pe(t){return t.loopHealth==="warning"}function Ei(t){return Ie(t)||Pe(t)}function Se(t){return t.gateStatus==="failed"||t.review?.status==="changes_requested"||t.review?.status==="rejected"?!0:Ze(t).some(e=>e.status==="fail")}function Ge(t){return t.gateStatus==="warning"?!0:Ze(t).some(e=>e.status==="warn")}function lt(t){let e=t.checks.find(i=>i.status==="warning")??t.checks.find(i=>i.status==="failed");if(!!(e&&(/scope|diff|range/i.test(e.name)||/scope|diff|range/i.test(e.label)))){let i=t.diffScope?.outside??[];return i.length?`\u6539\u52A8\u8303\u56F4\u8D85\u51FA\u9884\u671F\u76EE\u5F55\uFF08${i.slice(0,3).join("\u3001")}\uFF09`:"\u6539\u52A8\u8303\u56F4\u9700\u8981\u786E\u8BA4"}return e?.detail?e.detail:t.review?.status==="rejected"?"\u5BA1\u67E5\u6253\u56DE":"\u6709\u9A8C\u6536\u9879\u9700\u8981\u4F60\u786E\u8BA4"}function Ri(t){return Ot(t).chains.map(e=>e.latest)}function na(t){let e=Ri(t);return e.some(n=>n.loopHealth==="tripped"||we(n)||Se(n))?"tripped":e.some(n=>Ei(n)||Ge(n))?"warn":e.some(Ee)?"running":e.length>0&&e.every(He)?"done":"idle"}var ia=new Set(["run","verify"]);function bn(t){return t.loopHealth==="tripped"||we(t)||Se(t)?"fail":Ie(t)||Pe(t)||Ge(t)?"warn":He(t)?"pass":t.orbState==="verifying"||t.stage==="verify"?"verify":Ee(t)?"run":"queued"}function Rt(t){return t.orbState?t.orbState:t.loopHealth==="tripped"||we(t)||Se(t)?"failed":Ie(t)?"stalled":Pe(t)?"slow_warn":He(t)?"completed":t.stage==="verify"||t.status.includes("verif")?"verifying":Ee(t)?"executing":"queued"}function vn(t){let e=wt(`${t.modelProvider} ${t.model}`);if(e==="anthropic"||e==="openai"||e==="google"||e==="deepseek")return e;let n=Ce(t.vendor);return n==="claude"?"anthropic":n==="agy"?"google":n==="dsh"?"deepseek":"openai"}function Lt(t){return vn(t)}function Li(t,e,n){return vn({vendor:De(n),modelProvider:t,model:e})}function $i(t){return t==="tripped"?"\u5DF2\u505C\u6B62\u6D3E\u53D1":t==="warn"?"\u534F\u8C03\u5361\u70B9\u4E2D":t==="running"?"\u7B49\u5F85\u6C47\u62A5 \xB7 0 Token":t==="done"?"\u672C\u8F6E\u5DF2\u6C47\u603B":"\u5F85\u547D"}function $t(t){return t.loopHealth==="tripped"?"\u5DF2\u7194\u65AD":we(t)?"\u5931\u8D25":Se(t)?"\u9A8C\u6536\u672A\u901A\u8FC7":Ie(t)?"\u5361\u987F":Pe(t)?"\u5FAA\u73AF\u544A\u8B66":Ge(t)?"\u95E8\u7981\u63D0\u9192":He(t)?"\u2713 \u5DF2\u901A\u8FC7":t.orbState==="verifying"||t.stage==="verify"?"\u9A8C\u8BC1\u4E2D":Ee(t)?"\u6267\u884C\u4E2D":"\u6392\u961F\u4E2D"}function Oi(t){return t.activity?t.activity:t.loopHealth==="tripped"?"\u8FDE\u7EED\u591A\u8F6E\u6CA1\u6709\u8FDB\u5C55\uFF0C\u5DF2\u505C\u6B62\u5E76\u7B49\u5F85\u5904\u7406\u3002":Ie(t)?`\u5DF2 ${fn(t.idleSec)} \u6CA1\u6709\u65B0\u7684\u8F93\u51FA\uFF0C\u6B63\u5728\u7B49\u5F85\u4E0B\u4E00\u6B65\u3002`:Pe(t)?"\u8FDE\u7EED\u591A\u8F6E\u62A5\u9519\u6216\u5DF2\u5230\u8F6E\u6B21\u4E0A\u9650\uFF0C\u5DF2\u63D0\u9192\u7B49\u5F85\u5904\u7406\u3002":Se(t)?`\u9A8C\u6536\u672A\u901A\u8FC7\uFF1A${lt(t)}\u3002`:Ge(t)?`\u95E8\u7981\u63D0\u9192\uFF1A${lt(t)}\u3002`:He(t)?"\u5168\u90E8\u9A8C\u6536\u9879\u901A\u8FC7\uFF0C\u7ED3\u679C\u5DF2\u4EA4\u56DE\u5927\u8111\u6C47\u603B\u3002":Ee(t)?"\u6B63\u5728\u6267\u884C\uFF0C\u8FDB\u5EA6\u4F1A\u81EA\u52A8\u5237\u65B0\u3002":"\u7B49\u5F85\u4E0A\u6E38\u4EFB\u52A1\u5B8C\u6210\u540E\u5F00\u59CB\u3002"}function Ai(t,e){let n=t,i=new Set([t.id]);for(;n.parentJobId&&!i.has(n.parentJobId);){let o=e.get(n.parentJobId);if(!o)break;i.add(o.id),n=o}let r=n.rootJobId||t.rootJobId;return r&&e.has(r)?r:n.id}function ra(t){return[...t].sort((e,n)=>{let i=e.attemptIndex??-1,r=n.attemptIndex??-1;if(i!==r)return i-r;let o=(e.startedAt??0)-(n.startedAt??0);return o!==0?o:e.id.localeCompare(n.id)})}function Ot(t){let e=new Map(t.map(o=>[o.id,o])),n=new Map;for(let o of t){let a=Ai(o,e),s=n.get(a)??[];s.push(o),n.set(a,s)}let i=[],r=new Map;for(let[o,a]of n){let s=ra(a),l=s[s.length-1],c=s.reduce((g,u)=>Math.max(g,u.attemptCount),0);for(let g of s)r.set(g.id,o);i.push({root:o,attempts:s,latest:l,attemptCount:Math.max(s.length,c,1)})}return{chains:i,originalToRoot:r}}function oa(t,e){return{jobId:t.id,attemptIndex:t.attemptIndex??e,status:t.status,tone:bn(t),pill:$t(t),orbState:Rt(t),vendor:t.vendor,provider:Lt(t),model:t.model,elapsedSec:t.elapsedSec,startedAt:t.startedAt,finishedAt:t.finishedAt,activity:Oi(t),summary:t.summary,gateStatus:dt(t.gateStatus),diffStat:t.diffStat,gates:Ze(t),review:st(t),files:t.files,logTail:t.logTail.slice(-8),tokens:t.tokens,cacheHit:t.cacheHit,failure_code:t.failureCode,failure_duration_sec:t.failureDurationSec,failure_touched_files:t.failureTouchedFiles,failure_detail:t.failureDetail}}function xn(t){return t?t.attempts.map((e,n)=>oa(e,n)):[]}function aa(t,e){if(t.length===0)return{nodes:[],edges:[]};let{chains:n,originalToRoot:i}=Ot(t),r=n.slice().sort((x,w)=>{let k=T=>{let A=T.latest;return we(A)||Ei(A)?0:Ee(A)?1:2};return k(x)-k(w)}).slice(0,4),o=new Set(r.map(x=>x.root)),a=e==="tripped"?"failed":e==="warn"?"stalled":e==="running"?"queued":e==="done"?"completed":"queued",s=e==="tripped"?"fail":e==="warn"?"warn":e==="running"?"queued":e==="done"?"pass":"queued",l=$i(e),c=[{id:"brain",title:"AGY \u5927\u8111",subtitle:"\u89C4\u5212\u4E0E\u6C47\u603B",vendor:"agy",provider:"google",model:"gemini",orbState:a,tone:s,pill:l,col:0,row:0,jobId:"",status:e,gateStatus:"missing",diffStat:"",elapsedSec:0,tokens:0,cacheHit:null,attemptCount:1,attempts:[],activity:"",note:e==="running"?"\u4EA7\u54C1\u89C4\u5212\u4E0E\u8C03\u5EA6\u4E2D\u67A2 \xB7 \u96F6 Token \u540E\u53F0\u7B49\u5F85\u6279\u6B21\u7ED3\u679C\u3002":e==="tripped"?"\u5DF2\u505C\u6B62\u6D3E\u53D1\u65B0\u4EFB\u52A1 \xB7 \u7B49\u5F85\u4F60\u51B3\u5B9A\u662F\u5426\u63A5\u7BA1\u4FEE\u590D\u3002":e==="done"?"\u672C\u8F6E\u7ED3\u679C\u5DF2\u6C47\u603B \xB7 \u968F\u65F6\u53EF\u4EE5\u5F00\u59CB\u4E0B\u4E00\u6279\u9700\u6C42\u3002":"\u4EA7\u54C1\u89C4\u5212\u4E0E\u8C03\u5EA6\u4E2D\u67A2 \xB7 \u968F\u65F6\u5F85\u547D\u3002",gates:[],review:null,files:[],logTail:[],summary:"",effectiveCwd:"",projectRoot:"",attention:_t(),dependsOn:[],createdAt:null,startedAt:null,finishedAt:null,endedAt:null,batchId:"",failure_code:null,failure_duration_sec:null,failure_touched_files:!1,failure_detail:null}];r.forEach((x,w)=>{let k=x.latest,T=xn(x);c.push({id:x.root,title:`${ye(k.vendor)} \xB7 ${k.title}`,subtitle:Fe(k.executor),vendor:k.vendor,provider:Lt(k),model:k.model,orbState:Rt(k),tone:bn(k),pill:$t(k),col:1,row:w,jobId:k.id,status:k.status,gateStatus:dt(k.gateStatus),diffStat:k.diffStat,elapsedSec:k.elapsedSec,tokens:k.tokens,cacheHit:k.cacheHit,attemptCount:x.attemptCount,attempts:T,activity:Oi(k),note:"",gates:Ze(k),review:st(k),files:k.files,logTail:k.logTail.length?k.logTail.slice(-8):[],summary:k.summary,effectiveCwd:k.effectiveCwd,projectRoot:k.projectRoot,attention:Hi(k),dependsOn:k.dependsOn,createdAt:k.startedAt,startedAt:k.startedAt,finishedAt:k.finishedAt,endedAt:k.finishedAt,batchId:k.batchId||"",failure_code:k.failureCode,failure_duration_sec:k.failureDurationSec,failure_touched_files:k.failureTouchedFiles,failure_detail:k.failureDetail})});let g=r.map(x=>st(x.latest)),u=g.some(x=>x!==null),p="queued",b="\u5F85\u5BA1\u67E5",h="queued";if(u){let x=g.some(L=>L?.status==="rejected"),w=g.some(L=>L?.status==="pending"),k=g.every(L=>L===null||L.status==="approved");x?(p="fail",b="\u6253\u56DE",h="failed"):w?(p="verify",b="\u5BA1\u67E5\u4E2D",h="verifying"):k&&(p="pass",b="\u2713 \u5DF2\u901A\u8FC7",h="completed");let T=ta(r.map(L=>L.latest)),A=g.some(L=>L?.crossReviewed===!0);c.push({id:"review",title:A?"\u8DE8\u5F15\u64CE\u5BA1\u67E5":"\u5BA1\u67E5",subtitle:A?"\u72EC\u7ACB\u590D\u6838":"\u540C\u5F15\u64CE\u590D\u6838",vendor:T,provider:vn({vendor:T,modelProvider:"",model:""}),model:"",orbState:h,tone:p,pill:b,col:2,row:0,jobId:"",status:"review",gateStatus:"missing",diffStat:"",elapsedSec:0,tokens:0,cacheHit:null,attemptCount:1,attempts:[],activity:"",note:g.find(L=>L?.summary)?.summary||"\u72EC\u7ACB\u590D\u6838\u5B9E\u73B0\u6B63\u786E\u6027\u4E0E\u56DE\u5F52\u98CE\u9669\u3002",gates:[],review:null,files:[],logTail:[],summary:"",effectiveCwd:r[0]?.latest.effectiveCwd??"",projectRoot:r[0]?.latest.projectRoot??"",attention:_t(),dependsOn:r.map(L=>L.root),createdAt:null,startedAt:null,finishedAt:null,endedAt:null,batchId:"",failure_code:null,failure_duration_sec:null,failure_touched_files:!1,failure_detail:null})}let v=[],m=new Set,C=(x,w,k)=>{if(!x||!w||x===w)return;let T=`${x}\0${w}`;m.has(T)||(m.add(T),v.push({from:x,to:w,tone:k}))};for(let x of r){let w=c.find(T=>T.id===x.root);if(!w)continue;let k=[...new Set(x.latest.dependsOn.map(T=>i.get(T)??T).filter(T=>T!==w.id&&o.has(T)))];k.length===0&&C("brain",w.id,w.tone);for(let T of k){let A=c.find(L=>L.id===T);C(T,w.id,A?.tone==="fail"?"fail":w.tone)}u&&C(w.id,"review",p)}return{nodes:c,edges:v}}function sa(t){let e=new Map;for(let a of t){let s=e.get(a.col)??[];s.push(a),e.set(a.col,s)}let n=[],i=e.get(0)??[],r=e.get(1)??[],o=e.get(2)??[];for(let a of r){for(let s of i)n.push({from:s.id,to:a.id,tone:a.tone});for(let s of o)n.push({from:a.id,to:s.id,tone:s.tone})}return n}function Ii(t,e,n){return t==="pass"||t==="run"||t==="warn"||t==="fail"||t==="queued"||t==="verify"?t:e==="failed"?"fail":e==="completed"?"pass":e==="stalled"||e==="slow_warn"?"warn":e==="verifying"?"verify":e==="executing"||e==="thinking"?"run":n?bn(n):"queued"}function Pi(t,e){let n=Ti(d(t,"failure_code","failureCode"))??e?.failureCode??null;return n===null?{failure_code:null,failure_duration_sec:null,failure_touched_files:!1,failure_detail:null}:{failure_code:n,failure_duration_sec:y(d(t,"failure_duration_sec","failureDurationSec"))??e?.failureDurationSec??null,failure_touched_files:d(t,"failure_touched_files","failureTouchedFiles")===void 0?e?.failureTouchedFiles??!1:q(d(t,"failure_touched_files","failureTouchedFiles")),failure_detail:M(d(t,"failure_detail","failureDetail"))||e?.failureDetail||null}}function la(t,e,n){let i=M(d(t,"job_id","jobId","id"),e?.id);if(!i)return null;let r=Je(U(d(t,"orb_state","orbState","state"))),o=r??(e?Rt(e):"queued"),a=Ii(U(d(t,"tone")).toLowerCase(),r,e),s=M(d(t,"status","state"),e?.status,"unknown"),l=M(d(t,"diff_stat","diffStat"),e?.diffStat),c=e?.diffScope?.outside??[],g=Mt(d(t,"changed_files","changedFiles","files"),c,mn(t,l)),u=g.length?g:e?.files??[],p=y(d(t,"attempt_index","attemptIndex")),b=M(d(t,"model_provider","modelProvider","provider")),h=M(d(t,"resolved_model","model","model_name"),e?.model),v=De(M(d(t,"vendor","executor"),e?.executor));return{jobId:i,attemptIndex:p??n,status:s,tone:a,pill:M(d(t,"pill","status_label","statusLabel"),e?$t(e):""),orbState:o,vendor:v,provider:e?Lt(e):Li(b,h,M(d(t,"vendor","executor"))),model:h,elapsedSec:Math.max(0,y(d(t,"elapsed_sec","elapsedSec"))??e?.elapsedSec??0),startedAt:ke(d(t,"started_at","startedAt","created_at","createdAt"))??e?.startedAt??null,finishedAt:ke(d(t,"finished_at","finishedAt","ended_at","endedAt"))??e?.finishedAt??null,activity:M(d(t,"activity"),e?.activity),summary:M(d(t,"summary","summary_excerpt","summaryExcerpt"),e?.summary),gateStatus:dt(M(d(t,"gate_status","gateStatus"),e?.gateStatus)),diffStat:l,gates:e?Ze(e):[],review:e?st(e):null,files:u,logTail:(()=>{let m=Xe(d(t,"log_tail","logTail")).slice(-8);return m.length?m:e?.logTail.slice(-8)??[]})(),tokens:e?.tokens??Math.max(0,y(d(t,"tokens","total_tokens"))??0),cacheHit:e?.cacheHit??se(d(t,"cache_hit_rate","cacheHitRate")),...Pi(t,e)}}function da(t,e,n){let{chains:i,originalToRoot:r}=Ot(e),o=new Map(i.map(a=>[a.root,a]));return ne(t).map(a=>{let s=P(a),l=M(d(s,"id","node_id","key"));if(!l)return null;let c=M(d(s,"job_id","jobId")),g=l==="brain"||l==="review",u=l.startsWith("job:")?l.slice(4):l,p=g?void 0:e.find(z=>z.id===c)??e.find(z=>z.id===u),b=g?void 0:(p?o.get(r.get(p.id)??p.id):void 0)??o.get(l),h=b?.latest??p,v=b?.root??l,m=h?.id??c,C=U(d(s,"state","orb_state","orbState")),x=y(d(s,"col","column")),w=U(d(s,"kind")).toLowerCase(),k=x===0?0:x===1?1:x===2?2:w==="brain"||v==="brain"?0:w==="reviewer"?2:1,T=U(d(s,"tone")).toLowerCase(),A=Je(C),L=Ii(T,A,h),O=Mt(d(s,"changed_files","changedFiles","files"),h?.diffScope?.outside??[],mn(s,M(d(s,"diff_stat","diffStat"),h?.diffStat))),S=O.length?O:h?.files??[],$=v==="brain"||w==="brain"&&k===0,_=$&&n==="running",R=_?"queued":A??(h?Rt(h):"queued"),H=_?"queued":L,B=ne(d(s,"attempts")),F=B.length?B.map((z,j)=>{let D=P(z),ee=M(d(D,"job_id","jobId","id")),N=e.find(V=>V.id===ee)??void 0;return la(D,N,j)}).filter(z=>z!==null):xn(b),G=y(d(s,"attempt_count","attemptCount")),K=Math.max(1,F.length,G??0,b?.attemptCount??0);return{id:v,title:M(d(s,"title","name"),h?.title,"\u6267\u884C\u8282\u70B9"),subtitle:M(d(s,"subtitle","cap"),h?ye(h.vendor):M(d(s,"executor"),"")),vendor:De(M(d(s,"vendor"),d(s,"executor"),h?.executor)),provider:h?Lt(h):Li(M(d(s,"model_provider","modelProvider","provider")),M(d(s,"model"),d(s,"resolved_model")),M(d(s,"vendor"),d(s,"executor"))),model:M(d(s,"resolved_model","model","model_name"),h?.model),orbState:R,tone:H,pill:$?$i(n):M(d(s,"pill","status_label","statusLabel"),h?$t(h):""),col:k,row:y(d(s,"row"))??0,jobId:m,status:M(d(s,"status"),h?.status),gateStatus:dt(M(d(s,"gate_status","gateStatus"),h?.gateStatus)),diffStat:M(d(s,"diff_stat","diffStat"),h?.diffStat),elapsedSec:Math.max(0,y(d(s,"elapsed_sec","elapsedSec"))??h?.elapsedSec??0),tokens:h?.tokens??Math.max(0,y(d(s,"tokens","total_tokens"))??0),cacheHit:h?.cacheHit??se(d(s,"cache_hit_rate","cacheHitRate")),attemptCount:K,attempts:F,activity:_?"\u4EA7\u54C1\u89C4\u5212\u4E0E\u8C03\u5EA6\u4E2D\u67A2 \xB7 \u96F6 Token \u540E\u53F0\u7B49\u5F85\u6279\u6B21\u7ED3\u679C\u3002":M(d(s,"activity"),h?.activity),note:M(d(s,"note","detail"),""),gates:h?Ze(h):[],review:h?st(h):null,files:S,summary:M(d(s,"summary"),h?.summary,d(s,"summary_excerpt","summaryExcerpt")),logTail:(()=>{let z=Xe(d(s,"log_tail","logTail")).slice(-8);return z.length?z:h?.logTail.slice(-8)??[]})(),effectiveCwd:M(d(s,"effective_cwd","effectiveCwd","cwd"),h?.effectiveCwd),projectRoot:M(d(s,"project_root","projectRoot"),h?.projectRoot),attention:$?_t():d(s,"attention")!==void 0?xa(d(s,"attention")):Hi(h),dependsOn:(()=>{let z=ne(d(s,"depends_on","dependsOn","dependencies")).map(j=>typeof j=="string"?j:M(d(P(j),"job_id","jobId","id"))).filter(Boolean);return z.length?z:h?.dependsOn??[]})(),createdAt:ke(d(s,"created_at","createdAt"))??h?.startedAt??null,startedAt:ke(d(s,"started_at","startedAt"))??h?.startedAt??null,finishedAt:ke(d(s,"finished_at","finishedAt","ended_at","endedAt"))??h?.finishedAt??null,endedAt:ke(d(s,"ended_at","endedAt","finished_at","finishedAt"))??h?.finishedAt??null,batchId:M(d(s,"batch_id","batchId"),h?.batchId??""),...Pi(s,h)}}).filter(a=>a!==null)}function ca(t,e){let{chains:n,originalToRoot:i}=Ot(e),r=new Map(n.map(l=>[l.root,l])),o=new Map;for(let l of e){let c=i.get(l.id)??l.id;o.set(l.id,c),o.set(`job:${l.id}`,c)}let a=new Map;for(let l of t){let g=l.id==="brain"||l.id==="review"?l.id:o.get(l.jobId)??r.get(l.id)?.root??l.id;o.set(l.id,g);let u=a.get(g)??[];u.push(l),a.set(g,u)}let s=[];for(let[l,c]of a){let g=r.get(l),u=g?.latest.id,p=c.find(v=>v.jobId===u)??c[c.length-1],b=new Map;for(let v of c)for(let m of v.attempts)b.set(m.jobId,m);if(b.size===0)for(let v of xn(g))b.set(v.jobId,v);let h=[...b.values()].sort((v,m)=>v.attemptIndex!==m.attemptIndex?v.attemptIndex-m.attemptIndex:(v.startedAt??0)-(m.startedAt??0));s.push({...p,id:l,attemptCount:Math.max(1,p.attemptCount,h.length,c.length,g?.attemptCount??0),attempts:h})}return{nodes:s,alias:o}}var gn={system:"\u7CFB\u7EDF\u63D0\u793A",tools:"\u5185\u7F6E\u5DE5\u5177",mcp:"MCP & Skills",rules:"\u89C4\u5219\u4E0E\u8BB0\u5FC6",history:"\u5BF9\u8BDD\u5386\u53F2"},pa=["system","tools","mcp","rules","history"];function ga(t,e){let n=`${t} ${e}`.toLowerCase();return/system[_\s-]*prompt|系统提示|系统指令/.test(n)?"system":/system[_\s-]*tool|内置工具|工具定义/.test(n)?"tools":/mcp|skill|工具服务|技能/.test(n)?"mcp":/memor|rule|规则|记忆|memory[_\s-]*file/.test(n)?"rules":/message|history|conversation|对话|历史/.test(n)?"history":null}function ua(t){let e=new Map;for(let n of t){let i=e.get(n.key);i?(i.pct+=n.pct,i.tokens+=n.tokens):e.set(n.key,{...n})}return pa.map(n=>e.get(n)).filter(n=>n!==void 0)}function ha(t,e,n){let i=[];for(let o of ne(t.buckets)){let a=P(o),s=ga(U(d(a,"key")),U(d(a,"label")));if(!s)continue;let l=y(d(a,"tokens"))??0,c=Ae(d(a,"pct"))??(n>0?l/n*100:0);i.push({key:s,label:gn[s],pct:c,tokens:l})}let r=P(d(t,"segments","segs"));if(i.length===0&&Object.keys(r).length>0){let o={sys:"system",system:"system",tools:"tools",mcp:"mcp",rules:"rules",history:"history"};for(let[a,s]of Object.entries(r)){let l=o[a.toLowerCase()];if(!l)continue;let c=se(s)??0;i.push({key:l,label:gn[l],pct:c,tokens:Math.round(e*c/100)})}}return i.length===0&&e>0&&i.push({key:"history",label:gn.history,pct:n>0?e/n*100:0,tokens:e}),ua(i)}function fa(t){return ne(t.turns).map(e=>{let n=P(e);if(U(n.kind).toLowerCase()==="checkpoint")return{hit:0,gapSec:y(d(n,"gap_sec","gapSec")),newTokens:0,cold:!1,expected:!0,label:M(d(n,"label"),"\u538B\u7F29\u68C0\u67E5\u70B9")};let i=se(d(n,"cache_hit_rate","cacheHitRate","hit"));if(i===null)return null;let r=U(n.kind).toLowerCase(),o=y(d(n,"cache_read_tokens","cacheReadTokens"))??0,a=y(d(n,"input_tokens","inputTokens")),s=y(d(n,"total_prompt_tokens","totalPromptTokens"));return{hit:he(i,0,100),gapSec:y(d(n,"gap_sec","gapSec")),newTokens:Math.max(0,a??(s===null?0:s-o)),cold:q(d(n,"is_cold_start","isColdStart")),expected:r==="checkpoint"||q(d(n,"expected")),label:M(d(n,"label"),`\u7B2C ${y(d(n,"turn_number","turnNumber"))??0} \u8F6E`)}}).filter(e=>e!==null).slice(-12)}function ma(t){return t.filter(e=>e.cacheHit!==null&&e.turns>0).slice(0,12).reverse().map(e=>({hit:he(e.cacheHit??0,0,100),gapSec:null,newTokens:e.tokens,cold:!1,expected:!1,label:e.title}))}function ba(t){let e=0,n=0;for(let i of t)i.cacheHit===null||i.tokens<=0||(e+=i.cacheHit*i.tokens,n+=i.tokens);return n>0?e/n:null}function va(t){let e=y(d(t,"compact_at","compactAt","checkpoint_index"));if(e!==null)return e;let n=ne(t.turns).findIndex(i=>U(P(i).kind).toLowerCase()==="checkpoint");return n>=0&&ne(t.turns).length<=12?n:null}function _t(){return{active:!1,code:"",sourceJobId:"",resolved:!1,resolvedBy:"",resolvedByJobId:"",resolvedAt:null}}function xa(t){let e=P(t),n=M(d(e,"code","reason","kind"));return{active:q(d(e,"active","open","unresolved")),code:n,sourceJobId:M(d(e,"source_job_id","sourceJobId","job_id","jobId")),resolved:q(d(e,"resolved")),resolvedBy:M(d(e,"resolved_by","resolvedBy")),resolvedByJobId:M(d(e,"resolved_by_job_id","resolvedByJobId")),resolvedAt:y(d(e,"resolved_at","resolvedAt"))}}function Hi(t){if(!t)return _t();let e=we(t)||Se(t);return{active:e&&!He(t),code:e?t.loopHealth==="tripped"?"loop":"failed":"",sourceJobId:e?t.id:"",resolved:!1,resolvedBy:"",resolvedByJobId:"",resolvedAt:null}}function ka(t){let e=P(t);if(Object.keys(e).length===0)return null;let n=M(d(e,"key","id","kind")),i=M(d(e,"label","name","title"),n);return!n&&!i?null:{key:n||i,label:i||n,tokens:Math.max(0,y(d(e,"tokens","token_count","tokenCount"))??0),pct:he(Ae(d(e,"pct","percent"))??0,0,100),kind:M(d(e,"kind","type"),"bucket")}}function hn(t){let e=P(t),n=Math.max(0,y(d(e,"total_tokens","totalTokens"))??0),i=Math.max(0,y(d(e,"cached_tokens","cachedTokens"))??0),r=Math.max(0,y(d(e,"uncached_input_tokens","uncachedInputTokens"))??Math.max(0,n-i)),o=Math.max(0,y(d(e,"output_tokens","outputTokens"))??Math.max(0,n-i-r)),a=Math.max(0,y(d(e,"calls","call_count","callCount"))??0),s=se(d(e,"cache_hit_rate","cacheHitRate")),l=i+r;return{totalTokens:n||i+r+o,cachedTokens:i,uncachedInputTokens:r,outputTokens:o,cacheHitRate:s??(l>0?i/l*100:null),calls:a,hasData:q(d(e,"has_data","hasData"))||n>0||a>0}}function ya(t){let e=P(t),n=Math.max(0,y(d(e,"total_tokens","totalTokens"))??0),i=Math.max(0,y(d(e,"cached_tokens","cachedTokens"))??0),r=Math.max(0,y(d(e,"uncached_input_tokens","uncachedInputTokens"))??Math.max(0,n-i)),o=Math.max(0,y(d(e,"output_tokens","outputTokens"))??Math.max(0,n-i-r)),a=se(d(e,"cache_hit_rate","cacheHitRate")),s=i+r;return{totalTokens:n||i+r+o,cachedTokens:i,uncachedInputTokens:r,outputTokens:o,cacheHitRate:a??(s>0?i/s*100:null),jobCount:Math.max(0,y(d(e,"job_count","jobCount"))??0),toolCalls:Math.max(0,y(d(e,"tool_calls","toolCalls"))??0),hasData:q(d(e,"has_data","hasData"))||n>0}}function wa(){return{totalTokens:0,cachedTokens:0,uncachedInputTokens:0,outputTokens:0,cacheHitRate:null,calls:0,hasData:!1}}function Sa(t,e){let n=P(d(e,"env_overrides","envOverrides")),i=P(d(t,"env_overrides","envOverrides")),r=Object.keys(n).length>0?n:i,o=M(d(r,"delegation_granularity","delegationGranularity")),a=M(d(r,"default_executor","defaultExecutor")),s=M(d(r,"sidebar_title_status","sidebarTitleStatus"));return{...o?{delegationGranularity:o}:{},...a?{defaultExecutor:a}:{},...s?{sidebarTitleStatus:s}:{}}}function Ca(t,e){let n=P(d(t,"settings")),i=y(d(n,"context_warn_pct","contextWarnPct"))??e.warnPct,r=he(i>0&&i<=1?i*100:i,30,90),o=y(d(n,"context_critical_pct","contextCriticalPct"))??e.criticalPct,a=Et(r,o>0&&o<=1?o*100:o),s=y(d(n,"ttl_warning_minutes","ttlWarningMinutes"))??5,l=U(d(n,"language")).toLowerCase(),c=U(d(n,"theme")).toLowerCase();return{delegationGranularity:Mi(d(n,"delegation_granularity","delegationGranularity")??d(t,"delegation_granularity","delegationGranularity","granularity")),defaultExecutor:M(d(n,"default_executor","defaultExecutor"),d(t,"default_executor","defaultExecutor"),"dsh").toLowerCase(),contextWarnPct:Math.round(a.warn),contextCriticalPct:Math.round(a.critical),ttlWarningEnabled:n.ttl_warning_enabled===void 0?!0:q(d(n,"ttl_warning_enabled","ttlWarningEnabled")),ttlWarningMinutes:Math.round(he(s,1,30)),language:l==="zh"||l==="en"?l:"auto",theme:c==="light"||c==="dark"?c:"auto",developerToolsEnabled:n.developer_tools_enabled===void 0?q(d(t,"developer_tools_enabled","developerToolsEnabled")):q(d(n,"developer_tools_enabled","developerToolsEnabled")),sidebarTitleStatus:n.sidebar_title_status===void 0?q(d(t,"sidebar_title_status","sidebarTitleStatus"),!0):q(d(n,"sidebar_title_status","sidebarTitleStatus"),!0),envOverrides:Sa(t,n)}}var Ma=new Set(["idle","working","warning","error"]);function Ta(t,e){let n=P(d(t,"brain","brain_state","brainState")),i=U(d(n,"state")).toLowerCase(),r=Ma.has(i)?i:null,o=n.brain_active!==void 0?q(d(n,"brain_active","brainActive")):e.lifecycle==="running",a=Math.max(0,y(d(n,"active_subagents","activeSubagents"))??e.activeSubagents),s=o||a>0?"working":e.usedPct>=e.warnPct?"warning":"idle",l=o||a>0?"working":r??s,c=d(n,"cache_ttl_alert","cacheTtlAlert")===void 0?e.ttlRisk:q(d(n,"cache_ttl_alert","cacheTtlAlert")),g=P(d(n,"health_summary","healthSummary")),u={context_used_pct:y(d(g,"context_used_pct","contextUsedPct"))??e.usedPct,context_warn_pct:y(d(g,"context_warn_pct","contextWarnPct"))??e.warnPct,context_critical_pct:y(d(g,"context_critical_pct","contextCriticalPct"))??e.warnPct,cache_ttl_alert:c,cache_ttl_warning_enabled:d(g,"cache_ttl_warning_enabled","cacheTtlWarningEnabled")===void 0?!0:q(d(g,"cache_ttl_warning_enabled","cacheTtlWarningEnabled")),active_subagents:y(d(g,"active_subagents","activeSubagents"))??a,attention_open_count:y(d(g,"attention_open_count","attentionOpenCount"))??e.attentionOpenCount,pending_completions_count:y(d(g,"pending_completions_count","pendingCompletionsCount"))??e.pendingCount};return{state:l,brain_active:o,brainActive:o,active_subagents:a,activeSubagents:a,source:M(d(n,"source"),o?"brain_active":a>0?"subagents":"idle"),reason:M(d(n,"reason"))||null,cache_ttl_alert:c,health_summary:u}}function _a(t,e){let n=e||"dsh";return ne(t).map(i=>{let r=P(i),o=M(d(r,"name","executor","id")).toLowerCase();return o?{name:o,available:q(d(r,"available","ok","found")),path:M(d(r,"path","bin","binary")),version:M(d(r,"version","ver")),isDefault:q(d(r,"is_default","isDefault","default"))||o===n&&!ne(t).some(a=>q(d(P(a),"is_default","isDefault","default")))}:null}).filter(i=>i!==null)}function Ea(t,e,n){let i=P(t),r=P(d(i,"settings")),o=Math.max(1,y(d(i,"window_limit","windowLimit","context_window","contextWindow"))??512e3),a=Math.max(0,y(d(i,"total_tokens","totalTokens","total_used_tokens","totalUsedTokens","used_tokens","usedTokens","tokens"))??0),s=Ae(d(i,"used_pct","usedPct"))??he(a/o*100,0,100),l=Math.max(1,y(d(i,"warn_tokens","warnTokens","warn_line","warnLine","compact_warn_tokens","compactWarnTokens"))??y(d(r,"compact_warn_tokens","compactWarnTokens"))??15e4),c=he(Ae(d(i,"autocompact_buffer_pct","autocompactBufferPct","reserve_pct","reservePct"))??5,0,40),g=P(d(i,"turn_summary","turnSummary")),u=se(d(i,"cache_hit_rate","cacheHitRate"))??se(d(g,"latest_cache_hit_rate","latestCacheHitRate"))??ba(n),p=fa({...i,turns:d(i,"turns","recent_turns","recentTurns")}),b=p.length===0?ma(n):[],h=p.length>0?p:b,v=y(d(i,"idle_sec","idleSec")),m=q(d(i,"is_latest_cold_start","isLatestColdStart")),C=q(d(i,"ttl_risk","ttlRisk","cache_ttl_risk","cacheTtlRisk"))||q(d(e,"ttl_risk","ttlRisk")),x=y(d(i,"ttl_remaining_sec","ttlRemainingSec","ttl_left_sec","ttlLeftSec","ttl_left","ttlLeft")),w=C&&v!==null?Math.max(0,300-v):0,k=x??w,T=q(d(i,"cache_drop","cacheDrop"))||q(d(g,"latest_is_cold_start","latestIsColdStart"))&&q(d(i,"unexpected_drop","unexpectedDrop")),A=ne(i.buckets).length>0||Object.keys(P(d(i,"segments","segs"))).length>0,L=ne(i.buckets).map(ka).filter(z=>z!==null),O=y(d(i,"warn_pct","warnPct","context_warn_pct","contextWarnPct")),S=y(d(i,"critical_pct","criticalPct","context_critical_pct","contextCriticalPct")),$=Et(he(Ae(O)??60,Si,Ci),Ae(S)??80),_=$.warn,R=$.critical,H=i.ttl_warning_enabled===void 0?!0:q(d(i,"ttl_warning_enabled","ttlWarningEnabled")),B=Math.max(60,y(d(i,"ttl_window_sec","ttlWindowSec"))??300),F=Math.max(0,y(d(i,"ttl_remaining_sec","ttlRemainingSec"))??Math.max(0,B-(v??0))),G=hn(d(i,"main_session_usage","mainSessionUsage","session_usage","sessionUsage")),K=hn(d(i,"session_usage","sessionUsage"));return{conversationId:M(d(i,"conversation_id","conversationId")),hasData:a>0||A||p.length>0||n.length>0,tokens:a,windowLimit:o,usedPct:s,warnLine:l,reservePct:c,cacheHit:u,cacheDrop:T,latestColdStart:m,ttlRisk:C,ttlLeftSec:k,idleSec:v,segments:ha(i,a,o),turns:h,turnSource:p.length>0?"session":b.length>0?"executors":"none",compactAt:h===p?va(i):null,compactionCount:Math.max(0,y(d(i,"compaction_count","compactionCount"))??0),settings:r,totalUsedTokens:Math.max(0,y(d(i,"total_used_tokens","totalUsedTokens"))??a),buckets:L,turnSummary:g,ttlWarningEnabled:H,ttlWindowSec:B,ttlRemainingSec:F,warnPct:_,criticalPct:R,activeProjectRoot:M(d(i,"active_project_root","activeProjectRoot")),sessionUsage:K.hasData?K:G,mainSessionUsage:G}}function Ra(t,e,n){let i=P(d(t,"ledger","savings_ledger","savingsLedger")),r=P(d(t,"context")),o=y(d(i,"local_tokens","localTokens","executor_tokens","executorTokens"))??y(d(r,"local_tokens","localTokens"))??e.reduce((v,m)=>v+m.tokens,0),a=y(d(i,"local_turns","localTurns","executor_turns","executorTurns"))??y(d(r,"local_turns","localTurns"))??e.reduce((v,m)=>v+m.turns,0),s=e.map(v=>v.cost).filter(v=>v!==null),l=y(d(i,"local_cost_usd","localCostUsd","executor_cost_usd","executorCostUsd"))??y(d(r,"local_cost_usd","localCostUsd"))??(s.length?s.reduce((v,m)=>v+m,0):null),c=y(d(i,"brain_tokens","brainTokens","antigravity_tokens","antigravityTokens"))??y(d(r,"brain_tokens","brainTokens"))??y(d(t,"brain_tokens","brainTokens"))??(n.hasData?n.tokens:null),g=y(d(i,"brain_turns","brainTurns","antigravity_turns","antigravityTurns"))??y(d(r,"brain_turns","brainTurns"))??y(d(P(r.turn_summary),"all_turns","allTurns"))??null,u=se(d(i,"offload_pct","offloadPct"))??se(d(r,"offload_pct","offloadPct"))??null,p=y(d(i,"saved_tokens_estimate","savedTokensEstimate","saved_tokens","savedTokens"))??y(d(r,"saved_tokens_estimate","savedTokensEstimate","saved_tokens","savedTokens"))??null,h=M(d(i,"saved_note","savedNote","callout"));return h||(c!==null&&o>0&&c+o>0?h=`\u672C\u5730\u6267\u884C\u5668\u5DF2\u627F\u63A5 ${Math.round(o/(c+o)*100)}% \u6267\u884C\u671F\u8BFB\u5199\u4E0A\u4E0B\u6587\uFF0C\u4E3B\u4F1A\u8BDD\u4EC5\u4FDD\u7559\u51B3\u7B56\u4E0E\u9A8C\u6536\u3002`:h="\u672C\u5730\u6267\u884C\u5668\u5728\u9694\u79BB\u73AF\u5883\u4E2D\u5B8C\u6210\u8BFB\u5199\u4E0E\u6D4B\u8BD5\uFF0C\u4E3B\u4F1A\u8BDD\u53EA\u63A5\u6536\u9A8C\u6536\u7ED3\u8BBA\u3002"),{brainTokens:c,brainTurns:g,localTokens:o,localTurns:a,localCost:l,offloadPct:u,savedTokens:p,savedNote:h}}function Ct(t){let e=P(t);return{tokens:Math.max(0,y(d(e,"tok","tokens","total_tokens","totalTokens"))??0),cost:y(d(e,"cost","cost_usd","costUsd","local_cost_usd","localCostUsd")),inputTokens:y(d(e,"input_tokens","inputTokens"))??void 0,outputTokens:y(d(e,"output_tokens","outputTokens"))??void 0,cacheHitRate:se(d(e,"cache_hit_rate","cacheHitRate")),coldStartCount:y(d(e,"cold_start_count","coldStartCount"))??void 0,localTokens:y(d(e,"local_tokens","localTokens"))??void 0,localCost:y(d(e,"local_cost_usd","localCostUsd"))??void 0,totalJobs:y(d(e,"total_jobs","totalJobs"))??void 0}}function La(t,e,n){let i=P(d(t,"usage","usage_windows","usageWindows"))||P(d(e,"usage")),r=Ct(d(i,"5h","five_hour","fiveHour")),o=Ct(d(i,"reset","since_reset","sinceReset")),a=Ct(d(e,"usage_5h","usage5h")),s=Ct(d(e,"usage_since_reset","usageSinceReset")),l=n.reduce((b,h)=>b+h.tokens,0),c=n.map(b=>b.cost).filter(b=>b!==null),g=c.length?c.reduce((b,h)=>b+h,0):null,u=d(e,"usage_5h","usage5h")!==void 0,p=d(e,"usage_since_reset","usageSinceReset")!==void 0;return{fiveHour:u?a:r.tokens||r.cost!==null?r:{tokens:l,cost:g},sinceReset:p?s:o.tokens||o.cost!==null?o:{tokens:l,cost:g}}}function $a(t,e,n){let i=n.filter(a=>a.col===1),r=e.find(a=>a.loopHealth==="tripped")??e.find(we)??e.find(Ie)??e.find(Pe)??e.find(Ge)??e[0],o=r?`${ye(r.vendor)} \xB7 ${r.title}`:"";if(t==="tripped")return{text:`\u25B2 ${Math.max(1,e.filter(s=>s.loopHealth==="tripped"||we(s)||Se(s)).length)} \u5F02\u5E38\u7194\u65AD${o?` \xB7 ${r?.title??""}`:""}`,tip:`${o} \u5DF2\u505C\u6B62\uFF0C\u9A8C\u6536\u9879\u672A\u901A\u8FC7\u3002\u53EF\u4EE5\u67E5\u770B\u65E5\u5FD7\u5C3E\uFF0C\u6216\u8BA9\u5927\u8111\u63A5\u7BA1\u4FEE\u590D\u3002`};if(t==="warn"){let a=e.filter(Ie);if(a.length>0){let u=a[0],p=fn(u.idleSec);return{text:`\u25B2 ${a.length} \u5361\u987F ${p}${u?` \xB7 ${u.title}`:""}`,tip:`${ye(u.vendor)} \xB7 ${u.title} \u5DF2 ${p} \u6CA1\u6709\u65B0\u7684\u8F93\u51FA\uFF0C\u5EFA\u8BAE\u67E5\u770B\u65E5\u5FD7\u5C3E\u3002`}}let s=e.filter(Pe);if(s.length>0){let u=s[0];return{text:`\u25B2 ${s.length} \u5FAA\u73AF\u544A\u8B66${u?` \xB7 ${u.title}`:""}`,tip:`${ye(u.vendor)} \xB7 ${u.title} \u8FDE\u7EED\u591A\u8F6E\u62A5\u9519\u6216\u5DF2\u5230\u8F6E\u6B21\u4E0A\u9650\uFF0C\u5EFA\u8BAE\u67E5\u770B\u65E5\u5FD7\u5C3E\u540E\u63A5\u7BA1\u3002`}}let l=e.filter(Ge),c=Math.max(1,l.length),g=l[0]??r;return{text:`\u25B2 ${c} \u9879\u95E8\u7981\u63D0\u9192${g?` \xB7 ${g.title}`:""}`,tip:g?`\u95E8\u7981\u63D0\u9192\uFF1A${lt(g)}\u3002\u53EF\u67E5\u770B\u65E5\u5FD7\u5C3E\u6216\u8BA9\u5927\u8111\u63A5\u7BA1\u4FEE\u590D\u3002`:"\u6709\u9A8C\u6536\u9879\u9700\u8981\u5173\u6CE8\u3002"}}if(t==="running"){let a=e.filter(Ee).length||i.length;return{text:`\u63A8\u8FDB\u4E2D \xB7 ${a} \u9879\u8FD0\u884C\u4E2D`,tip:`\u6B63\u5728\u6267\u884C ${a} \u4E2A\u8282\u70B9\uFF1B\u5B8C\u6210\u540E\u4F1A\u81EA\u52A8\u6C47\u603B\u95E8\u7981\u4E0E\u5BA1\u67E5\u7ED3\u679C\u3002`}}return t==="done"?{text:`\u4E00\u5207\u6B63\u5E38 \xB7 \u5DF2\u5B8C\u6210 ${e.filter(He).length||i.length} \u9879`,tip:"\u5168\u90E8\u8282\u70B9\u5B8C\u6210\u5E76\u901A\u8FC7\u9A8C\u6536\uFF0C\u7ED3\u679C\u5DF2\u4EA4\u56DE\u5927\u8111\u6C47\u603B\u3002"}:{text:"\u5F85\u547D \xB7 \u5C31\u7EEA\u8C03\u5EA6",tip:"\u63D0\u51FA\u9700\u6C42\u540E\u4F1A\u6309\u5F53\u524D\u7C92\u5EA6\u81EA\u52A8\u62C6\u89E3\u5E76\u6D3E\u53D1\u6267\u884C\u5668\u3002"}}function wi(t,e){let n=Ri(t),i=n;if(e&&e.length>0){let l=new Map(t.map(g=>[g.id,g])),c=g=>{let u=Ai(g,l);return e.find(p=>p.id===u||p.jobId===g.id)};i=n.filter(g=>c(g)?.attention.active!==!1)}let r=i.find(l=>l.loopHealth==="tripped")??i.find(we)??i.find(Se);if(r){let l=r.loopHealth==="tripped"?"\u8FDE\u7EED\u591A\u8F6E\u6CA1\u6709\u8FDB\u5C55\uFF0C\u5DF2\u505C\u6B62\u6267\u884C":Se(r)?`\u9A8C\u6536\u672A\u901A\u8FC7\uFF1A${lt(r)}`:"\u6267\u884C\u5931\u8D25\u6216\u9A8C\u6536\u672A\u901A\u8FC7";return{jobId:r.id,danger:!0,title:r.title,text:`${ye(r.vendor)}\uFF08${r.title}\uFF09${l}\uFF1B\u53EF\u4EE5\u67E5\u770B\u65E5\u5FD7\u5C3E\uFF0C\u6216\u8BA9\u5927\u8111\u63A5\u7BA1\u4FEE\u590D\u3002`}}let o=i.find(Ie);if(o)return{jobId:o.id,danger:!1,title:o.title,text:`${ye(o.vendor)}\uFF08${o.title}\uFF09\u5DF2 ${fn(o.idleSec)} \u6CA1\u6709\u65B0\u7684\u8F93\u51FA\uFF0C\u5EFA\u8BAE\u67E5\u770B\u65E5\u5FD7\u5C3E\u786E\u8BA4\u662F\u5426\u5361\u4F4F\u3002`};let a=i.find(Pe);if(a)return{jobId:a.id,danger:!1,title:a.title,text:`${ye(a.vendor)}\uFF08${a.title}\uFF09\u8FDE\u7EED\u591A\u8F6E\u62A5\u9519\u6216\u5DF2\u5230\u8F6E\u6B21\u4E0A\u9650\uFF0C\u5EFA\u8BAE\u67E5\u770B\u65E5\u5FD7\u5C3E\u540E\u63A5\u7BA1\u3002`};let s=i.find(Ge);return s?{jobId:s.id,danger:!1,title:s.title,text:`${ye(s.vendor)}\uFF08${s.title}\uFF09\u95E8\u7981\u63D0\u9192\uFF1A${lt(s)}\u3002`}:null}function Oa(t,e,n){let i=P(d(t,"hotspot")),r=M(d(i,"job_id","jobId"));if(!r)return wi(e,n);let o=n?.find(l=>l.id===r||l.jobId===r);if(o&&o.attention.resolved&&!o.attention.active)return wi(e,n);let a=M(d(i,"title"),e.find(l=>l.id===r)?.title,r),s=U(d(i,"severity")).toLowerCase();return{jobId:r,danger:s==="critical"||s==="danger",title:a,text:M(d(i,"message","text","detail"))}}function Aa(t,e){let n=e.filter(o=>o.col===1);if(n.length===0)return"\u672C\u8F6E\u6682\u65E0\u6D3B\u8DC3\u8282\u70B9 \xB7 \u968F\u65F6\u5F85\u547D";let i=n.filter(o=>o.tone==="pass").length,r=n.filter(o=>ia.has(o.tone)).length;return t==="done"?`\u672C\u8F6E ${n.length} \u4E2A\u8282\u70B9 \xB7 \u5168\u90E8\u9A8C\u6536\u901A\u8FC7`:t==="tripped"?`\u672C\u8F6E ${n.length} \u4E2A\u8282\u70B9 \xB7 ${n.length-i} \u4E2A\u9700\u8981\u5904\u7406`:`\u672C\u8F6E\u8FDB\u5EA6\uFF1A${i}/${n.length} \u5DF2\u901A\u8FC7${r?` \xB7 ${r} \u5E76\u884C\u4E2D`:""}`}function Ia(t,e){let n=P(d(t,"session")),i=M(d(n,"conversation_id","conversationId"),e.conversationId),r=M(d(n,"title"),d(P(d(t,"context")),"title")),o=U(d(n,"source")).toLowerCase(),a=o==="explicit"||o==="host"||o==="hook_active"||o==="monitor"||o==="bound"||o==="unbound"?o:"none",s=q(d(n,"unbound"))||a==="unbound",l=ne(d(n,"recent_sessions","recentSessions")).map(c=>{let g=P(c),u=M(d(g,"conversation_id","conversationId","id"));return u?{conversationId:u,title:M(d(g,"title"),u.slice(0,8)),updatedAt:ke(d(g,"updated_at","updatedAt"))??0,jobCount:Math.max(0,y(d(g,"job_count","jobCount"))??0),active:q(d(g,"active")),projectRoot:M(d(g,"project_root","projectRoot")),projectName:M(d(g,"project_name","projectName"))}:null}).filter(c=>c!==null).slice(0,10);return{conversationId:s?"":i,title:s?"":r,scoped:n.scoped===!0,source:a,pinned:!s&&(q(d(n,"pinned"))||a==="explicit"||a==="host"),unbound:s,openedAt:s?ke(d(n,"opened_at","openedAt")):null,recentSessions:l}}function Pa(t){return ne(d(t,"pending_completions","pendingCompletions")).map(e=>{let n=P(e),i=M(d(n,"job_id","jobId","id"));return i?{id:M(d(n,"id"),i),jobId:i,title:M(d(n,"task_title","taskTitle","title"),"\u5DF2\u5B8C\u6210\u4EFB\u52A1"),executor:M(d(n,"executor","agent")),completedAt:y(d(n,"completed_at","completedAt","finished_at","finishedAt")),wakeDeferredAt:y(d(n,"wake_deferred_at","wakeDeferredAt"))}:null}).filter(e=>e!==null)}function un(t){let e=P(t);return{tasks:Math.max(0,y(d(e,"tasks","count"))??0),tokens:Math.max(0,y(d(e,"tokens","tok"))??0),tokenShare:se(d(e,"token_share","tokenShare","share"))??0}}function Ha(t,e,n){let i=0,r=0,o=0,a=0,s=0,l=0,c=0,g=0,u=0,p={dsh:{tasks:0,tokens:0,tokenShare:0},claude:{tasks:0,tokens:0,tokenShare:0},codex:{tasks:0,tokens:0,tokenShare:0}};for(let h of t)He(h)?i+=1:Ee(h)?r+=1:(we(h)||Se(h))&&(o+=1),a+=h.tokens,s+=h.cachedTokens,l+=h.inputTokens,c+=h.toolCalls,g+=Math.round(h.elapsedSec*1e3),u+=h.netNewInput,(h.executor==="dsh"||h.executor==="claude"||h.executor==="codex")&&(p[h.executor].tasks+=1,p[h.executor].tokens+=h.tokens);for(let h of Object.keys(p))p[h].tokenShare=a>0?Math.round(p[h].tokens/a*1e3)/10:0;let b=a+e.tokens;return{tasksTotal:t.length,tasksCompleted:i,tasksRunning:r,tasksFailed:o,subagentTokensTotal:a,subagentCachedTokens:s,subagentCacheHitRate:l>0?Math.round(s/l*1e4)/100:0,subagentToolCalls:c,subagentWallMs:g,byExecutor:p,brainContextTokens:e.tokens,brainContextLimit:e.windowLimit,brainUsedPct:e.usedPct,offloadRatio:b>0?Math.round(a/b*1e3)/10:0,offloadRatioBasis:"\u5B50\u4EE3\u7406\u603B token / (\u5B50\u4EE3\u7406\u603B token + \u5F53\u524D\u4F1A\u8BDD\u4E3B\u8111\u4E0A\u4E0B\u6587 token)\uFF0C\u5355\u4F4D\u767E\u5206\u6BD4\u3002",estimatedBrainTokensSaved:u,estimatedBrainTokensSavedBasis:"\u4FDD\u5B88\u4E0B\u9650\uFF1A\u5B50\u4EE3\u7406\u9065\u6D4B\u4E2D\u7684\u51C0\u65B0\u589E\u8F93\u5165 token \u5408\u8BA1\uFF08\u4E0D\u542B\u8F93\u51FA\u4E0E\u4E3B\u8111\u91CD\u653E\u6210\u672C\uFF09\u3002",pendingCompletionsCount:n,comparison:{main:e.mainSessionUsage.hasData?{...e.mainSessionUsage}:wa(),subagents:{totalTokens:a,cachedTokens:s,uncachedInputTokens:Math.max(0,l-s),outputTokens:Math.max(0,a-l),cacheHitRate:l>0?Math.round(s/l*1e4)/100:null,jobCount:t.length,toolCalls:c,hasData:t.length>0&&a>0}}}}function Na(t,e,n,i){let r=Ha(e,n,i),o=P(d(t,"session_scorecard","sessionScorecard","scorecard"));if(Object.keys(o).length===0)return r;let a=P(d(o,"by_executor","byExecutor"));return{tasksTotal:Math.max(0,y(d(o,"tasks_total","tasksTotal"))??r.tasksTotal),tasksCompleted:Math.max(0,y(d(o,"tasks_completed","tasksCompleted"))??r.tasksCompleted),tasksRunning:Math.max(0,y(d(o,"tasks_running","tasksRunning"))??r.tasksRunning),tasksFailed:Math.max(0,y(d(o,"tasks_failed","tasksFailed"))??r.tasksFailed),subagentTokensTotal:y(d(o,"subagent_tokens_total","subagentTokensTotal"))??r.subagentTokensTotal,subagentCachedTokens:y(d(o,"subagent_cached_tokens","subagentCachedTokens"))??r.subagentCachedTokens,subagentCacheHitRate:se(d(o,"subagent_cache_hit_rate","subagentCacheHitRate"))??r.subagentCacheHitRate,subagentToolCalls:y(d(o,"subagent_tool_calls","subagentToolCalls"))??r.subagentToolCalls,subagentWallMs:y(d(o,"subagent_wall_ms","subagentWallMs"))??r.subagentWallMs,byExecutor:{dsh:Object.keys(P(d(a,"dsh"))).length?un(d(a,"dsh")):r.byExecutor.dsh,claude:Object.keys(P(d(a,"claude"))).length?un(d(a,"claude")):r.byExecutor.claude,codex:Object.keys(P(d(a,"codex"))).length?un(d(a,"codex")):r.byExecutor.codex},brainContextTokens:y(d(o,"brain_context_tokens","brainContextTokens"))??r.brainContextTokens,brainContextLimit:y(d(o,"brain_context_limit","brainContextLimit"))??r.brainContextLimit,brainUsedPct:Ae(d(o,"brain_used_pct","brainUsedPct"))??r.brainUsedPct,offloadRatio:Ae(d(o,"offload_ratio","offloadRatio"))??r.offloadRatio,offloadRatioBasis:M(d(o,"offload_ratio_basis","offloadRatioBasis"))||r.offloadRatioBasis,estimatedBrainTokensSaved:y(d(o,"estimated_brain_tokens_saved","estimatedBrainTokensSaved"))??r.estimatedBrainTokensSaved,estimatedBrainTokensSavedBasis:M(d(o,"estimated_brain_tokens_saved_basis","estimatedBrainTokensSavedBasis"))||r.estimatedBrainTokensSavedBasis,pendingCompletionsCount:y(d(o,"pending_completions_count","pendingCompletionsCount"))??i,comparison:(()=>{let s=P(d(o,"comparison"));return Object.keys(s).length===0?r.comparison:{main:Object.keys(P(d(s,"main"))).length?hn(d(s,"main")):r.comparison.main,subagents:Object.keys(P(d(s,"subagents"))).length?ya(d(s,"subagents")):r.comparison.subagents}})()}}function kn(t){let e=P(t),n=P(d(e,"dashboard_state","dashboardState","dashboard","state","data")),i=Object.keys(n).length?{...n,...e}:e,r=ne(d(i,"jobs","tasks","workers")).map(Qo).filter(N=>N!==null),o=M(d(i,"focus_batch_id","focusBatchId"),d(P(d(i,"topology")),"batch_id","batchId"));for(let N of r)N.batchId||(N.batchId=o);let a=P(d(i,"priority_state","priorityState")),l=pn(d(i,"priority_state","priorityState"))??pn(d(a,"lifecycle","state","tone","level"))??pn(d(i,"lifecycle","status"))??na(r),c=P(d(i,"topology","topology_state","topologyState")),g=da(c.nodes,r,l),u=ca(g,r),p=u.nodes,b=aa(r,l),h=p.length>0?p:b.nodes,v=ne(c.edges),m;if(v.length){let N=new Set;m=[];for(let V of v){let Y=P(V),X=M(d(Y,"from","source","source_id","sourceId")),re=M(d(Y,"to","target","target_id","targetId"));if(!X||!re)continue;let oe=u.alias.get(X)??X,ie=u.alias.get(re)??re;if(oe===ie)continue;let me=`${oe}\0${ie}`;if(N.has(me))continue;N.add(me);let W=U(d(Y,"tone","state")).toLowerCase(),pe=W==="pass"||W==="run"||W==="warn"||W==="fail"||W==="queued"||W==="verify"?W:h.find(le=>le.id===ie)?.tone??"queued";m.push({from:oe,to:ie,tone:pe})}}else p.length>0?m=sa(h):m=b.edges;let C=d(i,"pulse","priority_pulse","priorityPulse"),x=P(C),w=$a(l,r,h),k=w.text,T=w.tip,A=P(d(i,"context","context_breakdown","contextBreakdown")),L=Ea(A,i,r),O=Ra(i,r,L),S=Ia(i,L),$=Pa(i),_=Math.max(0,y(d(i,"pending_completions_count","pendingCompletionsCount"))??$.length),R=Na(i,r,L,_),H=Ca(i,L),B=Ta(i,{lifecycle:l,activeSubagents:h.filter(N=>N.id!=="brain"&&N.tone==="run").length,usedPct:L.usedPct,warnPct:L.warnPct,ttlRisk:L.ttlRisk,pendingCount:_,attentionOpenCount:Math.max(y(d(i,"attention_open_count","attentionOpenCount"))??0,h.filter(N=>N.attention.active).length)}),F=_a(d(i,"executors"),M(d(i,"default_executor","defaultExecutor"),H.defaultExecutor)),G=y(d(i,"attention_open_count","attentionOpenCount"))??h.filter(N=>N.attention.active).length,K=P(d(i,"active_project","activeProject","project")),z=M(d(K,"project_name","projectName"),d(i,"project_name","projectName"))||"\u5F53\u524D\u9879\u76EE",j=P(d(i,"capabilities")),D=Object.keys(j).length>0,ee={dsh:D?q(d(j,"dsh")):!0,claude:D?q(d(j,"claude")):!0,codex:D?q(d(j,"codex")):!0,agentapi:D?q(d(j,"agentapi")):!0};return{lifecycle:l,pulseText:k,pulseTip:T,granularity:Mi(d(i,"delegation_granularity","delegationGranularity","granularity")),projectName:z,progress:M(d(i,"progress"),Aa(l,h)),capabilities:ee,nodes:h,edges:m,hotspot:Oa(x,r,h),context:L,ledger:O,usage:La(i,A,r),degraded:q(d(i,"degraded","offline")),session:S,pendingCompletions:$,pendingCompletionsCount:_,scorecard:R,brain:B,settings:H,executors:F,attentionOpenCount:Math.max(0,G),projectRoot:M(d(i,"project_root","projectRoot"),L.activeProjectRoot)}}var ql=_i.map(t=>({key:t.key,label:t.label}));function za(t){let e=Math.max(0,t?.main.totalTokens??0),n=Math.max(0,t?.subagents.totalTokens??0);return Math.max(e,n,1)}function yn(t,e){return!Number.isFinite(t)||t<=0||e<=0?0:Math.min(100,Math.max(0,t/e*100))}function Ni(t,e){let n=Math.max(0,t?.totalTokens??0),i=Math.min(n,Math.max(0,t?.cachedTokens??0)),r=Math.max(0,n-i);return{totalPct:yn(n,Math.max(1,e)),cachedSharePct:yn(i,n),netSharePct:yn(r,n),visible:n>0,cachedTokens:i,netTokens:r}}function Fa(t){if(!Number.isFinite(t)||t<=0)return"0";if(t>=1e6){let e=t/1e6;return`${e.toFixed(e>=10?0:1).replace(/\.0$/,"")}M`}if(t>=1e3){let e=t/1e3;return`${e.toFixed(e>=100?0:1).replace(/\.0$/,"")}k`}return String(Math.round(t))}function Ba(t){return t==null||!Number.isFinite(t)?f("scorecard.cacheHitNone"):f("scorecard.cacheHit",{pct:Math.round(t)})}function At(t,e,n){let i=Math.max(0,Math.round(t));return i===1?f(e):f(n,{n:Gn(i)})}function Da(t){return f("scorecard.meta",{subagents:At(t.jobCount,"scorecard.oneSubagent","scorecard.subagentCount"),tools:At(t.toolCalls,"scorecard.oneTool","scorecard.tools")})}function Ga(t,e){let n=At(t.calls,"scorecard.oneTurn","scorecard.turns");if(e.jobCount<=0)return f("scorecard.brainMetaNoSubagents",{turns:n});let i=At(e.jobCount,"scorecard.delegatedOne","scorecard.delegated");return f("scorecard.brainMeta",{turns:n,delegated:i})}function ja(t){let e=t.visible?t.totalPct:0,n=t.visible?`<span class="gi-dual-cached" style="width:${t.cachedSharePct.toFixed(3)}%"></span><span class="gi-dual-net" style="width:${t.netSharePct.toFixed(3)}%"></span>`:"";return`<span class="gi-dual-track" aria-hidden="true"><span class="gi-dual-bar${t.visible?"":" is-empty"}" role="img" style="width:${e.toFixed(3)}%">${n}</span></span>`}function zi(t,e,n,i,r){return`<div class="gi-dual-row is-${t}" data-score-row="${t}" title="${f("scorecard.tip")}">
    <div class="gi-dual-head">
      <span class="gi-dual-identity">
        <span class="gi-dual-label">${f(t==="brain"?"scorecard.brain":"scorecard.subagents")}</span>
        <span class="gi-dual-value mono">${Fa(e)}</span>
      </span>
      <span class="gi-dual-cache mono">${Ba(n)}</span>
    </div>
    ${ja(i)}
    ${r?`<div class="gi-dual-meta mono">${r}</div>`:""}
  </div>`}function Fi(t){let e=za(t),n=Ni(t.main,e),i=Ni(t.subagents,e);return t.main.hasData||t.subagents.hasData||t.main.totalTokens>0||t.subagents.totalTokens>0?`<section class="gi-dual-scorecard" data-page-scorecard aria-label="${f("scorecard.label")}" data-scale-max="${e}">
    ${zi("brain",t.main.totalTokens,t.main.cacheHitRate,n,Ga(t.main,t.subagents))}
    ${zi("subagents",t.subagents.totalTokens,t.subagents.cacheHitRate,i,Da(t.subagents))}
  </section>`:`<section class="gi-dual-scorecard is-empty" data-page-scorecard aria-label="${f("scorecard.label")}">
      <span class="gi-dual-empty">${f("scorecard.empty")}</span>
    </section>`}function Bi(){let t={totalTokens:0,cachedTokens:0,uncachedInputTokens:0,outputTokens:0,cacheHitRate:null,calls:0,hasData:!1};return{tasksTotal:0,tasksCompleted:0,tasksRunning:0,tasksFailed:0,subagentTokensTotal:0,subagentCachedTokens:0,subagentCacheHitRate:0,subagentToolCalls:0,subagentWallMs:0,byExecutor:{dsh:{tasks:0,tokens:0,tokenShare:0},claude:{tasks:0,tokens:0,tokenShare:0},codex:{tasks:0,tokens:0,tokenShare:0}},brainContextTokens:0,brainContextLimit:512e3,brainUsedPct:0,offloadRatio:0,offloadRatioBasis:"",estimatedBrainTokensSaved:0,estimatedBrainTokensSavedBasis:"",pendingCompletionsCount:0,comparison:{main:{...t},subagents:{...t,jobCount:0,toolCalls:0}}}}function qa(t){if(t==null||!Number.isFinite(t)||t<0)return"";let e=Math.max(0,Math.round(t));if(e>=3600){let n=Math.floor(e/3600),i=Math.floor(e%3600/60);return f("failure.duration.hour",{h:n,m:i})}return e>=60?f("failure.duration.min",{n:Math.floor(e/60)}):f("failure.duration.sec",{n:e})}var Wa={timed_out:"failure.timedOut",idle_timeout:"failure.idleTimeout",loop_guard:"failure.loopGuard",failed:"failure.failed",cancelled:"failure.cancelled"};function Ua(t){let e=t.failure_code;if(!e)return"";let n=Wa[e];if(!n)return"";let i=qa(t.failure_duration_sec),r=f(n,{duration:i}),o=f(t.failure_touched_files?"failure.touchedFiles":"failure.noTouchedFiles");return f("failure.headline",{reason:r,touched:o})}function It(t,e="popover"){let n=t.failure_code;if(!n)return"";let i=Ua(t);if(!i)return"";let r=f(e==="graph"?"failure.graphHint":"failure.hint"),o=t.failure_detail?`<div class="gi-failure-detail">${E(t.failure_detail)}</div>`:"";return`<div class="gi-failure-banner is-${n}" data-failure-code="${n}" role="status">
    <div class="gi-failure-head"><span class="gi-failure-icon" aria-hidden="true">!</span><strong>${E(i)}</strong></div>
    <div class="gi-failure-hint">${E(r)}</div>
    ${o}
  </div>`}var Va=16,Vi=68,Cn=58,Ja=.72,Ka=Math.round(Cn*Ja),Qe=14,Ht=16,wn=4,Ya=26,Xa=34,Di=30,Za=8,Gi=12,Qa=34,es=12;var ts=24,ns=22,is=24,rs=28,ji=38,os=4,as=380,qi=7,Pt=84,ss=/running|active|executing|working|in_progress|in-progress|started|dispatching|verifying|review/;function Mn(t){let e=(t.id||"").trim();if(e==="brain"||e==="agy")return"brain";if(!t.jobId){let o=(t.tone||"").trim().toLowerCase();return o==="pass"?"settled":o==="fail"||o==="warn"?"alert":"active"}let n=t.attention??{};if(n.active===!0)return"alert";if(n.resolved===!0)return"settled";let i=(t.status||"").trim().toLowerCase(),r=(t.tone||"").trim().toLowerCase();return/^(completed|succeeded|success|done|cancelled|canceled|skipped|archived)$/.test(i)||r==="pass"||r==="fail"?"settled":r==="warn"?"alert":r==="run"||r==="verify"||r==="queued"||ss.test(i)?"active":i?"settled":"active"}function Wi(t){return t==="brain"?Vi:t==="alert"?Ka:t==="bridge"?Ht:t==="settled"?Qe:Cn}function Tn(t){let e=new Map(t.map(p=>[p.id,p])),n=[],i=[],r=[];for(let p of t){let b=(p.id||"").trim();if(b==="brain"||b==="agy")continue;let h=Mn(p);h==="settled"?r.push({id:p.id,tier:"settled"}):h==="alert"?i.push({id:p.id,tier:"alert",dependsOn:p.dependsOn??[]}):n.push({id:p.id,tier:"active",dependsOn:p.dependsOn??[]})}let o=new Set,a=[...n,...i].map(p=>p.id);for(;a.length>0;){let p=a.shift(),b=e.get(p);for(let h of b?.dependsOn??[])h===p||o.has(h)||(o.add(h),a.push(h))}let s=r.filter(p=>o.has(p.id)).map(p=>({id:p.id,tier:"bridge",dependsOn:e.get(p.id)?.dependsOn??[]})),l=r.filter(p=>!o.has(p.id)),c=new Set(s.map(p=>p.id)),g=new Map,u=(p,b)=>{let h=g.get(p);if(h!==void 0)return h;if(b.has(p))return 0;b.add(p);let v=0;for(let m of e.get(p)?.dependsOn??[])c.has(m)&&(v=Math.max(v,u(m,b)+1));return b.delete(p),g.set(p,v),v};for(let p of s)p.layer=u(p.id,new Set);return s.sort((p,b)=>(p.layer??0)-(b.layer??0)),{active:n,alerts:i,bridges:s,settled:l}}function Sn(t,e,n,i,r=0,o=n/2){let a=Math.max(n/2,o);return{left:t-a-i,right:t+a+i,top:e-n/2-i,bottom:e+n/2+i+r}}function ls(t){return Number.isFinite(t)&&t>0?t:360}function Ui(t){return t.tier==="bridge"?0:t.tier==="active"?1:2}function ds(t){let e=new Map,n=[];for(let c of t)e.has(c.id)||(e.set(c.id,c),n.push(c.id));let i=new Map(n.map((c,g)=>[c,g])),r=new Map(n.map(c=>[c,[]])),o=new Map(n.map(c=>[c,0])),a=new Map(n.map(c=>[c,0]));for(let c of n){let g=new Set;for(let u of e.get(c)?.dependsOn??[])u===c||!e.has(u)||g.has(u)||(g.add(u),r.get(u)?.push(c),o.set(c,(o.get(c)??0)+1))}let s=(c,g)=>{if(g===null)return!0;let u=Ui(e.get(c)),p=Ui(e.get(g));return u!==p?u<p:(i.get(c)??0)<(i.get(g)??0)},l=new Set(n);for(;l.size>0;){let c=null;for(let u of n)!l.has(u)||(o.get(u)??0)!==0||s(u,c)&&(c=u);if(c===null)for(let u of n)l.has(u)&&s(u,c)&&(c=u);if(c===null)break;l.delete(c);let g=a.get(c)??0;for(let u of r.get(c)??[])l.has(u)&&(a.set(u,Math.max(a.get(u)??0,g+1)),o.set(u,(o.get(u)??0)-1))}return a}function Ji(t){let e=ls(t.width),n=Va,i=[],r=[],o=n;if(t.brain){let _=Vi,R=qi,H=e/2,B=n+R+_/2;r.push({id:t.brain.id,tier:"brain",x:H,y:B,size:_,halo:R,bounds:Sn(H,B,_,R,ji)}),o=B+_/2+R+ji}let a=t.active??[],s=t.alerts??[],l=t.bridges??[],c=qi,g=[...l,...a,...s],u=o;if(g.length>0){let _=new Map(g.map(D=>[D.id,D])),R=ds(g),H=new Map;for(let D of g){let ee=R.get(D.id)??0,N=H.get(ee)??[];N.push(D),H.set(ee,N)}let F=[...H.keys()].sort((D,ee)=>D-ee).map(D=>{let ee=H.get(D)??[],N=0,V=0,Y=0;for(let ie of ee){let me=Wi(ie.tier),W=ie.tier==="bridge"?wn:c,pe=ie.tier==="bridge"?0:ie.tier==="alert"?30:32;N=Math.max(N,me/2+W),V=Math.max(V,me/2+W+pe),Y=Math.max(Y,ie.tier==="bridge"?me/2+W:Pt/2+c)}let re=ee.some(ie=>ie.tier!=="bridge")?Math.max(Pt+8,Cn+is):Math.max(Ya,Ht+wn*2+4),oe=Math.max(0,e-2*(n+Y));return{depth:D,items:ee,topOffset:N,bottomOffset:V,halfWidth:Y,minSpacing:re,capacity:Math.max(1,Math.floor(oe/re)+1)}}),G=F[0],K=G.items.some(D=>D.tier!=="bridge"),z=o+(K?rs:Za)+G.topOffset,j=new Map;F.forEach((D,ee)=>{let N=D.items.map((W,pe)=>{let le=(W.dependsOn??[]).filter(ae=>ae!==W.id&&_.has(ae)).map(ae=>j.get(ae)).filter(ae=>ae!==void 0);return{item:W,order:pe,barycenter:le.length>0?le.reduce((ae,Nn)=>ae+Nn,0)/le.length:null}});N.sort((W,pe)=>{let le=W.barycenter??e/2,ae=pe.barycenter??e/2;return le!==ae?le-ae:W.order-pe.order});let V=[];for(let W=0;W<N.length;W+=D.capacity)V.push(N.slice(W,W+D.capacity));let Y=D.items.some(W=>W.tier!=="bridge"),X=Y?D.bottomOffset+D.topOffset+Gi:Di,re=n+D.halfWidth,oe=e-n-D.halfWidth,ie=Math.max(0,oe-re);V.forEach((W,pe)=>{let le=z+pe*X,ae=[];if(W.every(Z=>Z.barycenter===null)){let Z=Y?Pt+16:Xa,te=W.length>1?Math.min(Z,ie/(W.length-1)):0,de=te*(W.length-1),be=Math.max(re,Math.min(oe-de,(e-de)/2));W.forEach((jt,qt)=>ae.push(be+qt*te))}else{let Z=W.map(te=>Math.max(re,Math.min(oe,te.barycenter??e/2)));for(let te=1;te<Z.length;te+=1)Z[te]=Math.max(Z[te],Z[te-1]+D.minSpacing);if(Z[Z.length-1]>oe){Z[Z.length-1]=oe;for(let te=Z.length-2;te>=0;te-=1)Z[te]=Math.min(Z[te],Z[te+1]-D.minSpacing)}if(Z[0]<re-1e-9){let te=(Z.length-1)*D.minSpacing,de=Math.max(re,Math.min(oe-te,(e-te)/2));for(let be=0;be<Z.length;be+=1)Z[be]=de+be*D.minSpacing}ae.push(...Z)}W.forEach((Z,te)=>{let de=Z.item,be=Wi(de.tier),jt=de.tier==="bridge"?wn:c,qt=de.tier==="bridge"?0:de.tier==="alert"?30:32,Cr=de.tier==="bridge"?be/2:Pt/2,Wt=ae[te];j.set(de.id,Wt);let zn={id:de.id,tier:de.tier,x:Wt,y:le,size:be,halo:jt,bounds:Sn(Wt,le,be,jt,qt,Cr)};r.push(zn),u=Math.max(u,zn.bounds.bottom)})});let me=F[ee+1];if(me){let W=me.items.some(le=>le.tier!=="bridge"),pe=!Y&&!W?Di:D.bottomOffset+me.topOffset+Gi;z+=(V.length-1)*X+pe}})}let p=t.settled??[],b=p.length>0,h=u+(b?15:0),v=b?h+ts:u,m=Math.max(0,e-n*2-8),C=Math.max(1,Math.min(es,Math.floor(m/(Qe+8)))),x=Math.min(30,m/C),w=x*C,k=(e-w)/2,T=v,A=(_,R)=>{let H=Math.floor(R/C),B=R%C,F=k+x*(B+.5),G=v+Qe/2+H*ns,K=4,z={id:_.id,tier:"settled",x:F,y:G,size:Qe,halo:K,bounds:Sn(F,G,Qe,K)};r.push(z),i.push(z),T=Math.max(T,G+Qe/2+K)};p.forEach(A);let L=Math.ceil(p.length/C),O=[],S=null,$=Math.max(as,Math.ceil((b?T:u)+n));if(b){let _=Math.max(0,$-n-T);if(_>0){h+=_,v+=_,T+=_;for(let R of r)R.tier==="settled"&&(R.y+=_,R.bounds={...R.bounds,top:R.bounds.top+_,bottom:R.bounds.bottom+_})}}return{width:e,height:$,margin:n,primaryBottom:u,settledHeaderY:h,settledTop:v,settledBottom:T,gemRows:L,gemColumns:C,nodes:r,overflow:O,cluster:S,maxGems:p.length,safe:{left:n,right:e-n,top:n,bottom:$-n}}}function cs(t){return t==="active"||t==="alert"||t==="bridge"}function ps(t,e){return cs(e)?t==="active"||t==="alert"?e==="bridge"?"lineage":"primary":t==="bridge"?"lineage":t==="settled"?e==="bridge"?null:"lineage":null:null}function Ki(t,e){let n=new Map(e.nodes.map(o=>[o.id,o])),i=[],r=new Set;for(let o of t){let a=n.get(o.id);if(a)for(let s of o.dependsOn??[]){let l=n.get(s);if(!l||l.id===a.id)continue;let c=ps(l.tier,a.tier);if(!c)continue;let g=`${l.id}\0${a.id}`;r.has(g)||(r.add(g),i.push({from:l.id,to:a.id,kind:c}))}}return i}function Yi(t,e=os){return t.bounds.bottom+Math.max(0,e)}function gs(t,e){return t<e?"down":"up"}function Xi(t,e,n=!1){if(gs(t.y,e.y)==="down"){let l=t.y+t.size/2+(t.tier==="bridge"?4:Qa),c=e.y-e.size/2-4,g=l;if(c<=g){let p=(g+c)/2;g=p-.5,c=p+.5}let u=(g+c)/2;return`M${t.x.toFixed(1)},${g.toFixed(1)} C${t.x.toFixed(1)},${u.toFixed(1)} ${e.x.toFixed(1)},${u.toFixed(1)} ${e.x.toFixed(1)},${c.toFixed(1)}`}let r=t.y-t.size/2-3,o=e.y+e.size/2+4,a=r;if(o>=a){let l=(a+o)/2;a=l+.5,o=l-.5}let s=(a+o)/2;return`M${t.x.toFixed(1)},${a.toFixed(1)} C${t.x.toFixed(1)},${s.toFixed(1)} ${e.x.toFixed(1)},${s.toFixed(1)} ${e.x.toFixed(1)},${o.toFixed(1)}`}function Zi(t,e){let n=new Map(t.map(s=>[s.id,s]));if(!n.has(e))return new Set;let i=new Map,r=(s,l)=>{if(s===l||!n.has(s)||!n.has(l))return;let c=i.get(s)??new Set;c.add(l),i.set(s,c);let g=i.get(l)??new Set;g.add(s),i.set(l,g)};for(let s of t)for(let l of s.dependsOn??[])r(s.id,l);let o=new Set([e]),a=[e];for(;a.length>0;){let s=a.shift();for(let l of i.get(s)??[])o.has(l)||(o.add(l),a.push(l))}return o}var us=150,hs=2e3,fs=.35,ms=90,bs=1e5;function I(t){return E(t)}function _n(t){let e=Math.max(0,Math.floor(t)),n=Math.floor(e/3600),i=Math.floor(e%3600/60),r=e%60,o=String(i).padStart(2,"0"),a=String(r).padStart(2,"0");return n>0?`${n}:${o}:${a}`:`${o}:${a}`}function vs(t,e=7,n=12){let i=t.split(" \xB7 ").slice(-1)[0]?.trim()||t.trim();if(!i)return f("common.unknown");let o=/[\u3400-\u9fff]/.test(i)?e:n,a=Array.from(i);return a.length<=o?i:`${a.slice(0,Math.max(1,o-1)).join("").trimEnd()}\u2026`}function er(t,e={}){if(t.length===0)return"";let n=t.length>1&&e.expanded===!0,i=e.busy??new Set,r=i.size>0?" disabled":"",o=u=>u.title.trim()||f("pending.untitled"),a=t[0],s=t.length===1?f("pending.item"):f("pending.summary",{n:t.length}),l='<span class="gi-star-pending-pulse" aria-hidden="true">\u{1F514}</span>',c;if(t.length===1)c=`<div class="gi-star-pending-single" data-star-pending-single>
      <div class="gi-star-pending-single-head">
        ${l}
        <span class="gi-star-pending-title" title="${I(s)}">${I(s)}</span>
        <button class="gi-star-pending-dismiss" type="button" data-pending-act="dismiss" data-pending-id="${I(a.id)}" aria-label="${I(f("pending.dismissItem"))}" title="${I(f("pending.dismissItem"))}"${r}>${i.has(`${a.id}:dismiss`)?"\u2026":"\xD7"}</button>
      </div>
      <div class="gi-star-pending-single-body">
        <span class="gi-star-pending-name" title="${I(o(a))}">${I(o(a))}</span>
        <button class="gi-btn is-primary gi-star-pending-report" type="button" data-pending-act="report" data-pending-id="${I(a.id)}"${r}>${I(i.has(`${a.id}:report`)?"\u2026":f("pending.report"))}</button>
      </div>
    </div>`;else{let u=`<span class="gi-star-pending-copy"><span class="gi-star-pending-title">${I(s)}</span></span>`;c=`<div class="gi-star-pending-bar"><button class="gi-star-pending-summary" type="button" data-pending-toggle aria-expanded="${n}" aria-label="${I(n?f("pending.collapse"):f("pending.expand"))}" title="${I(n?f("pending.collapse"):f("pending.expand"))}">${l}${u}<span class="gi-star-pending-chevron" aria-hidden="true">${n?"\u25B4":"\u25BE"}</span></button></div>`}let g="";return n&&(g=`<div class="gi-star-pending-list" role="list">${t.map(p=>`<div class="gi-star-pending-item" role="listitem">
            <span class="gi-star-pending-item-title" title="${I(o(p))}">${I(o(p))}</span>
            <span class="gi-star-pending-item-actions">
              <button class="gi-btn quiet" type="button" data-pending-act="report" data-pending-id="${I(p.id)}"${r}>${I(i.has(`${p.id}:report`)?"\u2026":f("pending.reportShort"))}</button>
              <button class="gi-star-pending-dismiss" type="button" data-pending-act="dismiss" data-pending-id="${I(p.id)}" aria-label="${I(f("pending.dismissItem"))}" title="${I(f("pending.dismissItem"))}"${r}>${i.has(`${p.id}:dismiss`)?"\u2026":"\xD7"}</button>
            </span>
          </div>`).join("")}</div>
      <div class="gi-star-pending-foot">
        <button class="gi-btn quiet" type="button" data-pending-act="report" data-pending-all="1"${r}>${I(i.has("all:report")?"\u2026":f("pending.reportAll"))}</button>
        <button class="gi-btn quiet" type="button" data-pending-act="dismiss" data-pending-all="1"${r}>${I(i.has("all:dismiss")?"\u2026":f("pending.dismissAll"))}</button>
      </div>`),`<div class="gi-star-pending${i.size>0?" is-busy":""}${t.length===1?" is-single":" is-multi"}" data-star-pending-card role="region" aria-label="${I(f("pending.title"))}" aria-busy="${i.size>0}" aria-live="polite">
    ${c}
    ${g}
  </div>`}var xs=/running|active|executing|working|in_progress|in-progress|started|dispatching|verifying/;function En(t){return t.tone==="run"||t.tone==="verify"||xs.test(t.status)}function ct(t){return!Number.isFinite(t)||t<=0?"0":t>=1e6?`${(t/1e6).toFixed(t>=1e7?0:1)}M`:t>=1e3?`${(t/1e3).toFixed(t>=1e5?0:1)}k`:String(Math.round(t))}function ks(t){return t===null?"--":`${Math.round(t)}%`}function je(t){let e=t.attention;if(e.active)return e.code==="stalled"?f("status.attention"):f("status.attention");if(e.resolved)return e.resolvedBy==="superseded"?f("status.superseded"):e.resolvedBy==="dismissed"?f("status.archived"):e.resolvedBy==="retry"?f("status.retry"):e.resolvedBy==="downstream"?f("status.downstream"):f("status.resolved");if(t.review?.status==="approved")return t.review.crossReviewed?f("status.crossApproved"):f("status.approved");if(t.review?.status==="rejected")return t.review.crossReviewed?f("status.crossRejected"):f("status.changesRequested");if(t.review?.status==="pending")return f("status.pendingReview");if(t.tone==="run")return f("status.running");if(t.tone==="verify")return f("status.verifying");if(t.tone==="queued")return f("status.queued");if(t.tone==="pass")return f("status.succeeded");if(t.tone==="fail")return f("status.failed");if(t.tone==="warn")return f("status.attention");let n=t.status.toLowerCase();return/cancel/.test(n)?f("status.cancelled"):/fail|error/.test(n)?f("status.failed"):/done|complete|success/.test(n)?f("status.succeeded"):t.status||f("common.unknown")}function ys(t){switch(t){case"anthropic":return"var(--gi-terracotta, #d97757)";case"openai":return"var(--gi-emerald, #10b981)";case"deepseek":return"var(--gi-sky, #38bdf8)";case"google":return"var(--gi-accent, #60a5fa)";default:return"var(--gi-ink-faint, #94a3b8)"}}function Qi(t){return t==="fail"?"fail":t==="warn"?"warn":t==="pass"?"pass":t==="queued"?"queued":t==="verify"?"verify":"run"}function Rn(){return{id:"brain",title:"AGY \u5927\u8111",subtitle:"AGY",vendor:"agy",provider:"google",model:"gemini",orbState:"queued",tone:"queued",pill:f("status.queued"),col:0,row:0,jobId:"",status:"idle",gateStatus:"missing",diffStat:"",elapsedSec:0,tokens:0,cacheHit:null,attemptCount:1,attempts:[],activity:"",note:"",gates:[],review:null,files:[],logTail:[],summary:"",effectiveCwd:"",projectRoot:"",attention:{active:!1,code:"",sourceJobId:"",resolved:!1,resolvedBy:"",resolvedByJobId:"",resolvedAt:null},dependsOn:[],createdAt:null,startedAt:null,endedAt:null,batchId:"",finishedAt:null,failure_code:null,failure_duration_sec:null,failure_touched_files:!1,failure_detail:null}}function ws(t){let e=new Set;for(let n of t)n.id&&e.add(n.id),n.jobId&&e.add(n.jobId);return e}var Nt=class{root;onOpenFull;compact;onReportPending;onDismissPending;onNotify;pendingCompletionsOption;canvasEl;svg;primaryEl;settledEl;gemsEl;settledLabel;settledHint;emptyEl;pendingEl;brainButton;brainCanvas;brainArc;brainBadge;brainTtl;popover;state=null;layout=null;nodeRefs=new Map;gemRefs=new Map;pendingJobIds=new Set;pendingSignature="";pendingOpen=!1;pendingBusy=new Set;tiers=new Map;stageTiers=new Map;justSettled=new Set;hoverId=null;hoverHighlightId=null;hoverRelated=new Set;hoverTimer;closeTimer;haloTimers=new Map;timerInterval;timerAnchor=0;frame=0;layoutFrame=0;disposed=!1;measuredWidth=0;lastLayoutWidth=0;resizeObserver=null;onWindowResize=()=>{this.observeWidth()};onKey=e=>{if(e.key==="Escape"&&this.pendingOpen){e.preventDefault(),this.pendingOpen=!1,this.syncPendingHud();return}e.key==="Escape"&&this.hoverId&&(e.preventDefault(),this.closePopover())};onStarClick=e=>this.onCanvasClick(e);onPendingClick=e=>{this.handlePendingClick(e)};onStarHoverIn=e=>this.onHoverIn(e);onStarHoverOut=e=>this.onHoverOut(e);onPopoverEnter=()=>this.cancelClose();onPopoverLeave=()=>this.scheduleClose();onCanvasBlankClick=e=>this.onBlankClick(e);onCanvasKeyDown=e=>{this.handleKey(e)};onRootOpenFullClick=e=>{e.target instanceof HTMLElement&&e.target.closest("[data-star-open-full]")&&this.onOpenFull?.()};constructor(e,n={}){this.root=e,this.onOpenFull=n.onOpenFull,this.compact=!!n.compact,this.onReportPending=n.onReportPending,this.onDismissPending=n.onDismissPending,this.onNotify=n.onNotify,this.pendingCompletionsOption=n.pendingCompletions,e.classList.add("gi-star-map"),this.compact&&e.classList.add("is-compact"),e.innerHTML=`
      <div class="gi-star" data-star>
        <div class="gi-star-canvas" data-star-canvas tabindex="0" role="group" aria-label="${I(f("view.starMapShort"))}">
          <svg class="gi-star-svg" aria-hidden="true"></svg>
          <div class="gi-star-primary" data-star-primary></div>
          <div class="gi-star-settled" data-star-settled hidden>
            <button class="gi-star-settled-bar" type="button" data-star-settled-open aria-label="${I(f("star.openGraph"))}">
              <span class="gi-star-settled-label" data-star-settled-label>${I(f("star.settled"))}</span>
              <span class="gi-star-settled-hint" data-star-settled-hint>${I(f("star.openGraph"))}</span>
            </button>
            <div class="gi-star-gems" data-star-gems></div>
          </div>
          <div class="gi-star-empty" data-star-empty hidden>
            <span>${I(f("star.empty"))}</span>
            <button class="gi-btn quiet" type="button" data-star-open-full>${I(f("view.graph"))}</button>
          </div>
        </div>
        <div class="gi-star-pending-host" data-star-pending hidden></div>
        <div class="gi-star-popover" data-star-popover hidden role="dialog"></div>
      </div>`,this.canvasEl=e.querySelector("[data-star-canvas]"),this.svg=e.querySelector(".gi-star-svg"),this.primaryEl=e.querySelector("[data-star-primary]"),this.settledEl=e.querySelector("[data-star-settled]"),this.gemsEl=e.querySelector("[data-star-gems]"),this.settledLabel=e.querySelector("[data-star-settled-label]"),this.settledHint=e.querySelector("[data-star-settled-hint]"),this.emptyEl=e.querySelector("[data-star-empty]"),this.pendingEl=e.querySelector("[data-star-pending]"),this.popover=e.querySelector("[data-star-popover]");let i=document.createElement("button");i.type="button",i.className="gi-star-brain",i.dataset.starNode="brain",i.setAttribute("aria-label",f("context.arc")),i.innerHTML=`
      <span class="gi-star-brain-ring" aria-hidden="true">
        <svg viewBox="0 0 68 68" class="gi-context-arc-svg">
          <circle class="gi-context-arc-track" cx="34" cy="34" r="31"></circle>
          <circle class="gi-context-arc" data-brain-arc cx="34" cy="34" r="31"></circle>
        </svg>
        <canvas class="gi-star-brain-canvas" width="58" height="58" data-orb data-brain-orb data-orb-state="queued" data-orb-vendor="agy" data-orb-brain-state="idle" data-orb-size="58"></canvas>
      </span>
      <span class="gi-context-badge mono" data-context-badge>0% \xB7 0</span>
      <span class="gi-context-ttl" data-context-ttl hidden></span>`,this.primaryEl.appendChild(i),this.brainButton=i,this.brainCanvas=i.querySelector("[data-brain-orb]"),this.brainArc=i.querySelector("[data-brain-arc]"),this.brainBadge=i.querySelector("[data-context-badge]"),this.brainTtl=i.querySelector("[data-context-ttl]"),this.primaryEl.addEventListener("click",this.onStarClick),this.settledEl.addEventListener("click",this.onStarClick),this.primaryEl.addEventListener("mouseover",this.onStarHoverIn),this.settledEl.addEventListener("mouseover",this.onStarHoverIn),this.primaryEl.addEventListener("mouseout",this.onStarHoverOut),this.settledEl.addEventListener("mouseout",this.onStarHoverOut),this.primaryEl.addEventListener("focusin",this.onStarHoverIn),this.settledEl.addEventListener("focusin",this.onStarHoverIn),this.primaryEl.addEventListener("focusout",this.onStarHoverOut),this.settledEl.addEventListener("focusout",this.onStarHoverOut),this.popover.addEventListener("mouseenter",this.onPopoverEnter),this.popover.addEventListener("mouseleave",this.onPopoverLeave),this.canvasEl.addEventListener("click",this.onCanvasBlankClick),this.canvasEl.addEventListener("keydown",this.onCanvasKeyDown),this.root.addEventListener("keydown",this.onKey),document.addEventListener("keydown",this.onKey),this.root.addEventListener("click",this.onRootOpenFullClick),this.root.addEventListener("click",this.onPendingClick),Ye(i),St(this.brainCanvas,{orbState:"queued",vendor:"agy",brainState:"idle"}),typeof ResizeObserver=="function"&&(this.resizeObserver=new ResizeObserver(r=>{let o=r[0]?.contentRect?.width;this.observeWidth(o)}),this.resizeObserver.observe(this.canvasEl)),window.addEventListener("resize",this.onWindowResize)}dispose(){this.disposed=!0,this.hoverTimer!==void 0&&(window.clearTimeout(this.hoverTimer),this.hoverTimer=void 0),this.closeTimer!==void 0&&(window.clearTimeout(this.closeTimer),this.closeTimer=void 0),this.timerInterval!==void 0&&(window.clearInterval(this.timerInterval),this.timerInterval=void 0);for(let e of this.haloTimers.values())window.clearTimeout(e);this.haloTimers.clear(),this.frame!==0&&(window.cancelAnimationFrame(this.frame),this.frame=0),this.layoutFrame!==0&&(window.cancelAnimationFrame(this.layoutFrame),this.layoutFrame=0),this.resizeObserver?.disconnect(),window.removeEventListener("resize",this.onWindowResize),this.root.removeEventListener("keydown",this.onKey),document.removeEventListener("keydown",this.onKey),this.primaryEl.removeEventListener("click",this.onStarClick),this.settledEl.removeEventListener("click",this.onStarClick),this.primaryEl.removeEventListener("mouseover",this.onStarHoverIn),this.settledEl.removeEventListener("mouseover",this.onStarHoverIn),this.primaryEl.removeEventListener("mouseout",this.onStarHoverOut),this.settledEl.removeEventListener("mouseout",this.onStarHoverOut),this.primaryEl.removeEventListener("focusin",this.onStarHoverIn),this.settledEl.removeEventListener("focusin",this.onStarHoverIn),this.primaryEl.removeEventListener("focusout",this.onStarHoverOut),this.settledEl.removeEventListener("focusout",this.onStarHoverOut),this.popover.removeEventListener("mouseenter",this.onPopoverEnter),this.popover.removeEventListener("mouseleave",this.onPopoverLeave),this.canvasEl.removeEventListener("click",this.onCanvasBlankClick),this.canvasEl.removeEventListener("keydown",this.onCanvasKeyDown),this.root.removeEventListener("click",this.onRootOpenFullClick),this.root.removeEventListener("click",this.onPendingClick)}update(e){if(this.disposed)return;this.state=e.pendingCompletions.length===0&&this.pendingCompletionsOption?.length?{...e,pendingCompletions:[...this.pendingCompletionsOption]}:e;let n=this.activeNodes(e.nodes),i=n.find(h=>h.id==="brain")??Rn(),r=Tn(n),o=new Set(r.active.map(h=>h.id)),a=new Set(r.alerts.map(h=>h.id)),s=new Set(r.bridges.map(h=>h.id)),l=new Set(r.settled.map(h=>h.id)),c=n.filter(h=>o.has(h.id)),g=n.filter(h=>a.has(h.id)),u=n.filter(h=>s.has(h.id)),p=n.filter(h=>l.has(h.id)).sort((h,v)=>{let m=(v.finishedAt??0)-(h.finishedAt??0);return m!==0?m:v.elapsedSec-h.elapsedSec});this.stageTiers.clear();for(let h of s)this.stageTiers.set(h,"bridge");this.syncBrain(i,e.context,e.brain.state),this.markTransitions([...c,...g,...u,...p]),this.syncPrimaryNodes([...c,...g,...u]),this.syncGems(p),this.pendingJobIds=ws(this.state.pendingCompletions),this.applyPendingHighlights(),this.syncPendingHud(),this.updateContextBadge(e.context),this.layoutCanvas(e,i,c,g,r.bridges,p),this.emptyEl.hidden=e.nodes.length>0;let b=`<span>${I(f("star.empty"))}</span><button class="gi-btn quiet" type="button" data-star-open-full>${I(f("view.graph"))}</button>`;this.emptyEl.innerHTML!==b&&(this.emptyEl.innerHTML=b),this.settledEl.hidden=p.length===0,this.settledLabel.textContent=p.length>0?f("star.settledCount",{n:p.length}):f("star.settled"),this.settledHint.textContent=f("star.openGraph"),this.syncTimers(c),this.hoverId&&this.renderPopover(this.hoverId),this.timerAnchor=Date.now()}tierOf(e){let n=this.stageTiers.get(e.id);return n||Mn(e)}activeNodes(e){return e.some(n=>n.id==="brain")?e:[Rn(),...e]}nodeById(e){return!e||!this.state?null:this.activeNodes(this.state.nodes).find(n=>n.id===e)??null}syncBrain(e,n,i){let r=kt(i),o=i==="working"?e.tone==="run"?"executing":"thinking":i==="warning"?"slow_warn":i==="error"?"failed":"queued";this.brainButton.dataset.brainState=r.state,this.brainButton.style.setProperty("--brain-hue",r.hue),this.brainButton.style.setProperty("--brain-accent",r.accent),this.brainButton.style.setProperty("--brain-glow",r.glow),this.brainButton.style.setProperty("--brain-arc",r.arc),St(this.brainCanvas,{orbState:o,vendor:e.vendor,modelProvider:e.model||e.provider,brainState:r.state});let a=Math.max(0,Math.min(100,n.usedPct)),s=2*Math.PI*31;this.brainArc.style.strokeDasharray=`${s*a/100} ${s}`;let l=a>=n.criticalPct?"critical":a>=n.warnPct?"warn":"calm";this.brainButton.dataset.contextTone=l,this.brainButton.title=`${f("context.arc")} \xB7 ${Math.round(a)}%`,this.brainButton.setAttribute("aria-label",f("context.arc")),this.brainButton.dataset.starNode="brain"}updateContextBadge(e){let n=Math.max(0,Math.min(100,Math.round(e.usedPct)));this.brainBadge.textContent=f("context.badge",{pct:n,tokens:ct(e.totalUsedTokens||e.tokens)});let i=(e.totalUsedTokens||e.tokens)>=bs,r=Math.min(ms,e.ttlWindowSec*fs),o=e.ttlRisk||e.ttlWarningEnabled&&i&&e.ttlRemainingSec<=r;if(this.brainTtl.hidden=!(e.ttlWarningEnabled&&o),!this.brainTtl.hidden){let a=Math.max(0,Math.round(e.ttlRemainingSec/60));this.brainTtl.textContent=f("context.ttlPill",{n:a})}}primaryNodeMarkup(e,n){let i=n==="bridge",r=i?Ht:n==="alert"?42:58,o=dn({state:i?"completed":e.orbState??"queued",vendor:e.vendor,provider:e.provider,size:r,key:`star:${e.id}`});return i?`${o}<span class="gi-star-bridge-ring" aria-hidden="true"></span><span class="gi-star-bridge-glow" aria-hidden="true"></span>`:`${o}<span class="gi-star-model" data-star-model hidden></span><span class="gi-star-caption"><span class="gi-star-title" data-star-title></span><span class="gi-star-timer mono" data-star-timer hidden></span></span>`}syncPrimaryNodes(e){let n=new Set(e.map(i=>i.id));for(let[i,r]of this.nodeRefs)n.has(i)||(r.button.remove(),this.nodeRefs.delete(i));for(let i of e){let r=this.tierOf(i),o=r==="bridge",a=o?"bridge":r,s=[i.tone,i.orbState,i.vendor,i.provider,i.model,i.title,i.attention.active?"a":"",i.attention.resolvedBy,String(i.attemptCount)].join("|"),l=this.nodeRefs.get(i.id);if(!l){let c=document.createElement("button");c.type="button",c.className="gi-star-node",c.dataset.starNode=i.id,this.primaryEl.appendChild(c),l={button:c,canvas:c,badge:c,title:c,timer:c,signature:""},this.nodeRefs.set(i.id,l)}l.button.dataset.variant!==a&&(l.button.dataset.variant=a,l.button.innerHTML=this.primaryNodeMarkup(i,r),l.canvas=l.button.querySelector("canvas[data-orb]"),l.badge=l.button.querySelector("[data-star-model]")??l.button,l.title=l.button.querySelector("[data-star-title]")??l.button,l.timer=l.button.querySelector("[data-star-timer]")??l.button,l.signature="",Ye(l.button)),l.button.dataset.tier=r,l.button.dataset.tone=Qi(i.tone),l.button.classList.toggle("is-alert",r==="alert"),l.button.classList.toggle("is-active",r==="active"),l.button.classList.toggle("is-bridge",o),l.button.classList.toggle("just-settled",this.justSettled.has(i.id)),o?l.button.title=`${i.title} \xB7 ${je(i)}`:(l.button.removeAttribute("title"),l.title.textContent=vs(i.title),l.title.title=i.title,l.timer.hidden=!i.jobId,l.timer.textContent=_n(i.elapsedSec),l.badge.innerHTML=fi(i.provider),l.badge.hidden=!1,l.badge.title=`${Oe(i.provider)}${i.model?` \xB7 ${i.model}`:""}`),l.button.setAttribute("aria-label",o?`${i.title} \xB7 ${je(i)} \xB7 ${f("popover.dependsOn")}`:`${i.title} \xB7 ${je(i)} \xB7 ${i.subtitle||Oe(i.provider)}`),l.signature!==s&&(l.signature=s,St(l.canvas,{orbState:o?"completed":i.orbState,vendor:i.vendor,modelProvider:i.model||i.provider}))}}syncGems(e){this.settledEl.hidden=e.length===0;let n=new Set(e.map(i=>i.id));for(let[i,r]of this.gemRefs)n.has(i)||(r.remove(),this.gemRefs.delete(i));for(let i of e){let r=this.gemRefs.get(i.id);r||(r=document.createElement("button"),r.type="button",r.className="gi-star-gem",r.dataset.starNode=i.id,r.innerHTML=`${dn({state:"completed",vendor:i.vendor,provider:i.provider,size:14,key:`gem:${i.id}`})}<span class="gi-star-gem-glow" aria-hidden="true"></span>`,this.gemsEl.appendChild(r),this.gemRefs.set(i.id,r),Ye(r));let o=i.attention.resolved===!0&&(i.attention.code==="failed"||i.attention.resolvedBy==="superseded"||i.tone==="fail"||/fail|error|cancel/.test((i.status||"").toLowerCase()));r.dataset.provider=i.provider,r.dataset.resolvedBy=i.attention.resolvedBy||"",r.dataset.resolvedFailure=o?"1":"0",r.classList.toggle("is-resolved-failure",o),r.classList.toggle("just-settled",this.justSettled.has(i.id)),r.style.setProperty("--gem-color",o?"#b45a5a":ys(i.provider)),r.title=`${i.title} \xB7 ${je(i)}`,r.setAttribute("aria-label",`${i.title} \xB7 ${je(i)}`)}}nodeNeedsPending(e){return this.pendingJobIds.has(e.id)||this.pendingJobIds.has(e.jobId)?!0:e.attempts.some(n=>this.pendingJobIds.has(n.jobId))}applyPendingHighlights(){for(let[e,n]of this.nodeRefs){let i=this.nodeById(e);n.button.classList.toggle("has-pending",!!(i&&this.nodeNeedsPending(i)))}for(let[e,n]of this.gemRefs){let i=this.nodeById(e);n.classList.toggle("has-pending",!!(i&&this.nodeNeedsPending(i)))}}syncPendingHud(e=!1){let n=this.state?.pendingCompletions??[];if(n.length===0){this.pendingOpen=!1,this.pendingBusy.clear(),this.pendingSignature="",this.pendingEl.hidden=!0,this.pendingEl.innerHTML!==""&&(this.pendingEl.innerHTML="");return}n.length<=1&&(this.pendingOpen=!1);let i=er(n,{expanded:this.pendingOpen,busy:this.pendingBusy});this.pendingEl.hidden=!1,(e||i!==this.pendingSignature)&&(this.pendingSignature=i,this.pendingEl.innerHTML=i)}async handlePendingClick(e){let n=e.target;if(!(n instanceof HTMLElement))return;if(n.closest("[data-pending-toggle]")){e.preventDefault(),e.stopPropagation(),this.pendingOpen=!this.pendingOpen,this.syncPendingHud(!0);return}let r=n.closest("[data-pending-act]");if(!r)return;let o=r.dataset.pendingAct;if(o!=="report"&&o!=="dismiss"||(e.preventDefault(),e.stopPropagation(),this.pendingBusy.size>0))return;let a=this.state?.pendingCompletions??[],s=r.dataset.pendingId??"",l=r.dataset.pendingAll==="1"||!s,c=l?a.map(p=>p.id):[s];if(c.length===0)return;let g=o==="report"?this.onReportPending:this.onDismissPending;if(!g){this.onNotify?.(f(o==="report"?"pending.failedReport":"pending.failedDismiss"));return}let u=`${l?"all":s}:${o}`;this.pendingBusy.add(u),this.syncPendingHud(!0);try{await g(c)}catch{this.onNotify?.(f(o==="report"?"pending.failedReport":"pending.failedDismiss"))}finally{this.pendingBusy.delete(u),this.pendingOpen=!1,this.syncPendingHud(!0)}}markTransitions(e){let n=new Map;for(let i of e){let r=this.tierOf(i);n.set(i.id,r);let o=this.tiers.get(i.id);if(r==="settled"&&o!==void 0&&o!=="settled"){this.justSettled.add(i.id);let a=this.haloTimers.get(i.id);a!==void 0&&window.clearTimeout(a);let s=window.setTimeout(()=>{this.justSettled.delete(i.id),this.haloTimers.delete(i.id),this.nodeRefs.get(i.id)?.button.classList.remove("just-settled"),this.gemRefs.get(i.id)?.classList.remove("just-settled")},hs);this.haloTimers.set(i.id,s)}}this.tiers.clear();for(let[i,r]of n)this.tiers.set(i,r)}measureWidth(e){let n=o=>typeof o=="number"&&Number.isFinite(o)&&o>0;if(n(e))return e;if(n(this.canvasEl.clientWidth))return this.canvasEl.clientWidth;let i=this.canvasEl.getBoundingClientRect();if(n(i.width)){let o=window.getComputedStyle(this.canvasEl),a=(Number.parseFloat(o.borderLeftWidth)||0)+(Number.parseFloat(o.borderRightWidth)||0);return Math.max(0,i.width-a)}let r=this.root.getBoundingClientRect();return n(r.width)?r.width:this.measuredWidth>0?this.measuredWidth:0}observeWidth(e){if(this.disposed)return;let n=this.measureWidth(e);if(n<=0){this.scheduleRelayout();return}this.measuredWidth=n,!(Math.abs(n-this.lastLayoutWidth)<1&&this.layout!==null)&&this.scheduleRelayout()}scheduleRelayout(){this.disposed||this.layoutFrame!==0||(this.layoutFrame=window.requestAnimationFrame(()=>{this.layoutFrame=0;let e=this.measureWidth();e>0&&(this.measuredWidth=e),this.relayout()}))}layoutCanvas(e,n,i,r,o,a){let s=this.measureWidth();s>0&&(this.measuredWidth=s);let l=this.measuredWidth;if(l<=0){this.scheduleRelayout();return}this.lastLayoutWidth=l;let c=a.map(p=>({id:p.id,tier:"settled"}));this.layout=Ji({width:l,brain:{id:n.id,tier:"brain"},active:i.map(p=>({id:p.id,tier:"active",dependsOn:p.dependsOn})),alerts:r.map(p=>({id:p.id,tier:"alert",dependsOn:p.dependsOn})),bridges:o.map(p=>({id:p.id,tier:"bridge",layer:p.layer,dependsOn:p.dependsOn})),settled:c});let g=this.layout;this.canvasEl.style.height=`${g.height}px`,this.canvasEl.dataset.safeLeft=String(g.safe.left),this.canvasEl.dataset.safeRight=String(g.safe.right),this.canvasEl.dataset.safeTop=String(g.safe.top),this.canvasEl.dataset.safeBottom=String(g.safe.bottom);let u=g.nodes.find(p=>p.tier==="brain");u&&(this.brainButton.style.left=`${u.x.toFixed(1)}px`,this.brainButton.style.top=`${u.y.toFixed(1)}px`,this.brainButton.dataset.safeLeft=u.bounds.left.toFixed(1),this.brainButton.dataset.safeRight=u.bounds.right.toFixed(1),this.brainButton.dataset.safeTop=u.bounds.top.toFixed(1),this.brainButton.dataset.safeBottom=u.bounds.bottom.toFixed(1),this.brainButton.style.width=`${u.size}px`,this.brainButton.style.height=`${u.size}px`);for(let p of g.nodes){if(p.tier==="brain")continue;let b=this.nodeRefs.get(p.id),h=this.gemRefs.get(p.id),v=b?.button??h;v&&(v.style.left=`${p.x.toFixed(1)}px`,v.style.top=`${p.y.toFixed(1)}px`,v.style.setProperty("--star-size",`${p.size}px`),v.dataset.safeLeft=p.bounds.left.toFixed(1),v.dataset.safeRight=p.bounds.right.toFixed(1),v.dataset.safeTop=p.bounds.top.toFixed(1),v.dataset.safeBottom=p.bounds.bottom.toFixed(1))}this.settledEl.style.setProperty("--settled-header-y",`${Math.max(0,g.settledHeaderY-10).toFixed(1)}px`),this.scheduleEdges()}relayout(){if(this.disposed||!this.state)return;let e=this.activeNodes(this.state.nodes),n=e.find(g=>g.id==="brain")??Rn(),i=Tn(e),r=new Set(i.active.map(g=>g.id)),o=new Set(i.alerts.map(g=>g.id)),a=new Set(i.settled.map(g=>g.id)),s=e.filter(g=>r.has(g.id)),l=e.filter(g=>o.has(g.id)),c=e.filter(g=>a.has(g.id)).sort((g,u)=>(u.finishedAt??0)-(g.finishedAt??0));this.layoutCanvas(this.state,n,s,l,i.bridges,c)}scheduleEdges(){this.disposed||this.frame!==0||(this.frame=window.requestAnimationFrame(()=>{this.frame=0,this.drawTethers()}))}drawTethers(){let e=this.layout;if(!e||!this.state)return;let n=this.canvasEl.getBoundingClientRect();if(!n.height)return;let i=e.width;if(!i)return;let r=n.height;this.svg.setAttribute("width",String(i)),this.svg.setAttribute("height",String(Math.round(r))),this.svg.setAttribute("viewBox",`0 0 ${i} ${Math.round(r)}`);let o=e.nodes.find(m=>m.tier==="brain");if(!o){this.svg.innerHTML="";return}let a=new Map(e.nodes.map(m=>[m.id,m])),s=this.activeNodes(this.state.nodes),l=this.hoverRelated,c=(m,C,x)=>l.size===0?m:l.has(C)&&l.has(x)?`${m} is-highlight`:`${m} is-dimmed`,g=[],u=Yi(o),p=e.nodes.filter(m=>m.tier==="active"||m.tier==="alert"||m.tier==="bridge"),b=new Set(p.map(m=>m.id)),h=new Map;for(let m of Ki(s,e)){if(!b.has(m.to))continue;let C=h.get(m.to)??[];C.push(m),h.set(m.to,C)}let v=new Set;for(let m of p){let C=h.get(m.id)??[];if(C.length>0){for(let O of C){let S=a.get(O.from);if(!S||v.has(`${O.from}->${m.id}`))continue;v.add(`${O.from}->${m.id}`);let $=O.kind==="primary"?"gi-star-tether is-dependency":"gi-star-tether is-lineage",_=c($,S.id,m.id),R=m.tier==="bridge"||S.tier==="bridge",H=Xi(S,m,R);g.push(`<path class="${_}" data-edge-from="${I(S.id)}" data-edge-to="${I(m.id)}" d="${H}"></path>`)}continue}let x=m.y-m.size/2-4,w=(u+x)/2,k=`M${o.x.toFixed(1)},${u.toFixed(1)} C${o.x.toFixed(1)},${w.toFixed(1)} ${m.x.toFixed(1)},${w.toFixed(1)} ${m.x.toFixed(1)},${x.toFixed(1)}`,A=m.tier==="bridge"?"gi-star-tether is-lineage is-brain-bridge":m.tier==="alert"?"gi-star-tether is-alert":"gi-star-tether is-active",L=c(A,"brain",m.id);g.push(`<path class="${L}" data-edge-from="brain" data-edge-to="${I(m.id)}" d="${k}"></path>`)}this.svg.innerHTML=g.join("")}canvasTarget(e){if(!(e instanceof HTMLElement))return null;let n=e.closest("[data-star-node]");return n?.dataset.starNode?{id:n.dataset.starNode,el:n}:null}onHoverIn(e){let n=this.canvasTarget(e.target);n&&(this.setHoverHighlight(n.id),this.cancelClose(),this.hoverTimer!==void 0&&window.clearTimeout(this.hoverTimer),this.hoverTimer=window.setTimeout(()=>{this.hoverId=n.id,this.renderPopover(n.id),this.positionPopover(n.el)},us))}onHoverOut(e){let n=e.relatedTarget;n instanceof HTMLElement&&n.closest("[data-star-popover]")||(this.hoverTimer!==void 0&&(window.clearTimeout(this.hoverTimer),this.hoverTimer=void 0),this.setHoverHighlight(null),this.scheduleClose())}scheduleClose(){this.closeTimer!==void 0&&window.clearTimeout(this.closeTimer),this.closeTimer=window.setTimeout(()=>this.closePopover(),180)}cancelClose(){this.closeTimer!==void 0&&(window.clearTimeout(this.closeTimer),this.closeTimer=void 0)}onCanvasClick(e){let n=this.canvasTarget(e.target);if(!n){e.target instanceof HTMLElement&&e.target.closest("[data-star-settled-open]")&&(e.preventDefault(),e.stopPropagation(),this.closePopover(),this.onOpenFull?.());return}e.preventDefault(),e.stopPropagation(),this.closePopover(),this.onOpenFull?.(n.id)}onBlankClick(e){this.canvasTarget(e.target)||e.target instanceof HTMLElement&&e.target.closest("[data-star-popover]")||this.closePopover()}closePopover(){this.cancelClose(),this.hoverId=null,this.hoverHighlightId=null,this.hoverRelated=new Set,this.popover.hidden=!0,this.popover.innerHTML="";for(let e of this.nodeRefs.values())e.button.classList.remove("is-hovered","is-related");for(let e of this.gemRefs.values())e.classList.remove("is-hovered","is-related");this.scheduleEdges()}resetTransient(){this.hoverTimer!==void 0&&(window.clearTimeout(this.hoverTimer),this.hoverTimer=void 0),this.closePopover(),this.justSettled.clear()}setHoverHighlight(e){for(let r of this.nodeRefs.values())r.button.classList.remove("is-hovered","is-related");for(let r of this.gemRefs.values())r.classList.remove("is-hovered","is-related");if(this.hoverHighlightId=e&&e!=="brain"?e:null,this.hoverRelated=new Set,!this.hoverHighlightId||!this.state){this.scheduleEdges();return}let n=this.activeNodes(this.state.nodes);if(!n.some(r=>r.id===this.hoverHighlightId)){this.hoverHighlightId=null,this.scheduleEdges();return}let i=Zi(n,this.hoverHighlightId);this.hoverRelated=i;for(let r of i)r===this.hoverHighlightId?(this.nodeRefs.get(r)?.button.classList.add("is-hovered"),this.gemRefs.get(r)?.classList.add("is-hovered")):(this.nodeRefs.get(r)?.button.classList.add("is-related"),this.gemRefs.get(r)?.classList.add("is-related"));this.scheduleEdges()}currentAttempt(e){let n=e.attempts;if(n.length<=1)return{node:e,index:0};let i=n.length-1,r=n[i];return r?{node:{...e,jobId:r.jobId,status:r.status,tone:r.tone,pill:r.pill,orbState:r.orbState,provider:r.provider,model:r.model,elapsedSec:r.elapsedSec,activity:r.activity,gateStatus:r.gateStatus,gates:r.gates,review:r.review,files:r.files,diffStat:r.diffStat,summary:r.summary,finishedAt:r.finishedAt,failure_code:r.failure_code,failure_duration_sec:r.failure_duration_sec,failure_touched_files:r.failure_touched_files,failure_detail:r.failure_detail},index:i}:{node:e,index:i}}renderPopover(e){let n=this.state;if(n){if(e==="brain")this.popover.innerHTML=this.contextPopoverHtml(n.context);else{let i=this.nodeById(e);if(!i){this.popover.hidden=!0;return}let r=this.currentAttempt(i);this.popover.innerHTML=this.nodePopoverHtml(i,r.node)}this.popover.hidden=!1,this.popover.dataset.popId=e}}popoverHead(e){return`<div class="gi-pop-head"><strong>${I(e)}</strong></div>`}relationshipHtml(e){let n=this.state?this.activeNodes(this.state.nodes):[],i=e.dependsOn.map(a=>n.find(s=>s.id===a)).filter(a=>!!a),r=n.filter(a=>a.id!==e.id&&a.dependsOn.includes(e.id));if(i.length===0&&r.length===0)return"";let o=(a,s)=>a.length===0?"":`<div class="gi-pop-rel-group"><span class="gi-pop-section-title">${I(f(s))}</span>${a.map(l=>`<span class="gi-pop-rel"><span>${I(l.title)}</span><em>${I(je(l))}</em></span>`).join("")}</div>`;return`<div class="gi-pop-relations">${o(i,"popover.dependsOn")}${o(r,"popover.blocks")}</div>`}contextPopoverHtml(e){let n=e.totalUsedTokens||e.tokens,i=Math.max(0,Math.min(100,Math.round(e.usedPct))),r=i>=e.criticalPct?"critical":i>=e.warnPct?"warn":"calm",o=e.buckets.length>0?e.buckets.map(l=>`<div class="gi-pop-bucket"><span>${I(Bn(l))}</span><span class="mono">${ct(l.tokens)}</span><span class="gi-pop-bucket-bar"><i style="width:${Math.min(100,l.pct).toFixed(1)}%"></i></span></div>`).join(""):`<div class="gi-pop-empty">${I(f("context.noData"))}</div>`,a=i>=e.warnPct?`<div class="gi-pop-recommend is-${r}">${I(i>=e.criticalPct?f("context.compactCritical"):f("context.compact"))}</div>`:"",s=e.ttlWarningEnabled?`<div class="gi-pop-kv gi-pop-ttl${e.ttlRisk?" is-alert":""}"><span>${I(f("context.ttlRemaining"))}</span><strong class="mono">${e.ttlRemainingSec<=0?I(f("context.ttlExpired")):`${Math.max(0,Math.round(e.ttlRemainingSec/60))}m`}</strong></div>`:"";return`${this.popoverHead(`${f("scorecard.brain")} \xB7 ${f("context.used")} ${i}%`)}
      <div class="gi-pop-kv-grid">
        <div class="gi-pop-kv"><span>${I(f("context.used"))}</span><strong class="mono">${ct(n)} / ${ct(e.windowLimit)}</strong></div>
        <div class="gi-pop-kv"><span>${I(f("context.warnThreshold"))}</span><strong class="mono">${Math.round(e.warnPct)}%</strong></div>
        <div class="gi-pop-kv"><span>${I(f("context.criticalThreshold"))}</span><strong class="mono">${Math.round(e.criticalPct)}%</strong></div>
        ${s}
      </div>
      <div class="gi-pop-section-title">${I(f("context.buckets"))}</div>
      <div class="gi-pop-buckets">${o}</div>
      ${a}`}nodePopoverHtml(e,n){let i=je(n),r=this.nodeNeedsPending(e)||this.nodeNeedsPending(n),o=n.review?`<span class="gi-pop-review is-${n.review.status}">${I(i)}</span>`:"",a=e.attempts.length>1?`<div class="gi-pop-attempts" title="${I(f("graph.runsTitle",{n:e.attempts.length}))}"><em class="mono">${I(f("graph.runs",{n:e.attempts.length}))}</em></div>`:"",s=n.files,l=s.reduce((u,p)=>u+p.additions,0),c=s.reduce((u,p)=>u+p.deletions,0),g=s.length?f("popover.filesSummary",{add:l,del:c,n:s.length}):f("popover.noFiles");return`${this.popoverHead(e.title)}
      ${It(n,"popover")}
      <div class="gi-pop-tags">
        <span class="gi-pill is-${Qi(n.tone)}">${I(i)}</span>
        <span class="gi-pop-executor">${I(n.subtitle||Oe(n.provider))}</span>
        ${o}
        ${e.attemptCount>1?`<span class="gi-pop-attempt-count mono" title="${I(f("graph.runsTitle",{n:e.attemptCount}))}">${I(f("graph.runs",{n:e.attemptCount}))}</span>`:""}
      </div>
      ${r?`<div class="gi-pop-pending"><span class="gi-pop-pending-dot" aria-hidden="true"></span>${I(f("pending.awaitingShort"))}</div>`:""}
      <div class="gi-pop-kv-grid">
        <div class="gi-pop-kv"><span>${I(f("popover.elapsed"))}</span><strong class="mono">${_n(n.elapsedSec)}</strong></div>
        <div class="gi-pop-kv"><span>${I(f("popover.tokens"))}</span><strong class="mono">${ct(n.tokens)}</strong></div>
        <div class="gi-pop-kv"><span>${I(f("popover.cache"))}</span><strong class="mono">${ks(n.cacheHit)}</strong></div>
        <div class="gi-pop-kv"><span>${I(f("popover.model"))}</span><strong class="mono">${I(n.model||Oe(n.provider))}</strong></div>
      </div>
      ${a}
      ${this.relationshipHtml(e)}
      <div class="gi-pop-section-title">${I(f("popover.summary"))}</div>
      <div class="gi-pop-summary">${I(n.summary||n.activity||f("popover.noSummary"))}</div>
      <div class="gi-pop-files-summary"><span>${I(f("popover.files"))}</span><span class="mono">${I(g)}</span></div>`}positionPopover(e){if(this.popover.hidden)return;let n=this.root.getBoundingClientRect();if(!n.width||!n.height)return;let i=e.getBoundingClientRect(),r=this.popover.getBoundingClientRect(),o=r.width||240,a=r.height||200,s=8,l=-n.left+s,c=window.innerWidth-n.left-s,g=-n.top+s,u=window.innerHeight-n.top-s,p=i.left-n.left+i.width/2-o/2,b=i.bottom-n.top+8,h=Math.max(l,c-o);p=Math.min(Math.max(p,l),h);let v=Math.max(g,u-a);b>v&&(b=Math.max(g,i.top-n.top-a-8)),b=Math.min(Math.max(b,g),v),this.popover.style.left=`${p.toFixed(1)}px`,this.popover.style.top=`${b.toFixed(1)}px`}syncTimers(e){if(this.disposed)return;let n=e.some(i=>En(i));n&&this.timerInterval===void 0?this.timerInterval=window.setInterval(()=>this.tickTimers(),1e3):!n&&this.timerInterval!==void 0&&(window.clearInterval(this.timerInterval),this.timerInterval=void 0),this.tickTimers()}tickTimers(){if(this.disposed)return;let e=Date.now(),n=this.activeNodes(this.state?.nodes??[]);for(let[i,r]of this.nodeRefs){let o=n.find(l=>l.id===i);if(!o||this.tierOf(o)==="bridge"||r.timer.hidden)continue;let a=Math.max(0,o.elapsedSec+(En(o)?(e-this.timerAnchor)/1e3:0)),s=_n(a);r.timer.textContent!==s&&(r.timer.textContent=s),r.timer.classList.toggle("is-live",En(o))}}handleKey(e){if(e.key==="Escape")return this.pendingOpen?(this.pendingOpen=!1,this.syncPendingHud(),!0):this.hoverId?(this.closePopover(),!0):!1;if(e.key!=="Enter"&&e.key!==" ")return!1;let i=(document.activeElement instanceof HTMLElement?document.activeElement.closest("[data-star-node]"):null)?.dataset.starNode??this.hoverId??["brain",...this.nodeRefs.keys()][0];return i?(e.preventDefault(),this.closePopover(),this.onOpenFull?.(i),!0):!1}focusCanvas(){this.canvasEl.focus({preventScroll:!0})}};function tr(t){let e=Number(t.headerHeight),n=Number.isFinite(e)&&e>0?e:Math.min(t.height,46);return Math.min(30,n/2)}function On(t,e=1){let n=e;for(let i of t)!Number.isFinite(i.top)||!Number.isFinite(i.height)||(n=Math.max(n,i.top+i.height));return Math.max(1,n)}function nr(t){if(t.attention?.resolved===!0)return!0;let e=(t.status||"").toLowerCase();return/^(completed|succeeded|success|done|cancelled|canceled|archived)$/.test(e)?!0:t.tone==="pass"&&!t.attention?.active}function $n(t){return t.id==="brain"?t.tone==="run"||t.tone==="verify":t.attention?.active===!0?!1:t.tone==="run"||t.tone==="verify"||t.tone==="queued"}function Ss(t){return t.attention?.resolved===!0&&(t.attention.code==="failed"||t.tone==="fail"||/fail|error|cancel/.test((t.status||"").toLowerCase()))}function ir(t){return t>1e11?t/1e3:t}function pt(t){return ir(t.startedAt??t.createdAt??0)}function Cs(t){return $n(t)||t.attention?.active===!0?Number.POSITIVE_INFINITY:ir(t.finishedAt??t.endedAt??pt(t)+Math.max(0,t.elapsedSec))}function Ms(t){if(!nr(t))return!1;let e=(t.status||"").toLowerCase();return/^(completed|succeeded|success|done|cancelled|canceled|failed|error)$/.test(e)||t.tone==="pass"||t.tone==="fail"}function Ts(t){let e=new Map;for(let[o,a]of t)e.set(o,[...new Set(a)]);let n=new Map;for(let[o,a]of e)n.set(o,new Set(a));let i=!0;for(;i;){i=!1;for(let[o,a]of e){let s=n.get(o);for(let l of a){let c=n.get(l);if(c)for(let g of c)s.has(g)||(s.add(g),i=!0)}}}let r=new Map;for(let[o,a]of e){let s=a.filter(l=>{for(let c of a)if(c!==l&&n.get(c)?.has(l)&&!n.get(l)?.has(c))return!1;return!0});r.set(o,s)}return r}function _s(t,e){let n=new Map(t.map(p=>[p.id,p])),i=new Map(t.map(p=>[p.id,[]])),r=new Set,o=(p,b)=>{if(p===b||!n.has(p)||!n.has(b))return;if(b==="brain"){r.add(p);return}let h=i.get(p);h&&!h.includes(b)&&h.push(b)};for(let p of e)o(p.to,p.from);for(let p of t)for(let b of p.dependsOn??[])o(p.id,b);let a=Ts(i),s=n.get("brain"),l=new Set(t.map(p=>p.id)),c=new Set,g=[];s&&(g.push(s),c.add("brain"),l.delete("brain"));let u=p=>pt(p);for(;l.size>0;){let p=[...l].map(v=>n.get(v)).filter(v=>!!v).filter(v=>(a.get(v.id)??[]).every(m=>c.has(m))),b=p.length>0?p:[...l].map(v=>n.get(v)).filter(v=>!!v);b.sort((v,m)=>{let C=u(v)-u(m);return C!==0?C:v.id.localeCompare(m.id)});let h=b[0];if(!h)break;g.push(h),c.add(h.id),l.delete(h.id)}return{ordered:g,dependencies:a,brainChildren:r}}function Es(t){let e=Cs(t);return Number.isFinite(e),e}var Ne=["#38bdf8","#34d399","#f59e0b","#a78bfa","#fb7185","#f97316"];function Rs(t){let e=Math.max(0,Math.trunc(t));return`hsl(${Math.round((205+e*137.508)%360*100)/100}, 78%, 62%)`}function zt(t){let e=(Math.trunc(t)%Ne.length+Ne.length)%Ne.length;return Ne[e]}var Ln=4;function rr(t,e){let{ordered:n,dependencies:i,brainChildren:r}=_s(t,e),o=new Map,a=n.filter(S=>S.id!=="brain"),s=new Map;for(let[S,$]of i)for(let _ of $){let R=s.get(_)??[];R.push(S),s.set(_,R)}let l=new Map,c=new Set(a.map(S=>S.id)),g=new Set,u=0;for(;c.size>0;){let S=a.filter(R=>c.has(R.id)&&(s.get(R.id)??[]).every(H=>g.has(H))),$=S.length>0?S:a.filter(R=>c.has(R.id));$.sort((R,H)=>{let B=pt(H)-pt(R);return B!==0?B:R.id.localeCompare(H.id)});let _=$[0];if(!_)break;l.set(_.id,u),u+=1,g.add(_.id),c.delete(_.id)}let p=S=>l.get(S)??0,b=new Map,h=new Map,v=new Set,m=0,C=0,x=0,w=(S,$,_,R)=>(b.get(S)??[]).every(B=>R&&B.id===R?!0:!Number.isFinite(B.end)||!Number.isFinite($)?!1:_<=B.start+1e-6||$>=B.end-1e-6),k=(S,$,_,R)=>{let H=b.get(S)??[];H.push({id:$,start:_,end:R}),b.set(S,H),m=Math.max(m,S+1)};n.forEach(S=>{let $=S.id==="brain"?a.length:p(S.id),_=pt(S),R=Es(S);if(S.id==="brain"){o.set("brain",{id:"brain",row:a.length,lane:0,parentIds:[],settled:!1,active:$n(S),alert:!1,resolvedFailure:!1,attemptCount:1,colorIndex:0,origin:"trunk",latestParentId:null,startAt:_,endAt:R}),k(0,"brain",Number.NEGATIVE_INFINITY,Number.POSITIVE_INFINITY),h.set(0,"brain");return}let H=(i.get(S.id)??[]).filter(N=>o.has(N)),B=H.map(N=>o.get(N)).filter(N=>N!==void 0&&N.lane>=1),F=B.reduce((N,V)=>N?(V.startAt??0)>=(N.startAt??0)?V:N:V,null),G=H.length>0&&F!==null,K=B.length>=2,z=-1,j=G&&F?F.lane:-1;if(!K&&G&&F&&j>=1){let N=`${F.id}:${j}`;h.get(j)===F.id&&!v.has(N)&&w(j,_,R,F.id)&&(z=j,v.add(N))}if(K){let N=new Set(B.map(V=>V.lane));for(let V of[1,2,3,4])if(!N.has(V)&&w(V,_,R)){z=V;break}if(z<0)for(z=1;N.has(z)||!w(z,_,R);)z+=1;v.add(`${F?.id??""}:${z}`)}else if(z<0){let N=j>=1?j:x>0?x:0,V=N>=1?N%Ln+1:1;for(let Y=0;Y<Ln;Y+=1){let X=(V-1+Y)%Ln+1;if(!(j>=1&&X===j)&&w(X,_,R)){z=X;break}}if(z<0)for(z=1;z===j||!w(z,_,R);)z+=1;j<1&&(x=z),j>=1&&v.add(`${F?.id??""}:${z}`)}let D,ee;if(K){let N=new Set(B.map(X=>X.color??zt(X.colorIndex))),V=C%Ne.length,Y=!1;for(let X=0;X<Ne.length;X+=1){if(!N.has(zt(V))){Y=!0;break}V=(V+1)%Ne.length}if(!Y)for(let X=0;X<4096;X+=1){let re=Rs(X);if(!N.has(re)){ee=re,Y=!0;break}}D=V,C+=1}else F?D=F.colorIndex:(C+=1,D=(C-1)%Ne.length);k(z,S.id,_,R),h.set(z,S.id),o.set(S.id,{id:S.id,row:$,lane:z,parentIds:H,settled:nr(S),active:$n(S),alert:S.attention?.active===!0,resolvedFailure:Ss(S),attemptCount:Math.max(1,S.attemptCount,S.attempts.length),colorIndex:D,...ee?{color:ee}:{},origin:G?"parent":"trunk",latestParentId:F?.id??null,handoff:!1,merge:!1,fanIn:K,startAt:_,endAt:R})});let T=new Map(t.map(S=>[S.id,S]));for(let S of o.values()){let $=T.get(S.id);if(S.id==="brain"||!$||!Ms($))continue;let _=[...o.values()].filter(H=>H.id!==S.id&&H.parentIds.includes(S.id)),R=_.some(H=>H.lane===S.lane||H.fanIn===!0);S.handoff=R,S.merge=!R;for(let H of _)(H.lane===S.lane||H.fanIn===!0)&&(H.handoff=!0)}let A=[],L=new Set,O=(S,$)=>{let _=o.get(S),R=o.get($);if(!_||!R||_.id===R.id)return;let H=`${_.id}\0${R.id}`;if(L.has(H))return;L.add(H);let B=_.id==="brain"?"spawn":_.lane!==R.lane&&(_.id==="review"||R.id==="review")?"cross":"depends";A.push({from:_.id,to:R.id,fromRow:_.row,toRow:R.row,fromLane:_.lane,toLane:R.lane,kind:B})};for(let[S,$]of i)for(let _ of $)O(_,S);for(let S of r)O("brain",S);for(let S of o.values())!S.merge||S.lane===0||A.push({from:S.id,to:S.id,fromRow:S.row,toRow:Math.max(0,S.row-.55),fromLane:S.lane,toLane:0,kind:"merge"});return{nodes:[...o.values()].sort((S,$)=>S.row-$.row),links:A,laneCount:Math.max(1,m),rowCount:n.length,byId:o}}var or=18,ar=13,Ls=12,$s=22,Os=14,As=15,Is=40,Ps=26;function fe(t){return or+t*ar}function ce(t){return t.top+tr(t)}function Hs(t,e){let n=ce(t),i=e.get("brain"),r=Math.max(n+Math.max(Os,$s),t.top+t.height-As);if(!i)return r;let o=ce(i);return Math.min(o,r)}function Ns(t,e,n,i){let r=e-i;if(r<=Is)return gt(t,e,n,i);let o=Math.min(Ps,Math.max(2,r-2)),a=e-o,s=(e+a)/2;return`M${t.toFixed(1)},${e.toFixed(1)} C${t.toFixed(1)},${s.toFixed(1)} ${n.toFixed(1)},${s.toFixed(1)} ${n.toFixed(1)},${a.toFixed(1)} L${n.toFixed(1)},${i.toFixed(1)}`}function sr(t,e){if(t.lane<=0||t.origin!=="trunk")return null;let n=e.get(t.id);if(!n)return null;let i=fe(0),r=fe(t.lane),o=Hs(n,e),a=ce(n);return{fromX:i,fromY:o,toX:r,toY:a,d:Ns(i,o,r,a)}}var zs=18,Fs=6;function lr(t,e){let n=ce(t),i=tr(t),r=Math.min(24,Math.max(zs,i-4)),o=n-r,a=Math.max(Fs,t.top+2);return Math.max(a,Math.min(n-2,o))}function dr(t,e){let n=e.get(t.from);if(!n)return null;let i=fe(t.fromLane),r=fe(t.toLane),o=ce(n),a=lr(n,e.get("brain"));return{fromX:i,fromY:o,toX:r,toY:a,d:gt(i,o,r,a)}}var Bs=30,Ds=34;function An(t,e,n,i,r,o){let a=Math.abs(i-e);if(!(Math.abs(o-r)>=2||a>48))return gt(t,e,n,i);let l=Math.min(Ds,Math.max(Bs,a*.4)),c=Math.max(4,Math.min(l,a-4)),g=i+(e>i?c:-c),u=(g+i)/2;return`M${t.toFixed(1)},${e.toFixed(1)} L${t.toFixed(1)},${g.toFixed(1)} C${t.toFixed(1)},${u.toFixed(1)} ${n.toFixed(1)},${u.toFixed(1)} ${n.toFixed(1)},${i.toFixed(1)}`}function cr(t,e){if(t.kind==="merge"||t.kind==="spawn"||t.from===t.to||t.fromLane===t.toLane)return null;let n=e.get(t.from),i=e.get(t.to);if(!n||!i)return null;let r=fe(t.fromLane),o=ce(n),a=fe(t.toLane),s=ce(i);return{fromX:r,fromY:o,toX:a,toY:s,d:An(r,o,a,s,t.fromRow,t.toRow)}}function pr(t,e,n=1){return On(t,n)}function gr(t){return Math.max(48,or*2+Math.max(0,t-1)*ar)}function In(t,e,n){let i=n.get(t.id);if(!i)return null;let r=ce;if(t.origin==="trunk"||t.parentIds.length===0)return{parentId:null,parentY:r(i),elbow:0};let o=t.parentIds.map(u=>({id:u,row:n.get(u)})).filter(u=>u.row!==void 0);if(o.length===0)return{parentId:null,parentY:i.top,elbow:0};let a=o.reduce((u,p)=>r(p.row)>r(u.row)?p:u),s=r(a.row),l=r(i),g=e.get(a.id)?.lane===t.lane?0:Math.min(Ls,Math.max(0,s-l-4));return{parentId:a.id,parentY:s,elbow:g}}function ur(t,e){if(t.length===0)return[];let n=new Map(t.map(p=>[p.id,p])),i=new Map(e.nodes.map(p=>[p.id,p])),r=p=>ce(p),o=t[t.length-1],a=n.get("brain"),s=r(a||o),l=t[0],c=r(l);for(let p of e.links??[]){if(p.kind!=="merge"||p.toLane!==0)continue;let b=n.get(p.from);if(!b)continue;let h=lr(b,a);h<c&&(c=h)}let g=Math.max(c,s),u=[{lane:0,top:c,bottom:g,kind:"trunk",colorIndex:0}];for(let p of e.nodes){if(p.lane===0||p.fanIn)continue;let b=n.get(p.id);if(!b||b.height<=0)continue;let h=In(p,i,n);if(!h)continue;let v=h.parentY-h.elbow,m=r(b),C=Math.min(v,m),x=Math.max(v,m);x-C<=.5||u.push({lane:p.lane,top:C,bottom:x,kind:"branch",colorIndex:p.colorIndex,...p.color?{color:p.color}:{}})}return u}function gt(t,e,n,i){let r=(e+i)/2;return`M${t.toFixed(1)},${e.toFixed(1)} C${t.toFixed(1)},${r.toFixed(1)} ${n.toFixed(1)},${r.toFixed(1)} ${n.toFixed(1)},${i.toFixed(1)}`}function hr(t,e){let n=new Set(t);return n.has(e)?n.delete(e):n.add(e),n}var Gs={idle:"graph.brainIdle",working:"graph.brainWorking",warning:"graph.brainWarning",error:"graph.brainError"},js={idle:"",working:" is-run",warning:" is-warn",error:" is-fail"},qs={tests:"graph.check.tests",typecheck:"graph.check.typecheck",build:"graph.check.build",lint:"graph.check.lint",diff_scope:"graph.check.diffScope"},Ws={unit:"tests",type:"typecheck",build:"build",scope:"diff_scope"};function Us(t){let e=(t.name||Ws[t.key]||t.key).trim().toLowerCase(),n=qs[e];if(!n)return t.label;let i=f(n);return i===n?t.label:i}function Vs(t){return{label:f(Gs[t]??"graph.brainIdle"),className:js[t]??""}}function fr(t){return t.attention.active?f("status.attention"):t.attention.resolved?t.attention.resolvedBy==="retry"?f("status.retry"):t.attention.resolvedBy==="downstream"?f("status.brainFixed"):t.attention.resolvedBy==="superseded"?f("status.superseded"):t.attention.resolvedBy==="dismissed"?f("status.archived"):t.attention.resolvedBy==="brain"?f("status.brainResolved"):t.attention.resolvedBy==="batch_progressed"?f("status.batchProgressed"):f("status.resolved"):t.review?.status==="approved"?t.review.crossReviewed?f("status.crossApproved"):f("status.approved"):t.review?.status==="rejected"?t.review.crossReviewed?f("status.crossRejected"):f("status.changesRequested"):t.review?.status==="pending"?f("status.pendingReview"):t.tone==="run"?f("status.running"):t.tone==="verify"?f("status.verifying"):t.tone==="queued"?f("status.queued"):t.tone==="pass"?f("status.succeeded"):t.tone==="fail"?f("status.failed"):t.tone==="warn"?f("status.attention"):t.status||f("common.unknown")}function Js(t){let e=Math.max(0,Math.floor(t));return e>=3600?`${Math.floor(e/3600)}h${String(Math.floor(e%3600/60)).padStart(2,"0")}m`:e>=60?`${Math.floor(e/60)}m${String(e%60).padStart(2,"0")}s`:`${e}s`}function Ks(t){if(!Number.isFinite(t)||t<=0)return"";let e=new Date(t*1e3),n=i=>String(i).padStart(2,"0");return`${e.getFullYear()}-${n(e.getMonth()+1)}-${n(e.getDate())} ${n(e.getHours())}:${n(e.getMinutes())}:${n(e.getSeconds())}`}function Ys(t,e,n){if(!Number.isFinite(t)||t<=0)return"";let i=Number.isFinite(e)&&e>0?e:Date.now()/1e3,r=String(n).toLowerCase().startsWith("zh"),o=Math.max(0,i-t);if(o<60)return r?"\u521A\u521A":"just now";if(o<3600){let g=Math.floor(o/60);return r?`${g}\u5206\u949F\u524D`:`${g}m ago`}if(o<86400){let g=Math.floor(o/3600);return r?`${g}\u5C0F\u65F6\u524D`:`${g}h ago`}let a=new Date(t*1e3),s=new Date(i*1e3),l=g=>String(g).padStart(2,"0"),c=`${l(a.getHours())}:${l(a.getMinutes())}`;return a.getFullYear()===s.getFullYear()?`${l(a.getMonth()+1)}-${l(a.getDate())} ${c}`:`${a.getFullYear()}-${l(a.getMonth()+1)}-${l(a.getDate())} ${c}`}function Xs(t){if(t.attention?.resolved===!0)return!0;let e=(t.status||"").toLowerCase();return/^(completed|succeeded|success|done|cancelled|canceled|archived)$/.test(e)?!0:t.tone==="pass"&&!t.attention?.active}function Zs(t){if(t.attention?.active===!0)return!1;let e=(t.status||"").toLowerCase();return/^(running|queued|pending|starting|in_progress|verifying)$/.test(e)?!0:t.tone==="run"||t.tone==="verify"||t.tone==="queued"}function Qs(t){return Xs(t)?t.endedAt??t.finishedAt??t.startedAt??t.createdAt??0:Zs(t)?t.startedAt??t.createdAt??0:t.endedAt??t.finishedAt??t.startedAt??t.createdAt??0}function mr(t){return t.reduce((e,n)=>({add:e.add+n.additions,del:e.del+n.deletions}),{add:0,del:0})}function el(t,e){if(t.attempts.length<=1)return{node:t,index:0};let n=t.attempts.length-1,i=Math.min(Math.max(0,e.get(t.id)??n),n),r=t.attempts[i];return r?{node:{...t,jobId:r.jobId,status:r.status,tone:r.tone,pill:r.pill,orbState:r.orbState,provider:r.provider,model:r.model,elapsedSec:r.elapsedSec,activity:r.activity,gateStatus:r.gateStatus,gates:r.gates,review:r.review,files:r.files,diffStat:r.diffStat,summary:r.summary,finishedAt:r.finishedAt,failure_code:r.failure_code,failure_duration_sec:r.failure_duration_sec,failure_touched_files:r.failure_touched_files,failure_detail:r.failure_detail},index:i}:{node:t,index:n}}function tl(t){return t.files.length===0?`<div class="gi-graph-muted">${E(f("popover.noFiles"))}</div>`:`<div class="gi-graph-files">${t.files.map(e=>`<button class="gi-graph-file" type="button" data-graph-file="${E(e.path)}" title="${E(f("popover.openFile"))}">
          <span class="gi-graph-fpath">${E(e.path)}</span>
          <span class="diff-add">+${e.additions}</span>
          <span class="diff-del">-${e.deletions}</span>
        </button>`).join("")}</div>`}function nl(t){let e=t.gates.filter(n=>n.status!=="missing");return e.length===0?`<div class="gi-graph-muted">${E(f("graph.noChecks"))}</div>`:`<div class="gi-graph-checks">${e.map(n=>`<span class="gi-graph-check is-${n.status}">${n.status==="pass"?"\u2713":n.status==="fail"?"\u2715":"!"} ${E(Us(n))}</span>`).join("")}</div>`}function il(t,e){return t.attempts.length<=1?"":`<div class="gi-graph-attempts"><span>${E(f("popover.attempts"))}</span>${t.attempts.map((n,i)=>`<button class="gi-graph-attempt${i===e?" is-active":""}" type="button" data-graph-attempt="${i}" data-graph-attempt-job="${E(n.jobId)}" title="${E(n.pill||n.status)}">${E(f("graph.runLabel",{n:i+1}))}</button>`).join("")}</div>`}function rl(t,e){return t.files.length===0?`<div class="gi-graph-muted">${E(f("popover.noFiles"))}</div>`:`<button class="gi-graph-files-toggle" type="button" data-graph-files-toggle="${E(t.id)}" aria-expanded="${e}">
      <span>${E(f("graph.filesToggle",{n:t.files.length}))}</span>
      <span aria-hidden="true">${e?"\u25BE":"\u25B8"}</span>
    </button>`}function ol(t,e,n,i){let r=mr(t.files),o=t.attention.active&&t.jobId?`<button class="gi-btn is-danger" type="button" data-graph-dismiss="${E(t.jobId)}">${E(f("popover.dismiss"))}</button>`:t.attention.resolved?`<span class="gi-graph-resolved">${E(fr(t))}</span>`:"";return`<div class="gi-graph-accordion" data-graph-accordion ${n?"":"hidden"}>
    ${It(t,"graph")}
    <p class="gi-graph-summary">${E(t.summary||t.activity||f("popover.noSummary"))}</p>
    ${nl(t)}
    ${il(t,e)}
    <div class="gi-graph-section-title">${E(f("graph.files"))} <span class="mono">+${r.add} -${r.del}</span></div>
    ${rl(t,i)}
    ${i?tl(t):""}
    <div class="gi-graph-actions">${o}</div>
  </div>`}function al(t,e,n){let i=new Map(e.map(c=>[c.id,c])),r=[],o=[],a=new Set,s=(c,g)=>`${c}\0${g}`,l=(c,g)=>{let u=s(c,g);return a.has(u)?!1:(a.add(u),!0)};for(let c of t.nodes){let g=c.origin==="trunk";if(c.lane<=0||!g||c.fanIn)continue;let u=sr(c,i);u&&l("brain",c.id)&&(r.push(`<path class="gi-lane-link is-fork" d="${u.d}" style="--lane-color:${n(c.lane,c.colorIndex,c.color)}"></path>`),o.push(`<circle class="gi-lane-fork-dot" cx="${u.fromX}" cy="${u.fromY.toFixed(1)}" r="2.2" style="--lane-color:${n(0)}"></circle>`))}for(let c of ur(e,t)){let g=fe(c.lane),u=c.kind==="trunk";r.push(`<line class="gi-lane-line${u?" is-trunk":" is-branch"}" x1="${g}" y1="${c.top.toFixed(1)}" x2="${g}" y2="${c.bottom.toFixed(1)}" style="--lane-color:${n(c.lane,c.colorIndex,c.color)}"></line>`)}for(let c of t.links){if(c.kind==="spawn")continue;let g=i.get(c.to);if(!g)continue;if(c.kind==="merge"){let x=dr(c,i);if(!x||!l(c.from,c.from))continue;r.push(`<path class="gi-lane-link is-merge" d="${x.d}" style="--lane-color:${n(0)}"></path>`),r.push(`<circle class="gi-lane-merge-dot" cx="${x.toX}" cy="${x.toY.toFixed(1)}" r="2.4" style="--lane-color:${n(0)}"></circle>`);continue}let u=i.get(c.from);if(!u)continue;let p=ce(u),b=t.byId.get(c.to);if(b?.fanIn){let x=cr(c,i);if(!x||!l(c.from,c.to))continue;r.push(`<path class="gi-lane-link is-${c.kind}" d="${x.d}" style="--lane-color:${n(c.toLane,b.colorIndex,b.color)}"></path>`);continue}if(c.fromLane===c.toLane||!l(c.from,c.to))continue;let h=fe(c.fromLane),v=fe(c.toLane),m=ce(g),C=b?In(b,t.byId,i):null;if(C?.parentId===c.from){let x=p-C.elbow;if(p-x<=.5){a.delete(s(c.from,c.to));continue}let w=`gi-lane-link is-${c.kind}`;r.push(`<path class="${w}" d="${gt(h,p,v,x)}" style="--lane-color:${n(c.toLane,b?.colorIndex,b?.color)}"></path>`);continue}r.push(`<path class="gi-lane-link is-${c.kind}" d="${An(h,p,v,m,c.fromRow,c.toRow)}" style="--lane-color:${n(c.toLane,b?.colorIndex,b?.color)}"></path>`)}return r.push(...o),r}var Ft=class{root;adapter;onNotify;body;svg;rowsHost;empty;open=new Set;filesOpen=new Set;attempts=new Map;state=null;lang="zh";assignment=null;frame=0;disposed=!1;resizeObserver=null;onRowsClick=e=>{this.onClick(e)};onRootKeyDown=e=>{if(e.key==="Escape")for(let n of this.rowsHost.querySelectorAll("[data-graph-row].is-open"))n.dataset.graphRow&&(this.open.delete(n.dataset.graphRow),this.syncOpenState(n.dataset.graphRow))};constructor(e,n={}){this.root=e,this.adapter=n.adapter,this.onNotify=n.onNotify,e.classList.add("gi-git-graph"),e.innerHTML=`
      <div class="gi-graph-body" data-graph-body>
        <svg class="gi-graph-svg" data-graph-svg aria-hidden="true"></svg>
        <div class="gi-graph-rows" data-graph-rows></div>
      </div>
      <div class="gi-graph-empty" data-graph-empty hidden>${E(f("graph.empty"))}</div>`,this.body=e.querySelector("[data-graph-body]"),this.svg=e.querySelector("[data-graph-svg]"),this.rowsHost=e.querySelector("[data-graph-rows]"),this.empty=e.querySelector("[data-graph-empty]"),this.rowsHost.addEventListener("click",this.onRowsClick),this.root.addEventListener("keydown",this.onRootKeyDown),typeof ResizeObserver=="function"&&(this.resizeObserver=new ResizeObserver(()=>this.scheduleDraw()),this.resizeObserver.observe(this.rowsHost))}dispose(){this.disposed=!0,this.frame!==0&&(window.cancelAnimationFrame(this.frame),this.frame=0),this.resizeObserver?.disconnect(),this.resizeObserver=null,this.rowsHost.removeEventListener("click",this.onRowsClick),this.root.removeEventListener("keydown",this.onRootKeyDown)}resetTransient(){this.open.clear(),this.filesOpen.clear(),this.attempts.clear()}update(e){if(this.disposed)return;this.state=e,this.lang=We();let n=e.nodes;this.assignment=rr(n,e.edges);let i=new Map(n.map(a=>[a.id,a])),r=(this.assignment?.nodes??[]).map(a=>i.get(a.id)).filter(a=>!!a),o=r.length>0?r:n;this.empty.hidden=n.length>0,this.empty.textContent=f("graph.empty"),this.body.hidden=n.length===0,this.rowsHost.innerHTML=o.map(a=>this.renderRow(a,this.assignment?.byId.get(a.id)?.lane??0,e.brain.state)).join("");for(let a of this.open)this.syncOpenState(a);this.scheduleDraw()}renderRow(e,n,i){let r=this.open.has(e.id),o=el(e,this.attempts),a=o.node,s=mr(a.files),l=this.assignment?.byId.get(e.id),c=e.id==="brain",g=Qs(a),u=g>0?Ys(g,Date.now()/1e3,this.lang):"",p=g>0?Ks(g):"",b=c?Vs(i):null,h=b?.label??fr(a),v=b?`gi-graph-status is-brain${b.className}`:`gi-graph-status is-${a.tone}${e.attention.active?" is-alert":""}`;return`<div class="${["gi-graph-row",r?"is-open":"",c?"is-brain":"",l?.active?"is-active":"",l?.alert&&!c?"is-alert":"",l?.resolvedFailure?"is-resolved-failure":"",l?.settled?"is-settled":""].filter(Boolean).join(" ")}" data-graph-row="${E(e.id)}" data-graph-lane="${n}" style="--graph-lane:${n}">
      <button class="gi-graph-row-head" type="button" data-graph-toggle="${E(e.id)}" aria-expanded="${r}">
        <span class="gi-graph-title" title="${E(e.title)}">${E(c?f("graph.trunk"):e.title)}</span>
        <span class="gi-graph-chevron" aria-hidden="true">${r?"\u25B4":"\u25BE"}</span>
        <span class="gi-graph-meta">
          <span class="gi-graph-engine" data-provider="${E(e.provider)}" title="${E(Oe(e.provider))}">${E(e.subtitle||Oe(e.provider))}</span>
          <span class="${v}">${E(h)}</span>
          <span class="gi-graph-elapsed mono">${Js(a.elapsedSec)}</span>
          ${u?`<span class="gi-graph-time mono" title="${E(p)}">${E(u)}</span>`:""}
          <span class="gi-graph-diff mono">+${s.add} <em>-${s.del}</em></span>
          ${e.attemptCount>1?`<span class="gi-graph-retry mono" title="${E(f("graph.runsTitle",{n:e.attemptCount}))}">${E(f("graph.runs",{n:e.attemptCount}))}</span>`:""}
        </span>
      </button>
      ${ol(a,o.index,r,this.filesOpen.has(e.id))}
    </div>`}revealTask(e){if(this.disposed)return;this.open.add(e),this.syncOpenState(e);let n=this.rowsHost.querySelector(`[data-graph-row="${CSS.escape(e)}"]`);n&&(n.classList.add("is-revealed"),window.setTimeout(()=>n.classList.remove("is-revealed"),1600),this.scheduleDraw(),n.scrollIntoView({behavior:"smooth",block:"nearest"}))}syncOpenState(e){let n=this.rowsHost.querySelector(`[data-graph-row="${CSS.escape(e)}"]`);if(!n)return;let i=this.open.has(e);n.classList.toggle("is-open",i);let r=n.querySelector("[data-graph-toggle]");r&&r.setAttribute("aria-expanded",String(i));let o=n.querySelector("[data-graph-accordion]");o&&(o.hidden=!i);let a=n.querySelector(".gi-graph-chevron");a&&(a.textContent=i?"\u25B4":"\u25BE"),this.scheduleDraw()}scheduleDraw(){this.disposed||this.frame!==0||(this.frame=window.requestAnimationFrame(()=>{this.frame=0,this.draw()}))}rowMetrics(){let e=this.rowsHost.getBoundingClientRect().top;return[...this.rowsHost.querySelectorAll("[data-graph-row]")].map(n=>{let i=n.getBoundingClientRect(),o=n.querySelector("[data-graph-row-head]")?.getBoundingClientRect();return{id:n.dataset.graphRow??"",top:i.top-e,height:i.height,headerHeight:o&&o.height>0?o.height:void 0}})}draw(){if(this.disposed)return;let e=this.assignment;if(!e)return;let n=this.rowMetrics(),i=new Map(n.map(c=>[c.id,c])),r=Math.max(1,this.rowsHost.scrollHeight||this.rowsHost.clientHeight,On(n),pr(n,e)),o=gr(e.laneCount);this.body.style.setProperty("--graph-track-width",`${o}px`),this.svg.setAttribute("width",String(o)),this.svg.setAttribute("height",String(r)),this.svg.setAttribute("viewBox",`0 0 ${o} ${r}`);let a=(c,g,u)=>c===0?"var(--gi-accent, #60a5fa)":u||zt(g??c-1),s=al(e,n,a),l=new Map;for(let c of e.nodes){let g=i.get(c.id);if(!g)continue;let u=ce(g);l.set(c.id,u);let p=fe(c.lane),b=c.id==="brain"?5.5:c.alert?4.5:c.settled?3.4:4,h=["gi-lane-node",c.id==="brain"?"is-brain":"",c.active?"is-active":"",c.alert?"is-alert":"",c.settled?"is-settled":"",c.resolvedFailure?"is-resolved-failure":""].filter(Boolean).join(" ");s.push(`<circle class="${h}" cx="${p}" cy="${u.toFixed(1)}" r="${b}" style="--lane-color:${a(c.lane,c.colorIndex,c.color)}"></circle>`),c.active&&s.push(`<circle class="gi-lane-pulse" cx="${p}" cy="${u.toFixed(1)}" r="${b+3.5}" style="--lane-color:${a(c.lane,c.colorIndex,c.color)}"></circle>`),c.alert&&s.push(`<circle class="gi-lane-alert-ring" cx="${p}" cy="${u.toFixed(1)}" r="${b+3}" style="--lane-color:${a(c.lane,c.colorIndex,c.color)}"></circle>`)}this.svg.innerHTML=s.join("")}async onClick(e){let n=e.target;if(!(n instanceof HTMLElement))return;let i=n.closest("[data-graph-toggle]");if(i?.dataset.graphToggle){e.preventDefault();let l=i.dataset.graphToggle,c=hr(this.open,l);this.open.clear();for(let g of c)this.open.add(g);this.syncOpenState(l);return}let r=n.closest("[data-graph-files-toggle]");if(r?.dataset.graphFilesToggle){e.preventDefault();let l=r.dataset.graphFilesToggle;this.filesOpen.has(l)?this.filesOpen.delete(l):this.filesOpen.add(l),this.open.add(l),this.rerenderRow(l);return}let o=n.closest("[data-graph-attempt]");if(o?.dataset.graphAttempt!==void 0){let c=o.closest("[data-graph-row]")?.dataset.graphRow,g=Number(o.dataset.graphAttempt);c&&Number.isFinite(g)&&(this.attempts.set(c,g),this.open.add(c),this.rerenderRow(c));return}let a=n.closest("[data-graph-file]");if(a?.dataset.graphFile){let l=a.closest("[data-graph-row]"),c=l?.dataset.graphRow?this.state?.nodes.find(u=>u.id===l.dataset.graphRow):null,g=c?.effectiveCwd||c?.projectRoot||this.state?.context.activeProjectRoot||this.state?.projectRoot||null;try{this.adapter?.openFile?await this.adapter.openFile(a.dataset.graphFile,g):this.adapter?.openFileDiff&&await this.adapter.openFileDiff(a.dataset.graphFile)}catch{}return}let s=n.closest("[data-graph-dismiss]");if(s?.dataset.graphDismiss&&this.adapter?.dismissAttention){s.setAttribute("disabled","");try{await this.adapter.dismissAttention(s.dataset.graphDismiss),this.onNotify?.(f("popover.attentionResolved"))}catch{s.removeAttribute("disabled")}}}rerenderRow(e){this.lang=We();let n=this.state?.nodes.find(s=>s.id===e),i=this.rowsHost.querySelector(`[data-graph-row="${CSS.escape(e)}"]`);if(!n||!i)return;let r=this.assignment?.byId.get(e)?.lane??0,o=document.createElement("div");o.innerHTML=this.renderRow(n,r,this.state?.brain.state??"idle");let a=o.firstElementChild;a&&(i.replaceWith(a),this.syncOpenState(e))}};function sl(t){let e=t?.settings?.language;return e==="zh"||e==="en"?e:"auto"}function br(t){return t==="auto"||t==="zh"||t==="en"?t:null}function vr(t){return f(`settings.granularity.hint.${t}`)}function ll(){return(typeof document<"u"?document.documentElement.dataset.theme:"")==="light"?f("settings.appearance.light"):f("settings.appearance.dark")}function ze(t,e,n=""){return`<section class="gi-settings-section">${n}<div class="gi-settings-section-head"><h3>${E(t)}</h3></div>${e}</section>`}function dl(t){let e=t.envOverrides?.delegationGranularity,n=["coarse","balanced","fine"].map(r=>`<button class="gi-seg-btn${t.delegationGranularity===r?" is-active":""}" type="button" role="radio" aria-checked="${t.delegationGranularity===r}" aria-disabled="${!!e}" data-gran-opt="${r}"${e?" disabled":""}>${E(f(`settings.granularity.${r}`))}</button>`).join(""),i=e?f("settings.env.locked",{env:e}):vr(t.delegationGranularity);return ze(f("settings.granularity.title"),`<div class="gi-seg-control" role="radiogroup" data-env-locked="${E(e??"")}">${n}</div>
     <p class="gi-settings-hint" data-gran-hint>${E(i)}</p>`)}function cl(t){return ze(f("settings.context.title"),`<div class="gi-range-row">
      <label for="gi-warn-pct">${E(f("settings.context.warn"))}</label>
      <input id="gi-warn-pct" type="range" min="30" max="90" step="1" value="${t.contextWarnPct}" data-range="warn" />
      <output class="mono" data-output="warn">${t.contextWarnPct}%</output>
    </div>
    <div class="gi-range-row">
      <label for="gi-critical-pct">${E(f("settings.context.critical"))}</label>
      <input id="gi-critical-pct" type="range" min="40" max="98" step="1" value="${t.contextCriticalPct}" data-range="critical" />
      <output class="mono" data-output="critical">${t.contextCriticalPct}%</output>
    </div>
    <p class="gi-settings-hint">${E(f("settings.context.hint"))}</p>`)}function pl(t){return ze(f("settings.ttl.title"),`<div class="gi-settings-line">
      <span>${E(f("settings.ttl.enable"))}</span>
      <button class="gi-switch${t.ttlWarningEnabled?" is-on":""}" type="button" role="switch" aria-checked="${t.ttlWarningEnabled}" data-setting="ttl"><span></span></button>
    </div>
    <div class="gi-range-row">
      <label for="gi-ttl-minutes">${E(f("settings.ttl.minutes"))}</label>
      <input id="gi-ttl-minutes" type="range" min="1" max="30" step="1" value="${t.ttlWarningMinutes}" data-range="ttl-minutes" ${t.ttlWarningEnabled?"":"disabled"} />
      <output class="mono" data-output="ttl-minutes">${t.ttlWarningMinutes}m</output>
    </div>
    <p class="gi-settings-hint">${E(f("settings.ttl.hint"))}</p>`)}function gl(t){let e=t.settings.envOverrides?.defaultExecutor,i=(t.executors.length>0?t.executors:["dsh","claude","codex"].map(o=>({name:o,available:!1,path:"",version:"",isDefault:o===t.settings.defaultExecutor}))).map(o=>{let a=o.name===t.settings.defaultExecutor,s=o.name==="dsh"?"DSH":o.name==="claude"?"Claude Code":o.name==="codex"?"Codex":o.name,l=a?`<span class="gi-agent-default is-active" data-executor-active="${E(o.name)}" title="${E(f("settings.agents.defaultActive"))}" aria-label="${E(f("settings.agents.defaultActive"))}">${E(f("settings.agents.defaultActive"))}</span>`:`<button class="gi-agent-default is-action" type="button" data-executor="${E(o.name)}" ${o.available&&!e?"":"disabled"} aria-pressed="false">${E(f("settings.agents.setDefault"))}</button>`;return`<div class="gi-agent-row${o.available?"":" is-missing"}" data-executor-row="${E(o.name)}">
        <span class="gi-agent-dot${o.available?" is-on":""}" aria-hidden="true"></span>
        <span class="gi-agent-name">${E(s)}</span>
        <span class="gi-badge${o.available?" is-ok":" is-muted"}">${E(o.available?f("settings.agents.available"):f("settings.agents.unavailable"))}</span>
        <span class="gi-agent-version mono">${o.version?`${E(f("settings.agents.version"))} ${E(o.version)}`:""}</span>
        ${l}
      </div>`}).join(""),r=e?f("settings.env.locked",{env:e}):f("settings.agents.defaultHint");return ze(f("settings.agents.title"),`<div class="gi-agent-list">${i}</div>
     <div class="gi-agent-foot" data-env-locked="${E(e??"")}">
      <span class="gi-settings-hint">${E(r)}</span>
      <button class="gi-btn gi-settings-secondary" type="button" data-probe>${E(f("common.recheck"))}</button>
     </div>`)}function ul(t){let e=t.sidebarTitleStatus!==!1,n=t.envOverrides?.sidebarTitleStatus;return ze(f("settings.sidebar.title"),`<div class="gi-settings-line gi-settings-sidebar-title">
      <span>${E(f("settings.sidebar.toggle"))}</span>
      <button class="gi-switch${e?" is-on":""}" type="button" role="switch" aria-checked="${e}" data-setting="sidebar-title" aria-label="${E(f("settings.sidebar.toggle"))}"${n?" disabled":""}><span></span></button>
    </div>
    <p class="gi-settings-hint">${E(n?f("settings.env.locked",{env:n}):f("settings.sidebar.hint"))}</p>`)}function hl(t){let e=t.developerToolsEnabled===!0;return ze(f("settings.developer.title"),`<div class="gi-settings-line gi-settings-developer">
      <span>${E(f("settings.developer.showTabs"))}</span>
      <button class="gi-switch${e?" is-on":""}" type="button" role="switch" aria-checked="${e}" data-setting="developer-tools" aria-label="${E(f("settings.developer.showTabs"))}"><span></span></button>
    </div>
    <p class="gi-settings-hint">${E(f("settings.developer.hint"))}</p>`)}function fl(t){let n=[{value:"auto",label:f("settings.language.auto")},{value:"zh",label:f("settings.language.zh")},{value:"en",label:f("settings.language.en")}].map(i=>`<button class="gi-seg-btn${t.language===i.value?" is-active":""}" type="button" role="radio" aria-checked="${t.language===i.value}" data-language="${i.value}">${E(i.label)}</button>`).join("");return ze(f("settings.language.title"),`<div class="gi-seg-control" role="radiogroup">${n}</div>
     <p class="gi-settings-hint">${E(f("settings.language.hint"))}</p>`)}function ml(t){let e={delegationGranularity:"balanced",defaultExecutor:"dsh",contextWarnPct:60,contextCriticalPct:80,ttlWarningEnabled:!0,ttlWarningMinutes:5,language:"auto",theme:"auto",developerToolsEnabled:!1,sidebarTitleStatus:!0,envOverrides:{}},n=t?.settings??e,i=t??{settings:n,executors:[]};return`<div class="gi-settings-panel" data-settings-view role="dialog" aria-modal="true" aria-label="${E(f("settings.title"))}">
    <header class="gi-settings-top">
      <button class="gi-settings-back" type="button" data-settings-back>${E(f("view.back"))}</button>
      <div class="gi-settings-title">
        <strong>${E(f("settings.title"))}</strong>
        <span>${E(f("settings.subtitle"))}</span>
      </div>
    </header>
    <div class="gi-settings-body">
      ${ze(f("settings.appearance.title"),`<div class="gi-appearance-auto" data-appearance-auto>
          <span class="gi-theme-dot" aria-hidden="true"></span>
          <span>${E(f("settings.appearance.auto",{theme:ll()}))}</span>
        </div>
        <p class="gi-settings-hint">${E(f("settings.appearance.hint"))}</p>`)}
      ${dl(n)}
      ${cl(n)}
      ${pl(n)}
      ${gl(i)}
      ${fl(n)}
      ${ul(n)}
      ${hl(n)}
    </div>
  </div>`}var Pn=4e3,Bt={delegation_granularity:"delegationGranularity",default_executor:"defaultExecutor",developer_tools_enabled:"developerToolsEnabled",context_warn_pct:"contextWarnPct",context_critical_pct:"contextCriticalPct",ttl_warning_enabled:"ttlWarningEnabled",ttl_warning_minutes:"ttlWarningMinutes",language:"language",theme:"theme",sidebar_title_status:"sidebarTitleStatus"};function bl(t,e,n=Date.now(),i=Pn,r=!1){if(e.size===0)return t;let o={...t},a=!1;for(let[s,l]of e)!r&&n-l.at>=i||(o[s]=l.value,a=!0);return a?o:t}var Dt=class{host;options;state=null;open=!1;signature="";warnPct=60;criticalPct=80;mutating=0;mutationSequence=0;fieldGeneration=new Map;optimistic=new Map;unsubscribeLanguage;constructor(e,n){this.host=e,this.options=n,this.host.hidden=!0,this.host.addEventListener("click",i=>{this.onClick(i)}),this.host.addEventListener("input",i=>this.onInput(i)),this.host.addEventListener("change",i=>{this.onChange(i)}),this.unsubscribeLanguage=mt(()=>{this.open&&(this.signature="",this.render())})}dispose(){this.unsubscribeLanguage()}get isOpen(){return this.open}show(e){this.open=!0,this.host.hidden=!1,this.update(e),this.host.querySelector("[data-settings-back]")?.focus({preventScroll:!0})}hide(){this.open=!1,this.host.hidden=!0}toggle(e){this.open?this.hide():this.show(e)}guardState(e){if(!e)return e;let n=Date.now(),i=bl(e.settings,this.optimistic,n,Pn,this.mutating>0);for(let[r,o]of this.optimistic){let a=JSON.stringify(e.settings[r])===JSON.stringify(o.value),s=this.mutating===0&&n-o.at>=Pn;(a||s)&&this.optimistic.delete(r)}return i===e.settings?e:{...e,settings:i}}update(e){this.state=this.guardState(e),this.render()}render(){if(!this.open)return;this.warnPct=this.state?.settings.contextWarnPct??this.warnPct,this.criticalPct=this.state?.settings.contextCriticalPct??this.criticalPct;let e=JSON.stringify({settings:this.state?.settings??null,executors:this.state?.executors??null,theme:typeof document<"u"?document.documentElement.dataset.theme??"":""});e!==this.signature&&(this.signature=e,this.host.innerHTML=ml(this.state))}markOptimistic(e){let n=Date.now();for(let[i,r]of Object.entries(e)){let o=Bt[i];o&&this.optimistic.set(o,{value:r,at:n})}if(this.state){let i={...this.state.settings};for(let[r,o]of Object.entries(e)){let a=Bt[r];a&&(i[a]=o)}this.state={...this.state,settings:i}}this.signature="",this.render()}values(){let e=this.host.querySelector('[data-range="warn"]'),n=this.host.querySelector('[data-range="critical"]');return Et(Number(e?.value??this.warnPct),Number(n?.value??this.criticalPct))}onInput(e){let n=e.target;if(!(n instanceof HTMLInputElement))return;let i=n.dataset.range;if(!i)return;i==="warn"&&(this.warnPct=Number(n.value)),i==="critical"&&(this.criticalPct=Number(n.value));let r=this.host.querySelector(`[data-output="${i}"]`);r&&(r.textContent=i==="ttl-minutes"?`${n.value}m`:`${n.value}%`)}async persist(e,n=f("settings.saved")){if(!this.options.updateSettings){this.options.notify?.(f("settings.failed"));return}let i=Object.keys(e).map(l=>Bt[l]).filter(l=>!!l),r=new Map;for(let l of i)r.set(l,this.state?.settings[l]);let o=sl(this.state),a=br(e.language),s=++this.mutationSequence;for(let l of i)this.fieldGeneration.set(l,s);this.markOptimistic(e),a&&qe(a),this.mutating+=1;try{let l=await this.options.updateSettings(e),c=null;if(l?.settings){let g=Date.now(),u=this.state?{...this.state.settings}:null;for(let[p,b]of Object.entries(l.settings)){let h=Bt[p]??p,v=this.fieldGeneration.get(h);v!==void 0&&v>s||(this.optimistic.set(h,{value:b,at:g}),u&&h in u&&(u[h]=b),h==="language"&&(c=br(b)))}u&&this.state&&(this.state={...this.state,settings:u})}if(a){let g=c??a,u=this.fieldGeneration.get("language");(u===void 0||u<=s)&&(qe(g),jn(g))}this.options.notify?.(n)}catch{let l=this.state?{...this.state.settings}:null,c=!1;for(let g of i){let u=this.fieldGeneration.get(g);u!==void 0&&u>s||(this.optimistic.delete(g),l&&r.has(g)&&(l[g]=r.get(g)),g==="language"&&(c=!0))}l&&this.state&&(this.state={...this.state,settings:l}),c&&qe(o),this.options.notify?.(f("settings.failed"))}finally{this.mutating=Math.max(0,this.mutating-1),this.signature="",this.render()}}async onChange(e){let n=e.target;if(!(n instanceof HTMLInputElement))return;let i=n.dataset.range;if(i==="warn"||i==="critical"){let r=this.values();this.warnPct=r.warn,this.criticalPct=r.critical;let o=this.host.querySelector('[data-range="warn"]'),a=this.host.querySelector('[data-range="critical"]');o&&(o.value=String(r.warn)),a&&(a.value=String(r.critical));let s=this.host.querySelector('[data-output="warn"]'),l=this.host.querySelector('[data-output="critical"]');s&&(s.textContent=`${r.warn}%`),l&&(l.textContent=`${r.critical}%`),await this.persist({context_warn_pct:r.warn,context_critical_pct:r.critical});return}if(i==="ttl-minutes"){let r=Math.min(30,Math.max(1,Number(n.value)));await this.persist({ttl_warning_minutes:r})}}async onClick(e){let n=e.target;if(!(n instanceof HTMLElement))return;if(n.closest("[data-settings-back]")){this.hide(),this.options.onBack?.();return}let i=n.closest("[data-gran-opt]");if(i?.dataset.granOpt){if(this.state?.settings.envOverrides?.delegationGranularity)return;let l=i.dataset.granOpt;for(let g of this.host.querySelectorAll("[data-gran-opt]"))g.classList.toggle("is-active",g===i),g.setAttribute("aria-checked",String(g===i));let c=this.host.querySelector("[data-gran-hint]");c&&(c.textContent=vr(l)),await this.persist({delegation_granularity:l});return}let r=n.closest("[data-language]");if(r?.dataset.language){let l=r.dataset.language;await this.persist({language:l});return}let o=n.closest("[data-executor]");if(o?.dataset.executor&&!o.disabled){if(this.state?.settings.envOverrides?.defaultExecutor)return;await this.persist({default_executor:o.dataset.executor});return}let a=n.closest("[data-probe]");if(a){a.setAttribute("disabled",""),a.textContent=f("settings.probing");try{let l=await this.options.probeExecutors?.();l&&this.state&&(this.state={...this.state,executors:l},this.signature="",this.render()),this.options.notify?.(f("settings.probed"))}catch{this.options.notify?.(f("settings.failed"))}finally{let l=this.host.querySelector("[data-probe]")??a;l.removeAttribute("disabled"),l.textContent=f("common.recheck")}return}let s=n.closest("[data-setting]");if(s?.dataset.setting==="sidebar-title"){if(this.state?.settings.envOverrides?.sidebarTitleStatus||s.disabled)return;let l=s.getAttribute("aria-checked")!=="true";s.setAttribute("aria-checked",String(l)),s.classList.toggle("is-on",l),this.options.onSettingChange?.({sidebar_title_status:l}),await this.persist({sidebar_title_status:l});return}if(s?.dataset.setting==="developer-tools"){let l=s.getAttribute("aria-checked")!=="true";s.setAttribute("aria-checked",String(l)),s.classList.toggle("is-on",l),this.options.onSettingChange?.({developer_tools_enabled:l}),await this.persist({developer_tools_enabled:l});return}if(s?.dataset.setting==="ttl"){let l=s.getAttribute("aria-checked")!=="true";s.setAttribute("aria-checked",String(l)),s.classList.toggle("is-on",l);let c=this.host.querySelector('[data-range="ttl-minutes"]');c&&(c.disabled=!l),await this.persist({ttl_warning_enabled:l})}}};function xr(t){return(t??"").trim().replace(/\\/g,"/").replace(/\/+$/,"")}function vl(t,e){let n=xr(e),i=xr(t.projectRoot);if(!i||!n||i===n)return"";let r=t.projectName.trim();if(r)return r;let o=i.split("/").filter(Boolean);return o[o.length-1]??""}function xl(t,e){let n=t.recentSessions.map(i=>{let r=vl(i,e);return`<button class="gi-unbound-session" type="button" data-unbound-session="${E(i.conversationId)}" data-unbound-project="${E(i.projectRoot)}">
        <span class="gi-unbound-session-title" title="${E(i.title)}">${E(i.title)}</span>
        ${r?`<span class="gi-unbound-session-project" title="${E(i.projectRoot)}">${E(r)}</span>`:""}
        ${i.jobCount>0?`<span class="gi-unbound-session-count mono">${E(f("session.jobCount",{n:i.jobCount}))}</span>`:""}
      </button>`}).join("");return`<section class="gi-unbound" data-unbound-card role="status" aria-live="polite">
    <div class="gi-unbound-pulse" aria-hidden="true"><span></span></div>
    <h2 class="gi-unbound-title">${E(f("unbound.title"))}</h2>
    <p class="gi-unbound-body">${E(f("unbound.body"))}</p>
    <p class="gi-unbound-listening mono">${E(f("unbound.listening"))}</p>
    ${n?`<div class="gi-unbound-pick">${E(f("unbound.pick"))}</div><div class="gi-unbound-list">${n}</div>`:""}
  </section>`}function kl(){return{conversationId:"",hasData:!1,tokens:0,windowLimit:512e3,usedPct:0,warnLine:15e4,reservePct:5,cacheHit:null,cacheDrop:!1,latestColdStart:!1,ttlRisk:!1,ttlLeftSec:0,idleSec:null,segments:[],turns:[],turnSource:"none",compactAt:null,compactionCount:0,settings:{},totalUsedTokens:0,buckets:[],turnSummary:{},ttlWarningEnabled:!0,ttlWindowSec:300,ttlRemainingSec:0,warnPct:60,criticalPct:80,activeProjectRoot:"",sessionUsage:{totalTokens:0,cachedTokens:0,uncachedInputTokens:0,outputTokens:0,cacheHitRate:null,calls:0,hasData:!1},mainSessionUsage:{totalTokens:0,cachedTokens:0,uncachedInputTokens:0,outputTokens:0,cacheHitRate:null,calls:0,hasData:!1}}}function yl(){return{brainTokens:null,brainTurns:null,localTokens:0,localTurns:0,localCost:null,offloadPct:null,savedTokens:null,savedNote:""}}function kr(){return{lifecycle:"idle",pulseText:f("live.idle"),pulseTip:"",granularity:"balanced",projectName:"",progress:"",capabilities:{dsh:!0,claude:!0,codex:!0,agentapi:!0},nodes:[],edges:[],hotspot:null,context:kl(),ledger:yl(),usage:{fiveHour:{tokens:0,cost:null},sinceReset:{tokens:0,cost:null}},degraded:!0,session:{conversationId:"",title:"",scoped:!1,source:"none",pinned:!1,unbound:!1,openedAt:null,recentSessions:[]},pendingCompletions:[],pendingCompletionsCount:0,scorecard:Bi(),brain:{state:"idle",brain_active:!1,brainActive:!1,active_subagents:0,activeSubagents:0,source:"idle",reason:null,cache_ttl_alert:!1,health_summary:{context_used_pct:0,context_warn_pct:60,context_critical_pct:80,cache_ttl_alert:!1,cache_ttl_warning_enabled:!0,active_subagents:0,attention_open_count:0,pending_completions_count:0}},settings:{delegationGranularity:"balanced",defaultExecutor:"dsh",contextWarnPct:60,contextCriticalPct:80,ttlWarningEnabled:!0,ttlWarningMinutes:5,language:"auto",theme:"auto",developerToolsEnabled:!1,sidebarTitleStatus:!0,envOverrides:{}},executors:[],attentionOpenCount:0,projectRoot:""}}var Gt=class{root;options;adapter;mode;state=null;language="zh";pollTimer;slowTimer;polling=!1;destroyed=!1;onVisibility=()=>this.schedule();onResize=()=>this.syncNarrow();onRootKeyDown=e=>{e.key==="Escape"&&this.settings?.isOpen&&(e.preventDefault(),this.closeSettings())};onSettingsHostClick=e=>{e.target instanceof HTMLElement&&e.target.closest("[data-settings-back]")&&this.settings?.hide()};onGraphToggleClick=e=>{e.preventDefault(),this.setGraphOpen(!this.graphOpen)};onUnboundClick=e=>{let n=e.target;if(!(n instanceof HTMLElement))return;let i=n.closest("[data-unbound-session]"),r=i?.dataset.unboundSession;r&&(e.preventDefault(),this.options.onSelectConversation?.(r,i?.dataset.unboundProject||null))};resizeObserver=null;unsubscribeLanguage;scorecardEl;unboundEl;starHost;graphHost;graphSection;graphToggle;graphMeta;graphTitle;graphChevron;settingsHost;toast;star=null;graph=null;settings=null;toastTimer;unboundSignature="";scorecardSignature="";graphOpen=!0;displayedConversationId="";constructor(e,n){this.root=e,this.options=n,this.adapter=n.adapter,this.mode=n.mode,n.projectRoot&&(this.root.dataset.projectRoot=n.projectRoot),this.build(),this.bind(),this.unsubscribeLanguage=mt(()=>{this.state&&this.renderContent(this.state)}),this.update(kr()),this.options.manualPolling||(this.refresh(),this.schedule())}build(){let e=this.root;e.classList.add("gi-cockpit",`is-${this.mode}`),e.innerHTML=`
      <div class="${this.mode==="embedded"?"gi-embedded-shell":"gi-dock"}">
        <div class="gi-page" data-drawer-body>
          <div class="gi-unbound-host" data-page-unbound hidden></div>
          <div class="gi-scorecard-slot" data-page-scorecard></div>
          <div class="gi-page-topo" data-page-topo></div>
          <section class="gi-inline-graph" data-inline-graph>
            <button class="gi-inline-graph-head" type="button" data-graph-accordion-toggle aria-expanded="true">
              <span class="gi-inline-graph-title" data-graph-accordion-title>\u2387 ${f("graph.title")}</span>
              <span class="gi-inline-graph-meta mono" data-graph-accordion-meta></span>
              <span class="gi-inline-graph-chevron" data-graph-accordion-chevron aria-hidden="true">\u25B4</span>
            </button>
            <div class="gi-page-graph" data-page-graph hidden></div>
          </section>
        </div>
      </div>
      <div class="gi-settings-host" data-settings-host hidden></div>
      <div class="gi-toast" data-toast role="status" aria-live="polite" hidden></div>`;let n=i=>e.querySelector(i);this.scorecardEl=n("[data-page-scorecard]"),this.unboundEl=n("[data-page-unbound]"),this.starHost=n("[data-page-topo]"),this.graphHost=n("[data-page-graph]"),this.graphSection=n("[data-inline-graph]"),this.graphToggle=n("[data-graph-accordion-toggle]"),this.graphMeta=n("[data-graph-accordion-meta]"),this.graphTitle=n("[data-graph-accordion-title]"),this.graphChevron=n("[data-graph-accordion-chevron]"),this.settingsHost=n("[data-settings-host]"),this.toast=n("[data-toast]"),this.star=new Nt(this.starHost,{adapter:this.adapter,compact:this.mode==="embedded",showFooter:!1,autoFocusHotspot:!1,onNotify:i=>this.showToast(i),onOpenFull:i=>this.openGraph(i),onReportPending:i=>this.applyPendingAction("report",i),onDismissPending:i=>this.applyPendingAction("dismiss",i)}),this.graph=new Ft(this.graphHost,{adapter:this.adapter,onNotify:i=>this.showToast(i)}),this.settings=new Dt(this.settingsHost,{updateSettings:this.adapter.updateSettings?i=>this.adapter.updateSettings(i):void 0,probeExecutors:this.adapter.probeExecutors?async()=>{let i=await this.adapter.probeExecutors();return this.state&&(this.state={...this.state,executors:i}),i}:void 0,notify:i=>this.showToast(i),onBack:()=>this.closeSettings(),onSettingChange:i=>this.handleSettingsChange(i)}),this.settingsHost.addEventListener("click",this.onSettingsHostClick),this.unboundEl.addEventListener("click",this.onUnboundClick),Ye(e),this.syncNarrow()}bind(){this.root.addEventListener("keydown",this.onRootKeyDown),this.graphToggle.addEventListener("click",this.onGraphToggleClick),document.addEventListener("visibilitychange",this.onVisibility),window.addEventListener("resize",this.onResize),typeof ResizeObserver=="function"&&(this.resizeObserver=new ResizeObserver(()=>this.syncNarrow()),this.resizeObserver.observe(this.root)),this.syncNarrow()}handleSettingsChange(e){if(this.state){if("developer_tools_enabled"in e){let n=e.developer_tools_enabled===!0;this.state={...this.state,settings:{...this.state.settings,developerToolsEnabled:n}}}if("sidebar_title_status"in e){let n=e.sidebar_title_status===!0;this.state={...this.state,settings:{...this.state.settings,sidebarTitleStatus:n}}}this.options.onSettingsChanged?.(e)}}syncNarrow(){let e=this.root.getBoundingClientRect().width||window.innerWidth;this.root.classList.toggle("is-narrow",e<560)}schedule(){if(!(this.destroyed||this.options.manualPolling)){if(this.pollTimer!==void 0&&window.clearTimeout(this.pollTimer),this.slowTimer!==void 0&&window.clearTimeout(this.slowTimer),this.pollTimer=void 0,this.slowTimer=void 0,document.hidden){this.slowTimer=window.setTimeout(()=>{this.refresh()},Math.max(this.options.pollMs??2500,1e4));return}this.pollTimer=window.setTimeout(()=>{this.refresh()},this.options.pollMs??2500)}}async refresh(){if(!(this.destroyed||this.polling)){this.polling=!0;try{let e=await this.adapter.fetchState();this.update(e??kr())}catch{this.markDegraded()}finally{this.polling=!1,this.schedule()}}}markDegraded(){this.root.classList.add("is-degraded"),this.showToast(f("common.loading"))}update(e){if(this.destroyed)return;let n=e.session.conversationId||e.context.conversationId;this.displayedConversationId!==""&&n!==""&&n!==this.displayedConversationId&&(this.graphOpen=!0,this.star?.resetTransient(),this.graph?.resetTransient()),n&&(this.displayedConversationId=n);let r=this.settings?.guardState(e)??e;this.state=r,this.language=qe(r.settings.language),this.renderContent(r),this.settings?.update(e)}renderContent(e){let n=e.session.unbound===!0;if(this.root.classList.toggle("is-unbound",n),this.renderUnbound(e,n),n){this.graphSection.hidden=!0,this.starHost.hidden=!0,this.root.dataset.language=We();return}this.graphSection.hidden=!1,this.starHost.hidden=!1,this.renderScorecard(e),this.star?.update(e),this.graph?.update(e),this.graphTitle.textContent=`\u2387 ${f("graph.title")}`,this.graphMeta.textContent=f("graph.taskCount",{n:e.nodes.filter(i=>i.id!=="brain").length}),this.applyView(),this.root.dataset.language=We()}renderUnbound(e,n){if(!n){this.unboundSignature!==""&&(this.unboundSignature="",this.unboundEl.innerHTML="",this.unboundEl.hidden=!0);return}let i=xl(e.session,this.options.projectRoot??null);i!==this.unboundSignature&&(this.unboundSignature=i,this.unboundEl.innerHTML=i),this.unboundEl.hidden=!1}renderScorecard(e){let n=Fi(e.scorecard.comparison);n!==this.scorecardSignature&&(this.scorecardSignature=n,this.scorecardEl.innerHTML=n)}applyView(){this.graphHost.hidden=!this.graphOpen,this.graphSection.classList.toggle("is-open",this.graphOpen),this.graphToggle.setAttribute("aria-expanded",String(this.graphOpen)),this.graphChevron.textContent=this.graphOpen?"\u25B4":"\u25BE",this.root.dataset.view=this.graphOpen?"graph":"star"}setGraphOpen(e){if(this.graphOpen===e){this.applyView();return}this.graphOpen=e,this.applyView(),e&&this.state&&this.graph?.update(this.state)}resetTransient(){this.graphOpen=!0,this.star?.resetTransient(),this.graph?.resetTransient(),this.applyView()}openGraph(e){if(!e){this.setGraphOpen(!this.graphOpen);return}this.setGraphOpen(!0),this.state&&this.graph?.update(this.state),this.graph?.revealTask(e)}setView(e){e!=="star"&&e!=="graph"||this.setGraphOpen(e==="graph")}getView(){return this.graphOpen?"graph":"star"}getLanguage(){return this.language}async applyPendingAction(e,n){if(n.length===0)return;let i=e==="report"?this.adapter.reportPending:this.adapter.dismissPending;if(!i)throw new Error("pending action unavailable");await i.call(this.adapter,n);let r=await this.adapter.fetchState();r?this.update(r):await this.refresh()}toggleSettings(e){if(!this.settings)return;let n=e??!this.settings.isOpen;n?this.settings.show(this.state):this.settings.hide(),this.root.classList.toggle("is-settings-open",n),this.options.onSettingsVisibilityChange?.(n)}isSettingsOpen(){return this.settings?.isOpen??!1}closeSettings(){this.settings?.hide(),this.root.classList.remove("is-settings-open"),this.options.onSettingsVisibilityChange?.(!1)}setProjectRoot(e){this.destroyed||(e?this.root.dataset.projectRoot=e:delete this.root.dataset.projectRoot)}showToast(e){e&&(this.toast.textContent=e,this.toast.hidden=!1,this.toastTimer!==void 0&&window.clearTimeout(this.toastTimer),this.toastTimer=window.setTimeout(()=>{this.toast.hidden=!0},2400))}dispose(){this.destroyed=!0,this.pollTimer!==void 0&&window.clearTimeout(this.pollTimer),this.slowTimer!==void 0&&window.clearTimeout(this.slowTimer),this.toastTimer!==void 0&&window.clearTimeout(this.toastTimer),this.root.removeEventListener("keydown",this.onRootKeyDown),this.graphToggle.removeEventListener("click",this.onGraphToggleClick),this.settingsHost.removeEventListener("click",this.onSettingsHostClick),document.removeEventListener("visibilitychange",this.onVisibility),window.removeEventListener("resize",this.onResize),this.resizeObserver?.disconnect(),this.resizeObserver=null,this.star?.dispose(),this.graph?.dispose(),this.settings?.dispose(),this.unsubscribeLanguage()}};var yr=`/* ============================================================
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
`;var Sl=2500,ut=class{constructor(e,n,i){this.baseUrl=e;this.token=n;this.projectRoot=i}baseUrl;token;projectRoot;async request(e,n={}){let i={Accept:"application/json"};this.token&&(i.Authorization=`Bearer ${this.token}`),n.body&&(i["Content-Type"]="application/json");try{let r=await fetch(`${this.baseUrl.replace(/\/$/,"")}${e}`,{...n,headers:i});return r.ok?await r.json():null}catch{return null}}async fetchState(){let e=new URLSearchParams;this.projectRoot&&e.set("project_root",this.projectRoot),e.set("window","5h");let n=await this.request(`/api/state?${e.toString()}`);return n?kn(n):null}async setGranularity(e){await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"set_granularity",granularity:e})})}async cancelJob(e){await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"cancel",job_id:e})})}async getJobDetails(e){let n=await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"get_details",job_id:e,log_tail_lines:12})});if(!n)return null;let i=n.result;if(!i||typeof i!="object"||Array.isArray(i))return null;let r=i,o=r.git&&typeof r.git=="object"?r.git:{},a=o.changed_files??o.changedFiles??r.changed_files,s=Array.isArray(a)?a.map(c=>typeof c=="string"?c:"").filter(Boolean):void 0;return{summary:typeof r.last_message=="string"?r.last_message:typeof r.summary=="string"?r.summary:void 0,stdout_tail:typeof r.stdout_tail=="string"?r.stdout_tail:void 0,stderr_tail:typeof r.stderr_tail=="string"?r.stderr_tail:void 0,changed_files:s}}async updateMonitorSettings(e){await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"update_monitor_settings",settings:e})})}async updateSettings(e){await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"update_settings",settings:e})})}async dismissAttention(e){await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"dismiss_attention",job_id:e})})}async refresh(){await this.request("/api/action",{method:"POST",body:JSON.stringify({action:"refresh"})})}};function Sr(t,e,n={}){return{fetchState:()=>e.fetchState(),setGranularity:i=>e.setGranularity(i),cancelJob:i=>e.cancelJob(i),getJobDetails:i=>e.getJobDetails(i),updateMonitorSettings:i=>e.updateMonitorSettings(i),updateSettings:e.updateSettings?i=>e.updateSettings(i):void 0,probeExecutors:e.probeExecutors?()=>e.probeExecutors():void 0,dismissAttention:e.dismissAttention?i=>e.dismissAttention(i):void 0,openFile:e.openFile?(i,r)=>e.openFile(i,r):void 0,openFileDiff:e.openFileDiff?i=>e.openFileDiff(i):void 0,prefillOrSendPrompt:async i=>{if(n.onPrefill?.(i),e.prefillOrSendPrompt){await e.prefillOrSendPrompt(i);return}t.dispatchEvent(new CustomEvent("geminiron-prefill",{detail:{text:i},bubbles:!0,composed:!0}))},openFullPanel:i=>{n.onOpenPanel?.(i),e.openFullPanel?.(i)}}}var ht=class extends HTMLElement{static observedAttributes=["api-url","api-token","project-root","theme","coexist","poll-ms"];controller=null;adapter=null;root=null;stylesInjected=!1;connectedCallback(){if(!this.root){let e=this.attachShadow({mode:"open"});if(!this.stylesInjected){let i=document.createElement("style");i.textContent=yr,e.appendChild(i),this.stylesInjected=!0}let n=document.createElement("div");n.className="gi-cockpit is-drawer",n.setAttribute("data-theme",this.getAttribute("theme")??"auto"),e.appendChild(n),this.root=n}this.applyTheme(),this.adapter||(this.adapter=this.buildHttpAdapter()),this.mount()}disconnectedCallback(){this.controller?.dispose(),this.controller=null}attributeChangedCallback(e){e==="theme"&&this.applyTheme(),e==="poll-ms"&&this.isConnected&&(this.controller?.dispose(),this.controller=null,this.mount())}setAdapter(e){this.adapter=e,this.controller?.dispose(),this.controller=null,this.isConnected&&this.mount()}refresh(){this.controller?.dispose(),this.controller=null,this.isConnected&&this.mount()}applyTheme(){if(!this.root)return;let e=this.getAttribute("theme")??"auto";this.root.setAttribute("data-theme",e),this.style.colorScheme=e==="auto"?"light dark":e}buildHttpAdapter(){let e=this.getAttribute("api-url");if(!e)return{fetchState:async()=>null,setGranularity:async()=>{},cancelJob:async()=>{},getJobDetails:async()=>null,updateMonitorSettings:async()=>{}};let n=new ut(e,this.getAttribute("api-token")??"",this.getAttribute("project-root")??"");return Sr(this,n)}mount(){if(!this.root||!this.adapter)return;let e=Number(this.getAttribute("poll-ms"))||Sl;this.controller=new Gt(this.root,{mode:"drawer",adapter:this.adapter,pollMs:e,notify:n=>this.controller?.showToast(n)})}},wr=!1;function Hn(){typeof customElements>"u"||wr||(wr=!0,customElements.get("geminiron-cockpit")||customElements.define("geminiron-cockpit",ht))}var Cl={element:"geminiron-cockpit",GeminIronCockpitElement:ht,HttpCockpitAdapter:ut,register:Hn,normalizeCockpitState:kn};typeof window<"u"&&(window.GeminIronCockpit=Cl,Hn());return Lr(Ml);})();

