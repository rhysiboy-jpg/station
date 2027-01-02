// Times what the game and the graphics card do in each frame, for the speed test (#417).

/** Adds up what the game and the graphics card do, frame by frame. */
export function createMeter() {
  let on = false;
  let work = 0;
  let asked = 0;
  let cardTimes: number[] = [];
  let card: { gl: WebGL2RenderingContext; timer: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } } | null = null;
  const waiting: WebGLQuery[] = [];
  const collect = (): void => {
    if (!card) return;
    const { gl, timer } = card;
    // The card was interrupted, and its figures mean nothing.
    if (gl.getParameter(timer.GPU_DISJOINT_EXT)) for (const query of waiting.splice(0)) gl.deleteQuery(query);
    while (waiting[0] && gl.getQueryParameter(waiting[0], gl.QUERY_RESULT_AVAILABLE)) {
      const query = waiting.shift()!;
      cardTimes.push(Number(gl.getQueryParameter(query, gl.QUERY_RESULT)) / 1e6);
      gl.deleteQuery(query);
    }
  };
  return {
    start(): void {
      on = true;
      work = asked = 0;
      cardTimes = [];
    },
    stop(): void {
      on = false;
      if (card) for (const query of waiting.splice(0)) card.gl.deleteQuery(query);
    },
    timed(gl: WebGL2RenderingContext | undefined, frame: () => void): void {
      if (!on) return frame();
      if (gl && card?.gl !== gl) {
        const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2") as NonNullable<typeof card>["timer"] | null;
        card = timer && { gl, timer };
      }
      collect();
      const query = card?.gl.createQuery() ?? null;
      if (card && query) card.gl.beginQuery(card.timer.TIME_ELAPSED_EXT, query);
      const from = performance.now();
      try {
        frame();
      } finally {
        work += performance.now() - from;
        if (card && query) {
          card.gl.endQuery(card.timer.TIME_ELAPSED_EXT);
          waiting.push(query);
          asked++;
        }
      }
    },
    /** Milliseconds of each, over this long. The card answers a few frames late: those still to come count as the others did. */
    over(ms: number): { work: number; card: number | null } {
      const drawn = cardTimes.reduce((a, b) => a + b, 0);
      return { work: (work * 1000) / ms, card: cardTimes.length === 0 ? null : ((drawn / cardTimes.length) * asked * 1000) / ms };
    },
  };
}
