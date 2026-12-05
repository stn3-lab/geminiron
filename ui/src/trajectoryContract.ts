export type TrajectoryStepKind =
  | "user"
  | "assistant"
  | "tool"
  | "subtool"
  | "system"
  | "compaction"
  | "error";

export type TrajectoryTurnKind = "turn" | "between";

export interface TrajectoryUsage {
  input_tokens: number;
  cache_read_tokens: number;
  output_tokens: number;
  total_prompt_tokens: number;
  cache_hit_rate: number;
}

export interface TrajectoryToolCall {
  name: string;
  label: string;
  server: string | null;
  tool: string | null;
  args_preview: string;
  has_detail: boolean;
  /** Stable call id when the transcript records one. */
  call_id: string | null;
  /** Zero-based call position inside the source transcript row. */
  call_index: number | null;
  /** Root call id for nested dispatches; null for a root call. */
  parent_call_id: string | null;
  /** Nesting depth below the assistant step, starting at 0. */
  depth: number;
  status: string;
  /** The generic transcript row that carries this call's result. */
  result_step_index: number | null;
  result_preview: string;
  duration_ms: number | null;
  duration_estimated: boolean;
  subtools: TrajectoryToolCall[];
}

export interface TrajectoryToolCallDetail {
  name: string;
  server: string | null;
  tool: string | null;
  args: Record<string, unknown>;
  args_text: string;
  args_truncated: boolean;
  result_text: string;
  result_truncated: boolean;
  error: string | null;
  duration_ms: number | null;
  duration_estimated: boolean;
  subtools: TrajectoryToolCallDetail[];
}

export interface TrajectoryStep {
  step_index: number;
  kind: TrajectoryStepKind;
  type: string;
  source: string;
  label: string;
  preview: string;
  created_at: string;
  ended_at: string | null;
  duration_ms: number | null;
  duration_estimated: boolean;
  /** Time from step start to the first output token, when AGY recorded it. */
  ttft_ms: number | null;
  /** Model generation window used for TPS. Null when no native timing exists. */
  model_ms: number | null;
  /** Decode window after the first token; null when the step dispatched tools. */
  decode_ms: number | null;
  /** Output tokens covered by `decode_ms` (reasoning + answer for AGY). */
  decode_tokens: number;
  /** True when the values above came from AGY's conversation database. */
  timing_native: boolean;
  model: string;
  status: string;
  usage: TrajectoryUsage | null;
  tool_calls: TrajectoryToolCall[];
  text_len: number;
  thinking_len: number;
  has_detail: boolean;
  /** Raw AGY transcript row this projected row came from. */
  source_step_index: number | null;
  /** Assistant step that dispatched this tool/subtool row, when known. */
  parent_step_index: number | null;
  /** Nesting depth: user/assistant/system/compaction 0, tool 1, subtool 2+. */
  depth: number;
  /** Stable call id for a tool/subtool row; null for message and ledger rows. */
  call_id: string | null;
  /** Zero-based tool call position inside the source step. */
  call_index: number | null;
}

export interface TrajectoryTurn {
  id: string;
  turn_number: number;
  kind: TrajectoryTurnKind;
  label: string;
  started_at: string;
  ended_at: string;
  steps: TrajectoryStep[];
  usage: TrajectoryUsage;
  llm_ms: number;
  tool_ms: number;
  step_count: number;
  wall_ms: number | null;
}

export interface TrajectoryTurnStat {
  turn_number: number;
  kind: TrajectoryTurnKind;
  label: string;
  started_at: string;
  ended_at: string;
  wall_ms: number | null;
  steps: number;
  /** Last measured prompt size in the turn (the DSH "latest" context basis). */
  context_tokens: number;
  /** Sum of every measured prompt in the turn (the DSH "cumulative" basis). */
  context_cumulative_tokens: number;
  input_tokens: number;
  cache_read_tokens: number;
  output_tokens: number;
  total_prompt_tokens: number;
  cache_hit_rate: number;
  llm_ms: number;
  tool_ms: number;
  /** Sum of native TTFT values; divide by `ttft_steps` for the average. */
  ttft_ms: number | null;
  /** Number of assistant steps that contributed to `ttft_ms`. */
  ttft_steps: number;
  /** Generation window used for the TPS ratio. */
  decode_ms: number | null;
  decode_tokens: number;
  /** Output tokens over the generation window. */
  tps: number | null;
  tool_calls: Array<{ name: string; count: number }>;
  tool_errors: number;
  /** Non-step rows (compaction/system/error) shown inside this turn. */
  events: TrajectoryStepStat[];
  step_details: TrajectoryStepStat[];
}

