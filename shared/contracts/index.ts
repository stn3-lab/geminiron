/**
 * Single source of truth for cross-surface wire DTOs.
 *
 * Backend (`src/`) and frontend (`ui/src/`) both import from this barrel, so a
 * payload field can never drift between the two hand-maintained copies again.
 * Everything here is a pure type declaration: the barrel emits zero runtime
 * bytes and has no `node:*`, `src/`, `ui/`, or DOM dependencies.
 */

export type * from "./monitor";
export type * from "./trajectory";
export type * from "./cockpit";
