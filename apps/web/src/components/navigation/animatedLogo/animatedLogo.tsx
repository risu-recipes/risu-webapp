import type { FC } from "react";
import { useRef } from "react";
import { logoBackground, logoShapes } from "./logoShapes";
import { useLookUp } from "./useLookUp";

/** The logo as a drawing whose squirrel looks up while the mouse is on it. Decoration, so it needs a name next to it. */
export const AnimatedLogo: FC<{ size: number }> = ({ size }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const hover = useLookUp(svgRef);
  return (
    <svg ref={svgRef} viewBox="0 0 1024 1024" width={size} height={size} className="block flex-none" aria-hidden {...hover}>
      <rect width="1024" height="1024" rx="228" fill={logoBackground} />
      <g transform="translate(512 512) scale(1.32) translate(-511.5 -513)">
        {logoShapes.map(({ fill, d }) => <path key={d} fill={fill} d={d} />)}
      </g>
    </svg>
  );
};