export interface TrajectoryStepStat {
  step_index: number;
  kind: TrajectoryStepKind;
  label: string;
  detail: string;
  status: string;
  started_at: string;
  context_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_hit_rate: number;
  ttft_ms: number | null;
  model_ms: number | null;
  decode_ms: number | null;
  decode_tokens: number;
  tps: number | null;
  timing_native: boolean;
  tool_ms: number | null;
  wall_ms: number | null;
  tool_calls: Array<{ name: string; count: number }>;
  tool_errors: number;
  tool_pending: number;
}

/** One local executor job attached to the current project. */
export interface TrajectoryExecutor {
  job_id: string;
  title: string;
  executor: string;
  model: string;
  status: string;
  project_name: string;
  project_root: string | null;
  created_at: string;
  finished_at: string;
  duration_ms: number | null;
  exit_code: number | null;
  input_tokens: number;
  cache_read_tokens: number;
  cache_creation_tokens: number;
  output_tokens: number;
  total_tokens: number;
  stdout_preview: string;
  stderr_preview: string;
  stdout_lines: number;
  stderr_lines: number;
  event_count: number;
}

export interface TrajectoryExecutorDetail {
  surface: "trajectory_executor";
  job_id: string;
  stdout: string;
  stderr: string;
  truncated: boolean;
}

export interface TrajectoryStats {
  turns: number;
  steps: number;
  llm_ms: number;
  tool_ms: number;
  ttft_ms: number | null;
  ttft_steps: number;
  decode_ms: number | null;
  decode_tokens: number;
  input_tokens: number;
  cache_read_tokens: number;
  output_tokens: number;
  total_prompt_tokens: number;
  cache_hit_rate: number;
  estimated: boolean;
  by_kind: Record<string, number>;
  by_turn: TrajectoryTurnStat[];
}

export interface TrajectoryConversationRef {
  id: string;
  title: string;
  project_name: string;
  updated_at: string;
  turns_count: number;
}

export interface TrajectoryPayload {
  surface: "trajectory";
  generated_at: string;
  conversation_id: string | null;
  title: string;
  project_name: string;
  project_root: string | null;
  model: string;
  total_steps: number;
  returned_steps: number;
  truncated: boolean;
  turns: TrajectoryTurn[];
  stats: TrajectoryStats;
  conversations: TrajectoryConversationRef[];
  executors: TrajectoryExecutor[];
}

export interface TrajectoryStepDetail {
  surface: "trajectory_step";
  conversation_id: string;
  step_index: number;
  kind: TrajectoryStepKind;
  type: string;
  label: string;
  created_at: string;
  duration_ms: number | null;
  duration_estimated: boolean;
  model: string;
  status: string;
  usage: TrajectoryUsage | null;
  text: string;
  text_truncated: boolean;
  thinking: string;
  thinking_truncated: boolean;
  tool_calls: TrajectoryToolCallDetail[];
  has_more: boolean;
  source_step_index: number | null;
  parent_step_index: number | null;
  depth: number;
  call_id: string | null;
}

export interface TrajectoryRequestOptions {
  conversationId?: string | null;
  projectRoot?: string | null;
  limit?: number;
  beforeStep?: number | null;
  maxChars?: number;
}

export const TRAJECTORY_SURFACE = "trajectory";
export const TRAJECTORY_STEP_SURFACE = "trajectory_step";
export const TRAJECTORY_EXECUTOR_SURFACE = "trajectory_executor";
export const TRAJECTORY_DEFAULT_LIMIT = 160;
export const TRAJECTORY_MAX_LIMIT = 800;

export function emptyTrajectoryUsage(): TrajectoryUsage {
  return {
    input_tokens: 0,
    cache_read_tokens: 0,
    output_tokens: 0,
    total_prompt_tokens: 0,
    cache_hit_rate: 0,
  };
}

