/** Buttons, tables, messages and hidden text. */
import { css } from 'lit';

export const baseStyles = css`
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  p {
    margin: 0;
  }
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 44px;
    min-height: 44px;
    padding: 0 10px;
    border: 0;
    border-radius: 22px;
    font: inherit;
    color: inherit;
    background: none;
    cursor: pointer;
  }
  button:focus-visible,
  svg:focus-visible,
  .scroll:focus-visible {
    outline: 2px solid var(--bc-accent);
    outline-offset: 2px;
  }
  button[aria-disabled='true'] {
    cursor: default;
  }
  /* Not the button itself: its focus outline has to stay visible. */
  button[aria-disabled='true'] > * {
    opacity: 0.4;
  }
  ha-icon {
    flex: none;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    padding: 7px 0 7px 8px;
    border-top: 1px solid var(--bc-line);
    font-weight: 400;
    text-align: right;
    vertical-align: bottom;
    /* With large text on a phone, the columns would not fit otherwise. */
    overflow-wrap: anywhere;
    hyphens: auto;
  }
  tr > :first-child {
    padding-left: 0;
    text-align: left;
  }
  thead th,
  thead td {
    border: 0;
    font-size: 13px;
    color: var(--secondary-text-color, #5f6368);
  }
  .message {
    display: flex;
    gap: 8px;
    margin: 8px 0;
    font-size: 13px;
    line-height: 1.385;
    --mdc-icon-size: 18px;
  }
  .warn ha-icon {
    color: var(--bc-warning);
  }
  .muted {
    color: var(--secondary-text-color, #5f6368);
  }
  @media (forced-colors: active) {
    button {
      border: 1px solid ButtonBorder;
    }
  }
`;
