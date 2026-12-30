/** Colours made from the theme, and the layout of the card. */
import { css } from 'lit';

export const cardStyles = css`
  :host {
    display: block;
    /* The colours of a theme alone can be too weak for thin bars. A part of the text colour makes
       them darker in light themes and lighter in dark ones. */
    --bc-text: var(--primary-text-color, #212121);
    --bc-accent: color-mix(in srgb, var(--primary-color, #03a9f4) 75%, var(--bc-text));
    --bc-heating: color-mix(in srgb, var(--deep-orange-color, #ff6f22) 88%, var(--bc-text));
    --bc-dhw: color-mix(in srgb, var(--blue-color, #2196f3) 85%, var(--bc-text));
    --bc-good: color-mix(in srgb, var(--success-color, #43a047) 80%, var(--bc-text));
    --bc-warning: color-mix(in srgb, var(--warning-color, #ffa600) 70%, var(--bc-text));
    --bc-bad: color-mix(in srgb, var(--error-color, #db4437) 80%, var(--bc-text));
    --bc-line: var(--divider-color, #e0e0e0);
    --bc-edge: color-mix(in srgb, var(--secondary-text-color, #5f6368) 85%, transparent);
    --bc-tint: color-mix(in srgb, var(--primary-color, #03a9f4) 12%, transparent);
  }
  ha-card {
    display: block;
    box-sizing: border-box;
    padding: 16px;
    overflow: clip;
    container-type: inline-size;
    font-size: 14px;
    line-height: 1.45;
    color: var(--bc-text);
  }
  /* As high as 20 px of text, so the card sees when the user makes the text larger. */
  .probe {
    position: absolute;
    visibility: hidden;
    width: 0;
    height: 1em;
    font-size: 20px;
  }
  header,
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0 8px;
  }
  header {
    flex-wrap: nowrap;
    margin: -8px -8px 4px 0;
  }
  h2,
  h3 {
    min-width: 0;
    margin: 0;
    font-weight: 500;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }
  h2 {
    font-size: 20px;
  }
  h3 {
    font-size: 16px;
  }
  .help {
    margin: 0 0 12px;
    padding: 12px;
    border-radius: 10px;
    background: var(--bc-tint);
  }
  .help p + p {
    margin-top: 8px;
  }
  .verdict,
  .now {
    display: flex;
    gap: 12px;
    align-items: flex-start;
  }
  .verdict {
    --mdc-icon-size: 32px;
  }
  .verdict strong {
    display: block;
    font-size: 22px;
    font-weight: 500;
    line-height: 1.25;
  }
  .now {
    margin-top: 16px;
  }
  .now strong {
    font-weight: 500;
  }
  .long ha-icon {
    color: var(--bc-good);
  }
  .rather_short ha-icon {
    color: var(--bc-warning);
  }
  .short_cycling ha-icon,
  .phases ha-icon {
    color: var(--bc-bad);
  }
  .none ha-icon,
  .now ha-icon {
    color: var(--secondary-text-color, #5f6368);
  }
  .now.burning ha-icon {
    color: var(--bc-heating);
  }
  section {
    margin-top: 20px;
    padding-top: 16px;
    border-top: 1px solid var(--bc-line);
  }
  .bar {
    min-height: 44px;
    margin: -8px 0 8px;
    row-gap: 8px;
  }
  .switch {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .switch button {
    border: 1px solid var(--bc-edge);
    border-radius: 22px;
  }
  .switch [aria-pressed='true'] {
    background: var(--bc-tint);
    box-shadow: inset 0 0 0 2px var(--bc-accent);
    font-weight: 600;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    margin: 4px 0 8px;
    font-size: 13px;
    color: var(--secondary-text-color, #5f6368);
  }
  .legend span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .legend i {
    flex: none;
    width: 12px;
    height: 12px;
    border-radius: 3px;
    forced-color-adjust: none;
  }
  .legend .heating {
    background: var(--bc-heating);
  }
  .legend .dhw {
    background: var(--bc-dhw);
  }
  .legend .phase {
    height: 4px;
    border-radius: 0;
    background: var(--bc-bad);
  }
  .legend .gap {
    background: repeating-linear-gradient(135deg, var(--bc-edge) 0 2px, transparent 2px 5px);
  }
  .step {
    display: flex;
    /* The buttons stay where they are when the text gets another line. */
    align-items: flex-start;
    gap: 4px;
    min-height: 68px;
    margin-top: 8px;
    border-radius: 10px;
    background: var(--bc-tint);
  }
  .step button {
    margin-top: 12px;
  }
  .step div {
    flex: 1;
    align-self: center;
    min-width: 0;
    padding: 8px 0;
  }
  .step strong {
    font-weight: 600;
  }
  .phases {
    margin: 12px 0 0;
    padding: 0;
    list-style: none;
    --mdc-icon-size: 20px;
  }
  .phases li {
    display: flex;
    gap: 8px;
    padding: 4px 0;
  }
  .phases p {
    margin: 0;
  }
  .causes {
    margin: 8px 0 12px;
  }
  .causes h4 {
    margin: 0;
    font-size: inherit;
    font-weight: 600;
  }
  .causes p {
    margin: 0 0 4px;
  }
  .phases span::first-letter {
    text-transform: uppercase;
  }
  .phases span {
    display: block;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    margin: 0 -10px;
  }
  .actions button {
    font-weight: 500;
    color: var(--bc-accent);
  }
  .details {
    margin-top: 16px;
  }
  .details .step {
    margin: 0 0 8px;
  }
  .details .note,
  .details .timeline {
    margin-top: 8px;
  }
  .scroll {
    max-height: 420px;
    overflow-y: auto;
  }
  /* As high as what will be there, so that little jumps. */
  .wait {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    min-height: 72px;
  }
  .wait.high {
    min-height: 380px;
  }
  dl {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 4px 16px;
    margin: 8px 0 0;
    font-size: 13px;
  }
  dt,
  dd {
    margin: 0;
    overflow-wrap: anywhere;
    hyphens: auto;
  }
  @container (min-width: 640px) {
    .top,
    .past {
      display: grid;
      grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
      gap: 32px;
    }
    .now,
    .details {
      margin-top: 0;
    }
  }
  @media (forced-colors: active) {
    :host {
      --bc-accent: Highlight;
      --bc-heating: CanvasText;
      --bc-dhw: LinkText;
      --bc-good: CanvasText;
      --bc-warning: CanvasText;
      --bc-bad: CanvasText;
      --bc-line: GrayText;
      --bc-edge: CanvasText;
      --bc-tint: transparent;
    }
    .switch [aria-pressed='true'] {
      border: 3px solid Highlight;
    }
    .help,
    .step {
      border: 1px solid CanvasText;
    }
    svg text {
      fill: CanvasText;
    }
  }
`;