/** Rows that carry a model or tool span; the rest are structural ledger rows. */
export function isMeasuredStep(kind: TrajectoryStepKind): boolean {
  return kind === "assistant" || kind === "tool" || kind === "subtool" || kind === "error";
}

export function emptyTrajectoryStats(): TrajectoryStats {
  return {
    turns: 0,
    steps: 0,
    llm_ms: 0,
    tool_ms: 0,
    ttft_ms: null,
    ttft_steps: 0,
    decode_ms: null,
    decode_tokens: 0,
    input_tokens: 0,
    cache_read_tokens: 0,
    output_tokens: 0,
    total_prompt_tokens: 0,
    cache_hit_rate: 0,
    estimated: true,
    by_kind: {},
    by_turn: [],
  };
}

export function emptyTrajectoryPayload(): TrajectoryPayload {
  return {
    surface: TRAJECTORY_SURFACE,
    generated_at: "",
    conversation_id: null,
    title: "",
    project_name: "",
    project_root: null,
    model: "",
    total_steps: 0,
    returned_steps: 0,
    truncated: false,
    turns: [],
    stats: emptyTrajectoryStats(),
    conversations: [],
    executors: [],
  };
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function numberValue(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function usageValue(value: unknown): TrajectoryUsage | null {
  if (value === null || value === undefined) return null;
  const raw = record(value);
  return {
    input_tokens: numberValue(raw.input_tokens),
    cache_read_tokens: numberValue(raw.cache_read_tokens),
    output_tokens: numberValue(raw.output_tokens),
    total_prompt_tokens: numberValue(raw.total_prompt_tokens),
    cache_hit_rate: numberValue(raw.cache_hit_rate),
  };
}

function toolCallValue(value: unknown): TrajectoryToolCall {
  const raw = record(value);
  return {
    name: stringValue(raw.name),
    label: stringValue(raw.label),
    server: typeof raw.server === "string" ? raw.server : null,
    tool: typeof raw.tool === "string" ? raw.tool : null,
    args_preview: stringValue(raw.args_preview),
    has_detail: Boolean(raw.has_detail),
    call_id: typeof raw.call_id === "string" ? raw.call_id : null,
    call_index: typeof raw.call_index === "number" ? raw.call_index : null,
    parent_call_id: typeof raw.parent_call_id === "string" ? raw.parent_call_id : null,
    depth: numberValue(raw.depth),
    status: stringValue(raw.status),
    result_step_index:
      typeof raw.result_step_index === "number" ? raw.result_step_index : null,
    result_preview: stringValue(raw.result_preview),
    duration_ms: typeof raw.duration_ms === "number" ? raw.duration_ms : null,
    duration_estimated: Boolean(raw.duration_estimated),
    subtools: Array.isArray(raw.subtools) ? raw.subtools.map(toolCallValue) : [],
  };
}

function stepValue(value: unknown, fallbackIndex: number): TrajectoryStep {
  const raw = record(value);
  const calls = Array.isArray(raw.tool_calls) ? raw.tool_calls.map(toolCallValue) : [];
  return {
    step_index: numberValue(raw.step_index) || fallbackIndex,
    kind: (stringValue(raw.kind) || "assistant") as TrajectoryStepKind,
    type: stringValue(raw.type),
    source: stringValue(raw.source),
    label: stringValue(raw.label),
    preview: stringValue(raw.preview),
    created_at: stringValue(raw.created_at),
    ended_at: typeof raw.ended_at === "string" ? raw.ended_at : null,
    duration_ms: typeof raw.duration_ms === "number" ? raw.duration_ms : null,
    duration_estimated:
      typeof raw.duration_ms === "number" && raw.duration_ms >= 0 && raw.duration_estimated !== false,
    ttft_ms: typeof raw.ttft_ms === "number" ? raw.ttft_ms : null,
    model_ms: typeof raw.model_ms === "number" ? raw.model_ms : null,
    decode_ms: typeof raw.decode_ms === "number" ? raw.decode_ms : null,
    decode_tokens: numberValue(raw.decode_tokens),
    timing_native: Boolean(raw.timing_native),
    model: stringValue(raw.model),
    status: stringValue(raw.status),
    usage: usageValue(raw.usage),
    tool_calls: calls,
    text_len: numberValue(raw.text_len),
    thinking_len: numberValue(raw.thinking_len),
    has_detail: Boolean(raw.has_detail),
    source_step_index:
      typeof raw.source_step_index === "number" ? raw.source_step_index : null,
    parent_step_index:
      typeof raw.parent_step_index === "number" ? raw.parent_step_index : null,
    depth: numberValue(raw.depth),
    call_id: typeof raw.call_id === "string" ? raw.call_id : null,
    call_index: typeof raw.call_index === "number" ? raw.call_index : null,
  };
}

function stepStatValue(value: unknown): TrajectoryStepStat {
  const raw = record(value);
  return {
    step_index: numberValue(raw.step_index),
    kind: (stringValue(raw.kind) || "assistant") as TrajectoryStepKind,
    label: stringValue(raw.label),
    detail: stringValue(raw.detail),
    status: stringValue(raw.status),
    started_at: stringValue(raw.started_at),
    context_tokens: numberValue(raw.context_tokens),
    output_tokens: numberValue(raw.output_tokens),
    cache_read_tokens: numberValue(raw.cache_read_tokens),
    cache_hit_rate: numberValue(raw.cache_hit_rate),
    ttft_ms: typeof raw.ttft_ms === "number" ? raw.ttft_ms : null,
    model_ms: typeof raw.model_ms === "number" ? raw.model_ms : null,
    decode_ms: typeof raw.decode_ms === "number" ? raw.decode_ms : null,
    decode_tokens: numberValue(raw.decode_tokens),
    tps: typeof raw.tps === "number" ? raw.tps : null,
    timing_native: Boolean(raw.timing_native),
    tool_ms: typeof raw.tool_ms === "number" ? raw.tool_ms : null,
    wall_ms: typeof raw.wall_ms === "number" ? raw.wall_ms : null,
    tool_calls: Array.isArray(raw.tool_calls)
      ? raw.tool_calls.map((entry) => {
          const call = record(entry);
          return { name: stringValue(call.name), count: numberValue(call.count) };
        })
      : [],
    tool_errors: numberValue(raw.tool_errors),
    tool_pending: numberValue(raw.tool_pending),
  };
}

function executorValue(value: unknown): TrajectoryExecutor {
  const raw = record(value);
  return {
    job_id: stringValue(raw.job_id),
    title: stringValue(raw.title),
    executor: stringValue(raw.executor),
    model: stringValue(raw.model),
    status: stringValue(raw.status),
    project_name: stringValue(raw.project_name),
    project_root: typeof raw.project_root === "string" ? raw.project_root : null,
    created_at: stringValue(raw.created_at),
    finished_at: stringValue(raw.finished_at),
    duration_ms: typeof raw.duration_ms === "number" ? raw.duration_ms : null,
    exit_code: typeof raw.exit_code === "number" ? raw.exit_code : null,
    input_tokens: numberValue(raw.input_tokens),
    cache_read_tokens: numberValue(raw.cache_read_tokens),
    cache_creation_tokens: numberValue(raw.cache_creation_tokens),
    output_tokens: numberValue(raw.output_tokens),
    total_tokens: numberValue(raw.total_tokens),
    stdout_preview: stringValue(raw.stdout_preview),
    stderr_preview: stringValue(raw.stderr_preview),
    stdout_lines: numberValue(raw.stdout_lines),
    stderr_lines: numberValue(raw.stderr_lines),
    event_count: numberValue(raw.event_count),
  };
}

function turnValue(value: unknown, fallbackIndex: number): TrajectoryTurn {
  const raw = record(value);
  const steps = Array.isArray(raw.steps)
    ? raw.steps.map((step, index) => stepValue(step, index))
    : [];
  return {
    id: stringValue(raw.id) || `turn-${fallbackIndex}`,
    turn_number: numberValue(raw.turn_number),
    kind: stringValue(raw.kind) === "between" ? "between" : "turn",
    label: stringValue(raw.label),
    started_at: stringValue(raw.started_at),
    ended_at: stringValue(raw.ended_at),
    steps,
    usage: usageValue(raw.usage) ?? emptyTrajectoryUsage(),
    llm_ms: numberValue(raw.llm_ms),
    tool_ms: numberValue(raw.tool_ms),
    step_count: numberValue(raw.step_count) || steps.length,
    wall_ms: typeof raw.wall_ms === "number" ? raw.wall_ms : null,
  };
}

export function normalizeTrajectoryPayload(value: unknown): TrajectoryPayload {
  const raw = record(value);
  if (raw.surface !== TRAJECTORY_SURFACE) return emptyTrajectoryPayload();
  const statsRaw = record(raw.stats);
  const stats: TrajectoryStats = {
    ...emptyTrajectoryStats(),
    turns: numberValue(statsRaw.turns),
    steps: numberValue(statsRaw.steps),
    llm_ms: numberValue(statsRaw.llm_ms),
    tool_ms: numberValue(statsRaw.tool_ms),
    ttft_ms: typeof statsRaw.ttft_ms === "number" ? statsRaw.ttft_ms : null,
    ttft_steps: numberValue(statsRaw.ttft_steps),
    decode_ms: typeof statsRaw.decode_ms === "number" ? statsRaw.decode_ms : null,
    decode_tokens: numberValue(statsRaw.decode_tokens),
    input_tokens: numberValue(statsRaw.input_tokens),
    cache_read_tokens: numberValue(statsRaw.cache_read_tokens),
    output_tokens: numberValue(statsRaw.output_tokens),
    total_prompt_tokens: numberValue(statsRaw.total_prompt_tokens),
    cache_hit_rate: numberValue(statsRaw.cache_hit_rate),
    estimated: statsRaw.estimated !== false,
    by_kind: record(statsRaw.by_kind) as Record<string, number>,
    by_turn: Array.isArray(statsRaw.by_turn)
      ? statsRaw.by_turn.map((item) => {
          const row = record(item);
          return {
            turn_number: numberValue(row.turn_number),
            kind: stringValue(row.kind) === "between" ? "between" : "turn",
            label: stringValue(row.label),
            started_at: stringValue(row.started_at),
            ended_at: stringValue(row.ended_at),
            wall_ms: typeof row.wall_ms === "number" ? row.wall_ms : null,
            steps: numberValue(row.steps),
            context_tokens: numberValue(row.context_tokens),
            context_cumulative_tokens: numberValue(row.context_cumulative_tokens),
            input_tokens: numberValue(row.input_tokens),
            cache_read_tokens: numberValue(row.cache_read_tokens),
            output_tokens: numberValue(row.output_tokens),
            total_prompt_tokens: numberValue(row.total_prompt_tokens),
            cache_hit_rate: numberValue(row.cache_hit_rate),
            llm_ms: numberValue(row.llm_ms),
            tool_ms: numberValue(row.tool_ms),
            ttft_ms: typeof row.ttft_ms === "number" ? row.ttft_ms : null,
            ttft_steps: numberValue(row.ttft_steps),
            decode_ms: typeof row.decode_ms === "number" ? row.decode_ms : null,
            decode_tokens: numberValue(row.decode_tokens),
            tps: typeof row.tps === "number" ? row.tps : null,
            tool_calls: Array.isArray(row.tool_calls)
              ? row.tool_calls.map((entry) => {
                  const call = record(entry);
                  return { name: stringValue(call.name), count: numberValue(call.count) };
                })
              : [],
            tool_errors: numberValue(row.tool_errors),
            events: Array.isArray(row.events) ? row.events.map(stepStatValue) : [],
            step_details: Array.isArray(row.step_details)
              ? row.step_details.map(stepStatValue)
              : [],
          } satisfies TrajectoryTurnStat;
        })
      : [],
  };
  return {
    surface: TRAJECTORY_SURFACE,
    generated_at: stringValue(raw.generated_at),
    conversation_id: typeof raw.conversation_id === "string" ? raw.conversation_id : null,
    title: stringValue(raw.title),
    project_name: stringValue(raw.project_name),
    project_root: typeof raw.project_root === "string" ? raw.project_root : null,
    model: stringValue(raw.model),
    total_steps: numberValue(raw.total_steps),
    returned_steps: numberValue(raw.returned_steps),
    truncated: Boolean(raw.truncated),
    turns: Array.isArray(raw.turns)
      ? raw.turns.map((turn, index) => turnValue(turn, index))
      : [],
    stats,
    conversations: Array.isArray(raw.conversations)
      ? raw.conversations.map((item) => {
          const row = record(item);
          return {
            id: stringValue(row.id),
            title: stringValue(row.title),
            project_name: stringValue(row.project_name),
            updated_at: stringValue(row.updated_at),
            turns_count: numberValue(row.turns_count),
          };
        })
      : [],
    executors: Array.isArray(raw.executors) ? raw.executors.map(executorValue) : [],
  };
}

export function normalizeTrajectoryStepDetail(
  value: unknown,
): TrajectoryStepDetail | null {
  const raw = record(value);
  if (raw.surface !== TRAJECTORY_STEP_SURFACE) return null;
  return {
    surface: TRAJECTORY_STEP_SURFACE,
    conversation_id: stringValue(raw.conversation_id),
    step_index: numberValue(raw.step_index),
    kind: (stringValue(raw.kind) || "assistant") as TrajectoryStepKind,
    type: stringValue(raw.type),
    label: stringValue(raw.label),
    created_at: stringValue(raw.created_at),
    duration_ms: typeof raw.duration_ms === "number" ? raw.duration_ms : null,
    duration_estimated: Boolean(raw.duration_estimated),
    model: stringValue(raw.model),
    status: stringValue(raw.status),
    usage: usageValue(raw.usage),
    text: stringValue(raw.text),
    text_truncated: Boolean(raw.text_truncated),
    thinking: stringValue(raw.thinking),
    thinking_truncated: Boolean(raw.thinking_truncated),
    tool_calls: Array.isArray(raw.tool_calls)
      ? raw.tool_calls.map((item) => {
          const call = record(item);
          return {
            name: stringValue(call.name),
            server: typeof call.server === "string" ? call.server : null,
            tool: typeof call.tool === "string" ? call.tool : null,
            args: record(call.args),
            args_text: stringValue(call.args_text),
            args_truncated: Boolean(call.args_truncated),
            result_text: stringValue(call.result_text),
            result_truncated: Boolean(call.result_truncated),
            error: typeof call.error === "string" ? call.error : null,
            duration_ms: typeof call.duration_ms === "number" ? call.duration_ms : null,
            duration_estimated: Boolean(call.duration_estimated),
            subtools: Array.isArray(call.subtools)
              ? call.subtools.map((sub) => {
                  const row = record(sub);
                  return {
                    name: stringValue(row.name),
                    server: typeof row.server === "string" ? row.server : null,
                    tool: typeof row.tool === "string" ? row.tool : null,
                    args: record(row.args),
                    args_text: stringValue(row.args_text),
                    args_truncated: Boolean(row.args_truncated),
                    result_text: stringValue(row.result_text),
                    result_truncated: Boolean(row.result_truncated),
                    error: typeof row.error === "string" ? row.error : null,
                    duration_ms: typeof row.duration_ms === "number" ? row.duration_ms : null,
                    duration_estimated: Boolean(row.duration_estimated),
                    subtools: [],
                  } satisfies TrajectoryToolCallDetail;
                })
              : [],
          } satisfies TrajectoryToolCallDetail;
        })
      : [],
    has_more: Boolean(raw.has_more),
    source_step_index:
      typeof raw.source_step_index === "number" ? raw.source_step_index : null,
    parent_step_index:
      typeof raw.parent_step_index === "number" ? raw.parent_step_index : null,
    depth: numberValue(raw.depth),
    call_id: typeof raw.call_id === "string" ? raw.call_id : null,
  };
}

export function normalizeTrajectoryExecutorDetail(
  value: unknown,
): TrajectoryExecutorDetail | null {
  const raw = record(value);
  if (raw.surface !== TRAJECTORY_EXECUTOR_SURFACE) return null;
  return {
    surface: TRAJECTORY_EXECUTOR_SURFACE,
    job_id: stringValue(raw.job_id),
    stdout: stringValue(raw.stdout),
    stderr: stringValue(raw.stderr),
    truncated: Boolean(raw.truncated),
  };
}
