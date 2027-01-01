import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
/**
 * Shrinks a fixed-width child to fit the pane (never enlarges). The export ref
 * points at the unscaled renderer inside, so PNG/PDF stay full resolution.
 */
export default function FitWidth({
  width,
  children,
}: {
  width: number;
  children: ReactNode;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [h, setH] = useState<number | undefined>(undefined);
  useLayoutEffect(() => {
    const box = boxRef.current;
    const inner = innerRef.current;
    if (!box || !inner) return;
    const compute = () => {
      const s = Math.min(1, Math.max(box.clientWidth, 80) / width);
      setScale(s);
      setH(inner.offsetHeight * s);
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(box);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [width]);
  return (
    <div
      ref={boxRef}
      className="w-full"
      data-testid={width === 390 ? "text-preview-fit" : "email-preview-fit"}
      data-scale={scale.toFixed(3)}
    >
      <div style={{ width: width * scale, height: h, margin: "0 auto" }}>
        <div
          ref={innerRef}
          style={{
            width,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
