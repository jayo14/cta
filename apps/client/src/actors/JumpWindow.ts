/** Grace for the jump key (s): a press just before landing still counts, and so does one just after the ground ends. */
export const BUFFER = 0.14, COYOTE = 0.12;

/** `since` the key went down (-1: not waiting), `air` time off the ground, `vy` upward speed. */
export function mayJump(since: number, air: number, vy: number) { return since >= 0 && since <= BUFFER && air <= COYOTE && vy <= 0.1; }
