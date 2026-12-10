import React from 'react';
import { BrandPalette, DIM, EASE, FOCUS_RING } from '../theme';
import { ParsedDirective, SceneDef, SceneSegment, clamp01 } from '../timeline';
import { CameraState, StageSafeBounds } from '../components/Camera';
import { StageBadges } from '../components/StageOverlays';

export interface SceneRenderProps {
  segment: SceneSegment;
  scene: SceneDef | null;
  activeDirectives: ParsedDirective[];
  timeS: number;
  frame: number;
  fps: number;
  width: number;
  height: number;
  brand: BrandPalette;
  isVertical: boolean;
  heroMode?: boolean;
  zoomFocusTarget?: string | null;
  camera?: CameraState;
  safeBounds?: StageSafeBounds;
}

export { StageBadges as SceneBadges };

export interface FocusEvaluation {
  hasActiveFocus: boolean;
  isFocused: (candidate: string) => boolean;
  opacityFor: (candidate: string, isDecorative?: boolean) => number;
  ringFor: (candidate: string) => number;
  scaleFor: (candidate: string) => number;
  desaturateFor: (candidate: string) => number;
}

function targetMatches(targets: string[], candidate: string): boolean {
  const clean = candidate.trim().toLowerCase();
  return targets.some((t) => t.toLowerCase() === clean);
}

/**
 * Evaluates smooth 10-frame dim / 12-frame focus-ring transitions from `focus:` / `highlight:`
 * directives (plus automatic dim-others while `zoom:` is focused on a target element).
 */
export function evaluateFocusState(
  activeDirectives: ParsedDirective[],
  frame: number,
  fps: number,
  zoomFocusTarget?: string | null,
): FocusEvaluation {
  let currentTargets: string[] = [];
  let prevTargets: string[] = [];
  let changeFrame = -1000;
  let isRestoring = false;

  for (const d of activeDirectives) {
    if (d.payload.type === 'focus') {
      const f = Math.round(d.startS * fps);
      if (f > frame) continue;
      prevTargets = currentTargets;
      if (d.payload.isAll) {
        currentTargets = [];
        isRestoring = prevTargets.length > 0;
      } else {
        currentTargets = d.payload.targets;
        isRestoring = false;
      }
      changeFrame = f;
    } else if (d.payload.type === 'zoom') {
      const f = Math.round(d.startS * fps);
      if (f > frame) continue;
      prevTargets = currentTargets;
      if (d.payload.isOut) {
        currentTargets = [];
        isRestoring = prevTargets.length > 0;
      } else {
        currentTargets = [d.payload.target];
        isRestoring = false;
      }
      changeFrame = f;
    }
  }

  // Respect active zoom target if focus wasn't explicitly restored after zoom started
  if (currentTargets.length === 0 && zoomFocusTarget && !isRestoring) {
    currentTargets = [zoomFocusTarget];
  }

  const elapsed = Math.max(0, frame - changeFrame);
  const dimP = EASE.out(clamp01(elapsed / 10));
  const ringP = EASE.out(clamp01(elapsed / 12));

  if (currentTargets.length === 0) {
    if (isRestoring && elapsed < 10) {
      const restoreP = dimP;
      return {
        hasActiveFocus: false,
        isFocused: () => false,
        opacityFor: (cand, isDeco = false) => {
          const wasFocused = targetMatches(prevTargets, cand);
          if (wasFocused) return 1;
          const dimFloor = isDeco ? DIM.decorativeOpacity : DIM.textOpacity;
          return dimFloor + (1 - dimFloor) * restoreP;
        },
        ringFor: (cand) => (targetMatches(prevTargets, cand) ? 1 - restoreP : 0),
        scaleFor: (cand) =>
          targetMatches(prevTargets, cand)
            ? 1 + (FOCUS_RING.scale - 1) * (1 - restoreP)
            : 1,
        desaturateFor: (cand) => (targetMatches(prevTargets, cand) ? 0 : 1 - restoreP),
      };
    }

    return {
      hasActiveFocus: false,
      isFocused: () => false,
      opacityFor: () => 1,
      ringFor: () => 0,
      scaleFor: () => 1,
      desaturateFor: () => 0,
    };
  }

  const hadPrevFocus = prevTargets.length > 0;

  return {
    hasActiveFocus: true,
    isFocused: (cand) => targetMatches(currentTargets, cand),
    opacityFor: (cand, isDeco = false) => {
      const focused = targetMatches(currentTargets, cand);
      const dimFloor = isDeco ? DIM.decorativeOpacity : DIM.textOpacity;
      if (focused) {
        const wasDimmed = hadPrevFocus && !targetMatches(prevTargets, cand);
        return wasDimmed ? dimFloor + (1 - dimFloor) * dimP : 1;
      }
      const wasFocusedOrNone = !hadPrevFocus || targetMatches(prevTargets, cand);
      return wasFocusedOrNone ? 1 - (1 - dimFloor) * dimP : dimFloor;
    },
    ringFor: (cand) => (targetMatches(currentTargets, cand) ? ringP : 0),
    scaleFor: (cand) =>
      targetMatches(currentTargets, cand)
        ? 1 + (FOCUS_RING.scale - 1) * ringP
        : 1,
    desaturateFor: (cand) => (targetMatches(currentTargets, cand) ? 0 : dimP),
  };
}

export function getLatestHighlight(directives: ParsedDirective[]): string | null {
  for (let i = directives.length - 1; i >= 0; i--) {
    const p = directives[i]?.payload;
    if (p?.type === 'focus') {
      if (p.isAll || p.targets.length === 0) {
        return null;
      }
      return p.targets[0] ?? null;
    }
  }
  return null;
}

export function getLabelMap(
  directives: ParsedDirective[],
  knownTargets?: Set<string>,
): Map<string, string> {
  const map = new Map<string, string>();
  for (const d of directives) {
    if (d.payload.type === 'label' && d.payload.text) {
      const key = d.payload.target.toLowerCase();
      if (!knownTargets || knownTargets.has(key)) {
        map.set(key, d.payload.text);
      }
    }
  }
  return map;
}
