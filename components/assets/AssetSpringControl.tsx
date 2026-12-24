import {
  CSSProperties,
  KeyboardEvent,
  PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  changeBase,
  clamp,
  moveValue,
  pullToRate,
} from "../../utils/springControl";
import classes from "./AssetSpringControl.module.css";

type AssetSpringControlProps = {
  label: string;
  value: number;
  valueText?: string;
  /** Typical size of the value; sets the speed when the value is near zero. */
  reference: number;
  max: number;
  /** Finest decimals worth producing for a value of the given size. */
  getMaxDecimals?: (value: number) => number;
  onChange: (value: number) => void;
};

type Drag = {
  pointerId: number;
  startX: number;
  /** Pixels from center to a full pull. */
  travel: number;
  pull: number;
  startValue: number;
  exact: number;
  shown: number;
  max: number;
  frame: number;
  lastFrameAt: number;
  lastEmitAt: number;
};

/** Every change recalculates the whole position, so don't emit every frame. */
const EMIT_INTERVAL_MS = 50;
/** Caps the jump after a stalled frame. */
const MAX_FRAME_MS = 100;

/** Space kept between the handle's center and the ends; see the CSS module. */
const HANDLE_INSET_PX = 24;

const KEY_STEPS: Record<string, number> = {
  ArrowRight: 0.001,
  ArrowUp: 0.001,
  ArrowLeft: -0.001,
  ArrowDown: -0.001,
  PageUp: 0.1,
  PageDown: -0.1,
};

/**
 * Spring-loaded control: hold the handle away from center and the value keeps
 * moving, faster the further it is pulled; let go and it returns to center.
 */
export const AssetSpringControl = ({
  label,
  value,
  valueText,
  reference,
  max,
  getMaxDecimals,
  onChange,
}: AssetSpringControlProps) => {
  const [pull, setPull] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<Drag | null>(null);

  // The animation loop outlives the render that started it.
  const latest = useRef({ reference, getMaxDecimals, onChange });
  useEffect(() => {
    latest.current = { reference, getMaxDecimals, onChange };
  });

  const endDrag = () => {
    if (!dragRef.current) return;
    cancelAnimationFrame(dragRef.current.frame);
    dragRef.current = null;
    setIsDragging(false);
    setPull(0);
  };

  useEffect(() => {
    // Without this, switching windows mid-pull could leave the value running.
    window.addEventListener("blur", endDrag);
    return () => {
      window.removeEventListener("blur", endDrag);
      if (dragRef.current) cancelAnimationFrame(dragRef.current.frame);
      dragRef.current = null;
    };
  }, []);

  const tick = (now: number) => {
    const drag = dragRef.current;
    if (!drag) return;
    drag.frame = requestAnimationFrame(tick);

    const elapsed = clamp(now - drag.lastFrameAt, 0, MAX_FRAME_MS) / 1000;
    drag.lastFrameAt = now;

    const rate = pullToRate(drag.pull);
    if (!rate) return;

    const base = changeBase(drag.exact, latest.current.reference);
    const speed = rate * base;
    const moved = moveValue({
      exact: drag.exact,
      shown: drag.shown,
      delta: speed * elapsed,
      granularity: Math.abs(speed) / 8,
      max: drag.max,
      maxDecimals: latest.current.getMaxDecimals?.(base),
    });
    drag.exact = moved.exact;

    if (moved.shown === drag.shown) return;
    if (now - drag.lastEmitAt < EMIT_INTERVAL_MS) return;
    drag.shown = moved.shown;
    drag.lastEmitAt = now;
    latest.current.onChange(moved.shown);
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current || event.button !== 0 || !event.isPrimary) return;
    const { currentTarget, pointerId, clientX } = event;
    currentTarget.setPointerCapture?.(pointerId);

    const startValue = Number.isFinite(value) ? value : 0;
    dragRef.current = {
      pointerId,
      startX: clientX,
      travel: Math.max(currentTarget.clientWidth / 2 - HANDLE_INSET_PX, 1),
      pull: 0,
      startValue,
      exact: startValue,
      shown: startValue,
      // A larger typed value stays put rather than snapping down to the limit.
      max: Math.max(max, startValue),
      frame: requestAnimationFrame(tick),
      lastFrameAt: performance.now(),
      lastEmitAt: 0,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    // Measured from where the pull began, so grabbing off-center doesn't jump.
    drag.pull = clamp((event.clientX - drag.startX) / drag.travel, -1, 1);
    setPull(drag.pull);
  };

  const handlePointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) endDrag();
  };

  const handlePointerCancel = (event: PointerEvent<HTMLDivElement>) => {
    // The browser took the gesture over as a scroll: undo what it changed.
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    endDrag();
    if (drag.shown !== drag.startValue) onChange(drag.startValue);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = KEY_STEPS[event.key];
    if (!step || dragRef.current) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();

    const isCoarse = event.shiftKey && event.key.startsWith("Arrow");
    const base = changeBase(value, reference);
    const delta = step * (isCoarse ? 10 : 1) * base;
    const decimals = getMaxDecimals?.(base);
    // Always move by at least one visible digit.
    const smallest = decimals === undefined ? 0 : 10 ** -decimals;
    const size = Math.max(Math.abs(delta), smallest);
    const { shown } = moveValue({
      exact: value,
      shown: value,
      delta: Math.sign(delta) * size,
      granularity: size,
      max: Math.max(max, value),
      maxDecimals: decimals,
    });
    if (shown !== value) onChange(shown);
  };

  const isAtLimit = (pull > 0 && value >= max) || (pull < 0 && value <= 0);

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.max(max, value)}
      aria-valuenow={value}
      aria-valuetext={valueText}
      className={classes.root}
      data-dragging={isDragging || undefined}
      data-at-limit={isAtLimit || undefined}
      style={
        {
          "--pull": pull,
          "--pull-left": Math.min(pull, 0),
          "--pull-size": Math.abs(pull),
          "--inset": `${HANDLE_INSET_PX}px`,
        } as CSSProperties
      }
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onLostPointerCapture={handlePointerEnd}
      onPointerCancel={handlePointerCancel}
      onKeyDown={handleKeyDown}
    >
      <div className={classes.track} aria-hidden>
        <span>−</span>
        <span>+</span>
      </div>
      <div className={classes.fill} />
      <div className={classes.handle} />
    </div>
  );
};

export default AssetSpringControl;
