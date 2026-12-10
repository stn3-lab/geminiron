/**
 * Monochrome inline icons used by the side-panel chrome.
 *
 * Keeping them as markup constants makes the no-emoji rule testable without a
 * DOM and keeps the shell template readable.
 */

/** Monochrome settings sliders for the side-panel header. */
export const SIDE_SETTINGS_ICON = `<svg class="side-gear-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
            <path d="M4 6h4M14 6h6M4 12h9M18 12h2M4 18h2M12 18h8"/>
            <circle cx="11" cy="6" r="2"/>
            <circle cx="15.5" cy="12" r="2"/>
            <circle cx="9" cy="18" r="2"/>
          </svg>`;
