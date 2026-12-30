/** Stand-ins for the elements of Home Assistant that the card uses. */

// From Material Design Icons, except fire-off, which is only similar.
const SHAPES: Record<string, string> = {
  'mdi:check-circle':
    'M12 2C6.5 2 2 6.5 2 12S6.5 22 12 22 22 17.5 22 12 17.5 2 12 2M10 17L5 12L6.41 10.59L10 14.17L17.59 6.58L19 8L10 17Z',
  'mdi:alert': 'M13 14H11V9H13M13 18H11V16H13M1 21H23L12 2L1 21Z',
  'mdi:alert-circle':
    'M13,13H11V7H13M13,17H11V15H13M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2Z',
  'mdi:fire':
    'M17.66 11.2C17.43 10.9 17.15 10.64 16.89 10.38C16.22 9.78 15.46 9.35 14.82 8.72C13.33 7.26 13 4.85 13.95 3C13 3.23 12.17 3.75 11.46 4.32C8.87 6.4 7.85 10.07 9.07 13.22C9.11 13.32 9.15 13.42 9.15 13.55C9.15 13.77 9 13.97 8.8 14.05C8.57 14.15 8.33 14.09 8.14 13.93C8.08 13.88 8.04 13.83 8 13.76C6.87 12.33 6.69 10.28 7.45 8.64C5.78 10 4.87 12.3 5 14.47C5.06 14.97 5.12 15.47 5.29 15.97C5.43 16.57 5.7 17.17 6 17.7C7.08 19.43 8.95 20.67 10.96 20.92C13.1 21.19 15.39 20.8 17.03 19.32C18.86 17.66 19.5 15 18.56 12.72L18.43 12.46C18.22 12 17.66 11.2 17.66 11.2M14.5 17.5C14.22 17.74 13.76 18 13.4 18.1C12.28 18.5 11.16 17.94 10.5 17.28C11.69 17 12.4 16.12 12.61 15.23C12.78 14.43 12.46 13.77 12.33 13C12.21 12.26 12.23 11.63 12.5 10.94C12.69 11.32 12.89 11.7 13.13 12C13.9 13 15.11 13.44 15.37 14.8C15.41 14.94 15.43 15.08 15.43 15.23C15.46 16.05 15.1 16.95 14.5 17.5H14.5Z',
  'mdi:help-circle-outline':
    'M11,18H13V16H11V18M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,6A4,4 0 0,0 8,10H10A2,2 0 0,1 12,8A2,2 0 0,1 14,10C14,12 11,11.75 11,15H13C13,12.75 16,12.5 16,10A4,4 0 0,0 12,6Z',
  'mdi:information-outline':
    'M11,9H13V7H11M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M11,17H13V11H11V17Z',
  'mdi:chevron-left': 'M15.41,16.58L10.83,12L15.41,7.41L14,6L8,12L14,18L15.41,16.58Z',
  'mdi:chevron-right': 'M8.59,16.58L13.17,12L8.59,7.41L10,6L16,12L10,18L8.59,16.58Z',
  'mdi:table':
    'M5,4H19A2,2 0 0,1 21,6V18A2,2 0 0,1 19,20H5A2,2 0 0,1 3,18V6A2,2 0 0,1 5,4M5,8V12H11V8H5M13,8V12H19V8H13M5,14V18H11V14H5M13,14V18H19V14H13Z',
  'mdi:compare-horizontal': 'M9,14H2V16H9V19L13,15L9,11V14M15,13V10H22V8H15V5L11,9L15,13Z',
  'mdi:chart-bar': 'M22,21H2V3H4V19H6V10H10V19H12V6H16V19H18V14H22V21Z',
  'mdi:fire-off':
    'M3 4.3L4.3 3L21 19.7L19.7 21L17.6 18.9A7.5 7.5 0 0 1 5.6 11.5C5.8 10.7 6.2 9.9 6.8 9.2L3 5.4zM11.5 4.3C12.2 3.7 13 3.2 14 3C13 4.9 13.3 7.3 14.8 8.7C15.5 9.4 16.2 9.8 16.9 10.4C17.7 11.2 18.6 12.7 18.9 14.2L9.4 6.7C9.9 5.8 10.6 5 11.5 4.3z',
};

class StubIcon extends HTMLElement {
  set icon(value: string) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    // As in Home Assistant: larger text around an icon does not move it.
    svg.style.display = 'block';
    const shape = document.createElementNS(svg.namespaceURI, 'path');
    shape.setAttribute('d', SHAPES[value] ?? '');
    shape.setAttribute('fill', 'currentColor');
    svg.append(shape);
    this.replaceChildren(svg);
  }

  connectedCallback(): void {
    this.style.display = 'inline-block';
    this.style.width = this.style.height = 'var(--mdc-icon-size, 24px)';
    const name = this.getAttribute('icon');
    if (name) this.icon = name;
  }
}

class StubCard extends HTMLElement {
  connectedCallback(): void {
    this.style.background = 'var(--card-background-color)';
    this.style.borderRadius = '12px';
    this.style.border = '1px solid var(--divider-color)';
  }
}

customElements.define('ha-icon', StubIcon);
customElements.define('ha-card', StubCard);
