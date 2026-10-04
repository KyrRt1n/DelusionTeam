import { Children, isValidElement } from "react";
import { describe, expect, it } from "vitest";

import ChromaticRefraction from "./ChromaticRefraction.js";
import { choiceRefractionMap } from "./choiceGlass.js";

type Pixel = [number, number, number, number];
type Sample = (x: number, y: number) => Pixel;
type Primitive = { in: string; in2: string; scale: string; values: string; mode: string; operator: string; result?: string };
const channels = [0, 1, 2, 3] as const;
const clamp = (value: number) => Math.max(0, Math.min(value, 1));
const premultiply = ([r, g, b, a]: Pixel): Pixel => [r * a, g * a, b * a, a];

// Evaluate the emitted SVG graph with the spec's premultiplied pixel operations.
// This catches channel leakage, opaque output, alpha union, and a dimmed centre.
function optics(source: Sample, rim: Sample, input = "SourceGraphic"): Sample {
  const images = new Map<string, Sample>([[input, source], ["rim", rim]]);
  let output = source;
  for (const node of Children.toArray(ChromaticRefraction({ input }).props.children)) {
    if (!isValidElement<Primitive>(node)) throw new Error("Expected an SVG primitive");
    const props = node.props;
    const first = images.get(props.in);
    const second = images.get(props.in2);
    if (!first) throw new Error(`Unknown filter input: ${props.in}`);
    if (node.type === "feDisplacementMap") {
      if (!second) throw new Error("Missing displacement map");
      output = (x, y) => {
        const map = second(x, y);
        return first(x + Number(props.scale) * (map[0] - 0.5), y + Number(props.scale) * (map[1] - 0.5));
      };
    } else if (node.type === "feColorMatrix") {
      const matrix = props.values.trim().split(/\s+/).map(Number);
      output = (x, y) => {
        const pixel = first(x, y);
        const straight = pixel[3] ? [pixel[0] / pixel[3], pixel[1] / pixel[3], pixel[2] / pixel[3], pixel[3], 1] : [0, 0, 0, 0, 1];
        const result = channels.map((row) => clamp(straight.reduce((sum, value, column) => sum + value * (matrix[row * 5 + column] ?? 0), 0))) as Pixel;
        return premultiply(result);
      };
    } else if (node.type === "feBlend" && props.mode === "screen") {
      if (!second) throw new Error("Missing blend input");
      output = (x, y) => {
        const a = first(x, y);
        const b = second(x, y);
        return channels.map((channel) => a[channel] + b[channel] - a[channel] * b[channel]) as Pixel;
      };
    } else if (node.type === "feComposite" && props.operator === "in") {
      if (!second) throw new Error("Missing alpha mask");
      output = (x, y) => first(x, y).map((value) => value * second(x, y)[3]) as Pixel;
    } else throw new Error(`Unsupported filter primitive: ${String(node.type)}`);
    if (props.result) images.set(props.result, output);
  }
  return output;
}

function mapSample(width: number, height: number, radius: number): Sample {
  const map = choiceRefractionMap(width, height, radius);
  return (x, y) => {
    const offset = (Math.floor(y) * map.width + Math.floor(x)) * 4;
    return Array.from(map.pixels.slice(offset, offset + 4), (value) => value / 255) as Pixel;
  };
}

describe("chromatic glass refraction", () => {
  it.each([0, 0.05, 0.45, 1])("reconstructs neutral pixels and their original alpha %s", (alpha) => {
    const source: Sample = (x, y) => premultiply([0.2 + x / 1000, 0.5 + y / 1000, 0.9, alpha]);
    const filtered = optics(source, () => [0.5, 0.5, 0.5, 1]);
    channels.forEach((channel) => expect(filtered(20, 30)[channel]).toBeCloseTo(source(20, 30)[channel], 12));
  });

  it("separates real grey backdrop edges in opposite directions at the two rims", () => {
    const source: Sample = (x) => premultiply([x / 240, x / 240, x / 240, 1]);
    const filtered = optics(source, mapSample(240, 48, 12));
    const left = filtered(5, 24);
    const right = filtered(234, 24);
    expect(left[0]).toBeGreaterThan(left[1] + 0.003);
    expect(left[1]).toBeGreaterThan(left[2] + 0.003);
    expect(right[0]).toBeLessThan(right[1] - 0.003);
    expect(right[1]).toBeLessThan(right[2] - 0.003);
    expect(left[0] - left[2]).toBeLessThan(0.009);
    // The existing 8-bit neutral map has only a subpixel quantization offset.
    const centre = filtered(120, 24);
    expect(Math.max(...centre.slice(0, 3)) - Math.min(...centre.slice(0, 3))).toBeLessThan(0.00004);
  });

  it("restores the ordinary refracted alpha even when RGB samples have different opacity", () => {
    const source: Sample = (x, y) => premultiply([0.25 + x / 600, 0.5, 0.1 + y / 100, 0.1 + x / 400]);
    const rim = mapSample(240, 48, 12);
    const [rx, ry] = rim(5, 24);
    const displaced = (scale: number) => source(5 + scale * (rx - 0.5), 24 + scale * (ry - 0.5));
    const red = displaced(18);
    const green = displaced(16);
    const blue = displaced(14);
    const expected = premultiply([red[0] / red[3], green[1] / green[3], blue[2] / blue[3], green[3]]);
    const result = optics(source, rim)(5, 24);
    channels.forEach((channel) => expect(result[channel]).toBeCloseTo(expected[channel], 12));
  });

  it("uses a preblurred backdrop input without injecting colour into uniform material", () => {
    const source: Sample = () => premultiply([0.36, 0.36, 0.36, 0.6]);
    const result = optics(source, mapSample(240, 48, 12), "backdrop")(5, 24);
    channels.forEach((channel) => expect(result[channel]).toBeCloseTo(source(5, 24)[channel], 12));
  });
});
