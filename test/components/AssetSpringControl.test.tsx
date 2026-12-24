import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";

import { AssetSpringControl } from "../../components/assets/AssetSpringControl";

const WIDTH = 248; // 100px of travel either side of center

const Harness = ({ onChange }: { onChange: (value: number) => void }) => {
  const [value, setValue] = useState(100);
  return (
    <AssetSpringControl
      label="WETH Quantity"
      value={value}
      reference={100}
      max={2000}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
};

const setup = () => {
  const onChange = jest.fn();
  const view = render(<Harness onChange={onChange} />);
  const control = screen.getByRole("slider");
  Object.defineProperty(control, "clientWidth", { value: WIDTH });
  const send = (type: string, clientX = 0) =>
    fireEvent(
      control,
      Object.assign(new MouseEvent(type, { bubbles: true, clientX }), {
        pointerId: 1,
        isPrimary: true,
      }),
    );
  const value = () => Number(control.getAttribute("aria-valuenow"));
  const pull = () => control.style.getPropertyValue("--pull");
  return { ...view, control, onChange, send, value, pull };
};

const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));

describe("AssetSpringControl", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("keeps changing while held, then stops and re-centers on release", () => {
    const { send, value, pull } = setup();
    send("pointerdown", 124);
    send("pointermove", 174);
    wait(500);
    const early = value();
    expect(early).toBeGreaterThan(100);
    wait(500);
    const late = value();
    expect(late).toBeGreaterThan(early);
    expect(pull()).toBe("0.5");

    send("pointerup", 174);
    wait(1000);
    expect(value()).toBe(late);
    expect(pull()).toBe("0");
  });

  it("does nothing when grabbed off-center without pulling", () => {
    const { send, onChange } = setup();
    send("pointerdown", 230);
    wait(1000);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("stops at both limits", () => {
    const { send, value } = setup();
    send("pointerdown", 124);
    send("pointermove", 900);
    wait(10_000);
    expect(value()).toBe(2000);
    send("pointermove", -900);
    wait(10_000);
    expect(value()).toBe(0);
  });

  it("restores the value when the browser takes the gesture as a scroll", () => {
    const { send, value } = setup();
    send("pointerdown", 124);
    send("pointermove", 200);
    wait(300);
    expect(value()).not.toBe(100);
    send("pointercancel");
    wait(300);
    expect(value()).toBe(100);
  });

  it("stops when the window loses focus or the control goes away", () => {
    const { send, value, onChange, unmount } = setup();
    send("pointerdown", 124);
    send("pointermove", 200);
    wait(300);
    fireEvent(window, new Event("blur"));
    const stopped = value();
    wait(500);
    expect(value()).toBe(stopped);

    send("pointerdown", 124);
    send("pointermove", 200);
    unmount();
    onChange.mockClear();
    wait(500);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("moves in small and large steps from the keyboard", () => {
    const { control, value } = setup();
    fireEvent.keyDown(control, { key: "ArrowRight" });
    expect(value()).toBe(100.1);
    fireEvent.keyDown(control, { key: "ArrowLeft" });
    expect(value()).toBe(100);
    fireEvent.keyDown(control, { key: "ArrowRight", shiftKey: true });
    expect(value()).toBe(101);
    fireEvent.keyDown(control, { key: "PageDown" });
    expect(value()).toBeLessThan(92);
  });
});
