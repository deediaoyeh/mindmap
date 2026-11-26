import type { PositionedNode } from './types';

export type ArrowDirection =
  | 'ArrowUp'
  | 'ArrowDown'
  | 'ArrowLeft'
  | 'ArrowRight';

function centerOf(node: PositionedNode): { cx: number; cy: number } {
  return {
    cx: node.x + node.width / 2,
    cy: node.y + node.height / 2,
  };
}

/**
 * Spatial arrow-key navigation across positioned mind-map nodes.
 * Weights perpendicular alignment more heavily than distance so moving
 * up/down stays in the same column and left/right follows branches naturally.
 */
export function findNextSelectedNode(
  nodes: PositionedNode[],
  currentId: string,
  direction: ArrowDirection,
): string | null {
  const current = nodes.find((n) => n.topic.id === currentId);
  if (!current) return nodes[0]?.topic.id ?? null;

  const { cx, cy } = centerOf(current);

  let bestId: string | null = null;
  let bestScore = Infinity;

  for (const candidate of nodes) {
    if (candidate.topic.id === currentId) continue;
    const { cx: tx, cy: ty } = centerOf(candidate);
    const dx = tx - cx;
    const dy = ty - cy;

    let inDirection = false;
    let primaryDist = 0;
    let crossDist = 0;

    switch (direction) {
      case 'ArrowRight':
        inDirection = dx > 10;
        primaryDist = dx;
        crossDist = Math.abs(dy);
        break;
      case 'ArrowLeft':
        inDirection = dx < -10;
        primaryDist = -dx;
        crossDist = Math.abs(dy);
        break;
      case 'ArrowDown':
        inDirection = dy > 8;
        primaryDist = dy;
        crossDist = Math.abs(dx);
        break;
      case 'ArrowUp':
        inDirection = dy < -8;
        primaryDist = -dy;
        crossDist = Math.abs(dx);
        break;
    }

    if (!inDirection) continue;

    // Prefer direct parent/child or same-side siblings when scores are close.
    const relationBonus =
      candidate.parentId === currentId || current.parentId === candidate.topic.id
        ? -40
        : candidate.parentId === current.parentId
          ? -20
          : 0;

    const score = primaryDist + crossDist * 2.2 + relationBonus;
    if (score < bestScore) {
      bestScore = score;
      bestId = candidate.topic.id;
    }
  }

  return bestId;
}
