/**
 * Keeps the picture fluid by trading resolution for time, but only where that is what costs the time. Every cut is a trial: if the
 * frames do not get shorter (a display or a phone capped at 30 Hz, a busy processor) the sharp picture comes back and stays.
 */
export class Governor {
  constructor(min, { cut = 0.75, raise = 1.08, slowAt = 23, fastAt = 17.4 } = {}) { Object.assign(this, { min, cut, raise, slowAt, fastAt }); this.scale = 1; this.cap = 1; this.rest = 0; this.pause = 45000; this.good = 0; this.trial = null; this.#clear(); }
  #clear() { this.sum = this.n = this.fast = 0; }

  /** feed the length of a frame in ms; returns true when `scale` has changed */
  push(ms) {
    if (ms > 120) return false; // a hidden tab or a single long frame says nothing about the load
    this.rest = Math.max(0, this.rest - ms);
    if (this.trial) { // judge a cut by the frames after it, leaving out those of the change itself
      const t = this.trial; t.skip--; if (t.skip >= 0) return false; this.sum += ms; this.n++; if (this.sum < 700) return false;
      const now = this.sum / this.n; this.trial = null; this.#clear(); if (now < t.ms * 0.9) return false;
      this.scale = t.scale; this.rest = this.pause; this.pause *= 3; return true;
    }
    this.sum += ms; this.n++; if (this.sum < 700) return false;
    const mean = this.sum / this.n, span = this.sum; this.sum = this.n = 0;
    if (mean > this.slowAt) {
      this.fast = 0; if (this.rest || this.scale <= this.min) return false;
      if (this.good) { this.scale = this.cap = this.good; this.good = 0; return true; } // the last step up was one too many
      this.trial = { ms: mean, scale: this.scale, skip: 6 }; this.cap = Math.max(this.min, this.scale / this.raise); this.scale = Math.max(this.min, this.scale * this.cut); return true;
    }
    this.fast = mean < this.fastAt ? this.fast + span : 0;
    if (this.fast > 1500) this.good = 0; if (this.fast > 60000) this.cap = 1; // the load may have been a passing one
    const up = Math.min(this.cap, this.scale * this.raise); if (this.fast > 6000 && up > this.scale + 0.001) { this.good = this.scale; this.fast = 0; this.scale = up; return true; }
    return false;
  }
}
