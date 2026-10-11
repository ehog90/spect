export type OverlayPlacement = 'top' | 'bottom' | 'left' | 'right';

export interface PositionOptions {
   /** gap in px between anchor and floating element */
   offset?: number;
   /** min distance from the viewport edge */
   viewportPadding?: number;
}

export interface PositionResult {
   top: number;
   left: number;
   placement: OverlayPlacement;
   /** distance (px) of the anchor centre from the top/left of the floating box — for arrow alignment */
   arrowOffset: number;
}

const OPPOSITE: Record<OverlayPlacement, OverlayPlacement> = {
   top: 'bottom',
   bottom: 'top',
   left: 'right',
   right: 'left',
};

/**
 * Viewport-aware positioning for body-attached overlays (tooltips, popovers, typeahead panels).
 * Returns fixed-coordinate top/left (clamped into the viewport), the resolved placement after
 * flipping when there isn't enough room, and an arrow offset so the arrow stays on the anchor.
 * Pure, dependency-free — this is the in-house replacement for popper/ngx positioning.
 */
export function computeOverlayPosition(
   anchor: DOMRect,
   floating: { width: number; height: number },
   placement: OverlayPlacement,
   options: PositionOptions = {},
): PositionResult {
   const offset = options.offset ?? 8;
   const pad = options.viewportPadding ?? 8;
   const vw = window.innerWidth;
   const vh = window.innerHeight;

   const space: Record<OverlayPlacement, number> = {
      top: anchor.top,
      bottom: vh - anchor.bottom,
      left: anchor.left,
      right: vw - anchor.right,
   };
   const needed =
      placement === 'top' || placement === 'bottom' ? floating.height + offset : floating.width + offset;

   let resolved = placement;
   if (space[placement] < needed && space[OPPOSITE[placement]] > space[placement]) {
      resolved = OPPOSITE[placement];
   }

   let top = 0;
   let left = 0;
   switch (resolved) {
      case 'top':
         top = anchor.top - floating.height - offset;
         left = anchor.left + anchor.width / 2 - floating.width / 2;
         break;
      case 'bottom':
         top = anchor.bottom + offset;
         left = anchor.left + anchor.width / 2 - floating.width / 2;
         break;
      case 'left':
         left = anchor.left - floating.width - offset;
         top = anchor.top + anchor.height / 2 - floating.height / 2;
         break;
      case 'right':
         left = anchor.right + offset;
         top = anchor.top + anchor.height / 2 - floating.height / 2;
         break;
   }

   const clampedLeft = clamp(left, pad, Math.max(pad, vw - floating.width - pad));
   const clampedTop = clamp(top, pad, Math.max(pad, vh - floating.height - pad));

   let arrowOffset: number;
   if (resolved === 'top' || resolved === 'bottom') {
      arrowOffset = anchor.left + anchor.width / 2 - clampedLeft;
   } else {
      arrowOffset = anchor.top + anchor.height / 2 - clampedTop;
   }

   return { top: clampedTop, left: clampedLeft, placement: resolved, arrowOffset };
}

function clamp(value: number, min: number, max: number): number {
   return Math.min(Math.max(value, min), max);
}
