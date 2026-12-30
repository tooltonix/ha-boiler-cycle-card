/** What all charts have in common: choosing a mark by tap and keyboard, and the pattern for gaps. */
import { css, html, type SVGTemplateResult, svg, type TemplateResult } from 'lit';

/** The index of the item with the smallest distance. */
export function nearest<T>(items: T[], distance: (item: T) => number): number {
  let best = 0;
  let least = Number.POSITIVE_INFINITY;
  items.forEach((item, index) => {
    const value = distance(item);
    if (value < least) [best, least] = [index, value];
  });
  return best;
}

export const hatch = (id: string): SVGTemplateResult => svg`<defs>
  <pattern id=${id} width="6" height="6" patternUnits="userSpaceOnUse"
    patternTransform="rotate(45)">
    <rect class="hatch" width="2" height="6"></rect>
  </pattern>
</defs>`;

/**
 * A chart whose marks can be chosen. It is one stop for the Tab key, and arrow keys, Home and End
 * move within it. To screen readers it is a slider: the only role that says its current value.
 */
export function renderSlider(chart: {
  name: string;
  id: string;
  label: string;
  height: number;
  index: number;
  count: number;
  /** The chosen mark in words. */
  text: string;
  choose: (index: number) => void;
  /** The mark next to a point. Both are shares of the size of the chart, from 0 to 1. */
  pick: (x: number, y: number) => number;
  content: SVGTemplateResult;
}): TemplateResult {
  const { index, count, choose } = chart;
  const onKey = (event: KeyboardEvent): void => {
    const target = {
      ArrowLeft: index - 1,
      ArrowDown: index - 1,
      ArrowRight: index + 1,
      ArrowUp: index + 1,
      Home: 0,
      End: count - 1,
    }[event.key];
    if (target === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
    // Otherwise the page would scroll.
    event.preventDefault();
    choose(Math.min(count - 1, Math.max(0, target)));
  };
  const onClick = (event: MouseEvent): void => {
    const box = (event.currentTarget as Element).getBoundingClientRect();
    choose(
      chart.pick((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height),
    );
  };
  return html`<svg
    class="${chart.name} choice"
    height=${chart.height}
    role="slider"
    tabindex="0"
    data-focus=${chart.id}
    aria-label=${chart.label}
    aria-valuemin="1"
    aria-valuemax=${count}
    aria-valuenow=${index + 1}
    aria-valuetext=${chart.text}
    @keydown=${onKey}
    @click=${onClick}
  >
    <g aria-hidden="true">${chart.content}</g>
  </svg>`;
}

export const chartStyles = css`
  svg {
    display: block;
    width: 100%;
    overflow: visible;
  }
  svg text {
    font-size: 12px;
    fill: var(--secondary-text-color, #5f6368);
  }
  .hatch {
    fill: var(--bc-edge);
  }
  .choice:focus-visible {
    outline-width: 3px;
  }
  .choice {
    cursor: pointer;
    /* The page still scrolls if a finger moves over a chart. */
    touch-action: pan-y;
    border-radius: 4px;
  }
`;
