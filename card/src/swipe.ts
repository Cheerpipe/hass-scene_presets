/**
 * Moves the line of presets with the finger. The browser gives a swipe that is not quite
 * horizontal to the page, and the bottom sheet of Home Assistant takes, to close itself,
 * any that goes down a single pixel. So the line decides first, and keeps what is its own.
 */

/** A swipe is of the line up to about 63° from the horizontal. */
const SLOPE = 2;
/** Shorter than this, a vertical move may only be the finger settling. */
const SETTLE = 3;
/** How long the line goes on after the finger leaves, in ms, as the native scroll does. */
const GLIDE = 325;
/** Slower than this, in px/ms, it stays where the finger left it. */
const SLOW = 0.05;
/** The speed is the one of the last moments of the swipe, in ms. */
const RECENT = 100;

export type Way = "line" | "page" | undefined;
/** Whose a swipe is, or undefined while it is too short to tell. */
export const wayOf = (dx: number, dy: number): Way => {
  if (Math.abs(dx) * SLOPE >= Math.abs(dy) && dx) return "line";
  return Math.hypot(dx, dy) < SETTLE ? undefined : "page";
};

export interface Sample {
  x: number;
  at: number;
}
/** Speed of the finger when it leaves, in px/ms. None if it had stopped. */
export const speedOf = (samples: Sample[], now: number): number => {
  const last = samples[samples.length - 1];
  const first = last && samples.find((s) => last.at - s.at <= RECENT);
  if (!first || now - last.at > RECENT || last.at <= first.at) return 0;
  const speed = (last.x - first.x) / (last.at - first.at);
  return Math.abs(speed) < SLOW ? 0 : speed;
};

export class Swipe {
  private line?: HTMLElement;
  private from = { id: 0, x: 0, y: 0 };
  private way: Way;
  private samples: Sample[] = [];
  /** What the line could not move yet: it may only move by whole pixels. */
  private rest = 0;
  private frame = 0;
  private caught = false;

  start = (e: TouchEvent): void => {
    this.caught = this.stop();
    this.line = undefined;
    const touch = e.touches[0];
    const line = e.currentTarget as HTMLElement;
    if (!touch || e.touches.length > 1 || line.scrollWidth <= line.clientWidth) return;
    this.line = line;
    this.from = { id: touch.identifier, x: touch.clientX, y: touch.clientY };
    this.way = undefined;
    this.rest = 0;
    this.samples = [];
  };

  move = (e: TouchEvent): void => {
    const touch = e.touches[0];
    if (!this.line || !touch) return;
    if (e.touches.length > 1 || touch.identifier !== this.from.id) {
      this.line = undefined;
      return;
    }
    const { clientX: x, clientY: y } = touch;
    if (!this.way) {
      // Once the page moves, it is too late.
      this.way = e.cancelable ? wayOf(x - this.from.x, y - this.from.y) : "page";
      // From here, not from where it began: the browser may have kept the first pixels.
      if (this.way === "line") this.samples = [{ x, at: e.timeStamp }];
    }
    if (this.way === "page") {
      this.line = undefined;
      return;
    }
    // Nobody above needs to know: not the sheet of the popup, not the swipes between views.
    e.stopPropagation();
    if (!this.way) return;
    if (e.cancelable) e.preventDefault();
    const last = this.samples[this.samples.length - 1]!;
    this.scroll(this.line, last.x - x);
    this.samples.push({ x, at: e.timeStamp });
    if (this.samples.length > 20) this.samples.shift();
  };

  end = (e: TouchEvent): void => {
    const { line, way, caught } = this;
    this.line = undefined;
    this.caught = false;
    // A tap that stops the line does not choose the preset below.
    if (caught && e.cancelable && e.type === "touchend") e.preventDefault();
    if (!line || way !== "line" || e.type !== "touchend") return;
    const speed = speedOf(this.samples, e.timeStamp);
    if (speed) this.glide(line, -speed);
  };

  /** Stops the line if it goes on by itself, and tells if it did. */
  stop(): boolean {
    const going = !!this.frame;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    return going;
  }

  private glide(line: HTMLElement, speed: number): void {
    const far = speed * GLIDE;
    let start = 0;
    let done = 0;
    const step = (now: number): void => {
      start ||= now;
      const at = far * (1 - Math.exp((start - now) / GLIDE));
      const moved = this.scroll(line, at - done);
      done = at;
      this.frame = moved && Math.abs(far - at) > 0.5 ? requestAnimationFrame(step) : 0;
    };
    this.frame = requestAnimationFrame(step);
  }

  /** By steps, not to a place: the line may change while it moves. False at its ends. */
  private scroll(line: HTMLElement, by: number): boolean {
    const want = this.rest + by;
    const before = line.scrollLeft;
    line.scrollLeft = before + want;
    this.rest = want - (line.scrollLeft - before);
    if (Math.abs(this.rest) <= 1) return true;
    this.rest = 0;
    return false;
  }
}
