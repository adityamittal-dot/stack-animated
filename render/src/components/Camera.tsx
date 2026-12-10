import React from 'react';
import { EASE, FOCUS_RING } from '../theme';
import { ParsedDirective, SceneDef, SceneSegment, clamp01 } from '../timeline';
import { resolveSceneElementRect } from '../scenes/sceneLayout';

export interface StageSafeBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface CameraPose {
  cx: number;
  cy: number;
  scale: number;
}

export interface CameraState extends CameraPose {
  zoomTarget: string | null;
  targetPose: CameraPose | null;
  zoomFade: number;
}

function clampCamCenter(
  cx: number,
  cy: number,
  scale: number,
  width: number,
  height: number,
): { cx: number; cy: number } {
  if (scale <= 1.001) {
    return { cx: width / 2, cy: height / 2 };
  }
  const halfVisW = width / (2 * scale);
  const halfVisH = height / (2 * scale);
  const minX = Math.min(width / 2, halfVisW);
  const maxX = Math.max(width / 2, width - halfVisW);
  const minY = Math.min(height / 2, halfVisH);
  const maxY = Math.max(height / 2, height - halfVisH);
  return {
    cx: Math.min(maxX, Math.max(minX, cx)),
    cy: Math.min(maxY, Math.max(minY, cy)),
  };
}

function clampCamCenterWithSafeBounds(
  cx: number,
  cy: number,
  scale: number,
  width: number,
  height: number,
  elemW: number,
  elemH: number,
  safeBounds?: StageSafeBounds,
): { cx: number; cy: number } {
  const base = clampCamCenter(cx, cy, scale, width, height);
  if (!safeBounds || scale <= 1.001) {
    return base;
  }

  const halfVisW = width / (2 * scale);
  const halfVisH = height / (2 * scale);
  const stageMinX = Math.min(width / 2, halfVisW);
  const stageMaxX = Math.max(width / 2, width - halfVisW);
  const stageMinY = Math.min(height / 2, halfVisH);
  const stageMaxY = Math.max(height / 2, height - halfVisH);

  // Keep zoomed target element itself clear of badges / chips if possible inside stage limits
  const pad = Math.ceil(FOCUS_RING.glowPx + 6);
  const halfElW = (elemW * FOCUS_RING.scale) / 2 + pad;
  const halfElH = (elemH * FOCUS_RING.scale) / 2 + pad;

  const minAllowedCx =
    cx + halfElW - (safeBounds.right - width / 2) / scale;
  const maxAllowedCx =
    cx - halfElW + (width / 2 - safeBounds.left) / scale;
  const minAllowedCy =
    cy + halfElH - (safeBounds.bottom - height / 2) / scale;
  const maxAllowedCy =
    cy - halfElH + (height / 2 - safeBounds.top) / scale;

  let nextCx = base.cx;
  if (minAllowedCx <= maxAllowedCx) {
    nextCx = Math.min(
      stageMaxX,
      Math.max(stageMinX, Math.min(maxAllowedCx, Math.max(minAllowedCx, base.cx))),
    );
  }
  let nextCy = base.cy;
  if (minAllowedCy <= maxAllowedCy) {
    nextCy = Math.min(
      stageMaxY,
      Math.max(stageMinY, Math.min(maxAllowedCy, Math.max(minAllowedCy, base.cy))),
    );
  }

  return { cx: nextCx, cy: nextCy };
}

export function projectRectToScreen(
  rect: { left: number; top: number; right: number; bottom: number },
  pose: CameraPose,
  stageWidth: number,
  stageHeight: number,
): { left: number; top: number; right: number; bottom: number } {
  return {
    left: stageWidth / 2 + (rect.left - pose.cx) * pose.scale,
    right: stageWidth / 2 + (rect.right - pose.cx) * pose.scale,
    top: stageHeight / 2 + (rect.top - pose.cy) * pose.scale,
    bottom: stageHeight / 2 + (rect.bottom - pose.cy) * pose.scale,
  };
}

export function isRectInsideBounds(
  rect: { left: number; top: number; right: number; bottom: number },
  bounds: StageSafeBounds,
): boolean {
  return (
    rect.left >= bounds.left &&
    rect.right <= bounds.right &&
    rect.top >= bounds.top &&
    rect.bottom <= bounds.bottom
  );
}

/**
 * Computes visibility [0..1] for an element during camera zooms so any box or label
 * that would be half-cut at the stage edges or overlapped by active overlays fades cleanly to 0.
 */
export function computeZoomBoxVisibility(
  rect: { left: number; top: number; right: number; bottom: number },
  camera: CameraState | undefined,
  stageWidth: number,
  stageHeight: number,
  safeBounds?: StageSafeBounds,
): number {
  if (!camera) {
    return 1;
  }
  const bounds: StageSafeBounds = safeBounds ?? {
    left: 4,
    top: 4,
    right: stageWidth - 4,
    bottom: stageHeight - 4,
  };

  if (camera.targetPose && camera.zoomFade > 0.001) {
    const projectedTarget = projectRectToScreen(
      rect,
      camera.targetPose,
      stageWidth,
      stageHeight,
    );
    if (!isRectInsideBounds(projectedTarget, bounds)) {
      if (camera.scale > 1.03) {
        const projectedNow = projectRectToScreen(
          rect,
          camera,
          stageWidth,
          stageHeight,
        );
        if (!isRectInsideBounds(projectedNow, bounds)) {
          return 0;
        }
      }
      return clamp01(1 - camera.zoomFade);
    }
  }

  if (camera.scale > 1.035) {
    const projectedNow = projectRectToScreen(
      rect,
      camera,
      stageWidth,
      stageHeight,
    );
    if (!isRectInsideBounds(projectedNow, bounds)) {
      return 0;
    }
  }

  return 1;
}

export function computeCameraState(
  segment: SceneSegment,
  scene: SceneDef | null,
  activeDirectives: ParsedDirective[],
  frame: number,
  fps: number,
  width: number,
  height: number,
  isVertical: boolean,
  safeBounds?: StageSafeBounds,
): CameraState {
  const defaultState: CameraState = {
    cx: width / 2,
    cy: height / 2,
    scale: 1,
    zoomTarget: null,
    targetPose: null,
    zoomFade: 0,
  };

  const bounds: StageSafeBounds = safeBounds ?? {
    left: 8,
    top: 8,
    right: width - 8,
    bottom: height - 8,
  };

  // Only inspect camera-affecting directives up to current frame after last clear
  const camDirs = activeDirectives.filter(
    (d) => d.payload.type === 'zoom' || d.payload.type === 'pan',
  );

  if (camDirs.length === 0) {
    const segDur = Math.max(1, segment.endS - segment.startS);
    const timeS = frame / fps;
    const drift = 1 + 0.03 * clamp01((timeS - segment.startS) / Math.max(10, segDur));
    return {
      cx: width / 2,
      cy: height / 2,
      scale: drift,
      zoomTarget: null,
      targetPose: null,
      zoomFade: 0,
    };
  }

  let curCx = width / 2;
  let curCy = height / 2;
  let curScale = 1;
  let zoomTarget: string | null = null;

  interface TweenStep {
    startFrame: number;
    endFrame: number;
    fromCx: number;
    fromCy: number;
    fromScale: number;
    toCx: number;
    toCy: number;
    toScale: number;
    targetAfter: string | null;
  }

  const evalStateAt = (steps: TweenStep[], f: number): CameraState => {
    let cx = width / 2;
    let cy = height / 2;
    let scale = 1;
    let zt: string | null = null;
    let targetPose: CameraPose | null = null;
    let zoomFade = 0;

    for (const st of steps) {
      if (f < st.startFrame) break;
      const isZoomIn = st.toScale > 1.05;
      const isZoomOut = !isZoomIn && st.fromScale > 1.05;

      if (f >= st.endFrame) {
        cx = st.toCx;
        cy = st.toCy;
        scale = st.toScale;
        zt = st.targetAfter;
        if (isZoomIn) {
          targetPose = { cx: st.toCx, cy: st.toCy, scale: st.toScale };
          zoomFade = 1;
        } else {
          targetPose = null;
          zoomFade = 0;
        }
      } else {
        const elapsed = f - st.startFrame;
        const dur = Math.max(1, st.endFrame - st.startFrame);
        const p = EASE.inOut(clamp01(elapsed / dur));
        cx = st.fromCx + (st.toCx - st.fromCx) * p;
        cy = st.fromCy + (st.toCy - st.fromCy) * p;
        scale = st.fromScale + (st.toScale - st.fromScale) * p;
        zt = isZoomIn ? st.targetAfter : st.fromScale > 1.05 ? zt : null;
        if (isZoomIn) {
          targetPose = { cx: st.toCx, cy: st.toCy, scale: st.toScale };
          zoomFade = st.fromScale > 1.05 ? 1 : clamp01(elapsed / 6);
        } else if (isZoomOut) {
          targetPose = { cx: st.fromCx, cy: st.fromCy, scale: st.fromScale };
          const fadeOutWindow = Math.min(8, dur);
          zoomFade = clamp01((st.endFrame - f) / Math.max(1, fadeOutWindow));
        }
        return { cx, cy, scale, zoomTarget: zt, targetPose, zoomFade };
      }
    }
    return { cx, cy, scale, zoomTarget: zt, targetPose, zoomFade };
  };

  const steps: TweenStep[] = [];
  for (const d of camDirs) {
    const startFrame = Math.round(d.startS * fps);
    const prev = evalStateAt(steps, startFrame);
    curCx = prev.cx;
    curCy = prev.cy;
    curScale = prev.scale;
    const wasZoomed = curScale > 1.05;

    if (d.payload.type === 'zoom') {
      if (d.payload.isOut) {
        const dur = 20;
        steps.push({
          startFrame,
          endFrame: startFrame + dur,
          fromCx: curCx,
          fromCy: curCy,
          fromScale: curScale,
          toCx: width / 2,
          toCy: height / 2,
          toScale: 1,
          targetAfter: null,
        });
        zoomTarget = null;
      } else {
        const rect = resolveSceneElementRect(
          segment,
          scene,
          activeDirectives,
          width,
          height,
          isVertical,
          d.payload.target,
        );
        const fitWFrac = isVertical ? 0.78 : 0.62;
        const elemW = Math.max(60, rect?.width ?? width * 0.5);
        const elemH = Math.max(60, rect?.height ?? height * 0.4);
        const safeW = Math.max(160, bounds.right - bounds.left);
        const safeH = Math.max(160, bounds.bottom - bounds.top);
        const glowPad = Math.ceil(FOCUS_RING.glowPx * 2 + 12);
        const maxFitScale = Math.max(
          1,
          Math.min(
            safeW / (elemW * FOCUS_RING.scale + glowPad),
            safeH / (elemH * FOCUS_RING.scale + glowPad),
          ),
        );
        const autoScale = Math.min(
          (width * fitWFrac) / elemW,
          (height * 0.82) / elemH,
        );
        const requestedScale =
          typeof d.payload.scale === 'number' && Number.isFinite(d.payload.scale)
            ? d.payload.scale
            : Math.min(2.6, Math.max(1.25, autoScale));
        const targetScale = Math.min(requestedScale, maxFitScale);
        const clamped = clampCamCenterWithSafeBounds(
          rect?.x ?? width / 2,
          rect?.y ?? height / 2,
          targetScale,
          width,
          height,
          elemW,
          elemH,
          bounds,
        );
        const dur = targetScale > 2.0 ? 36 : wasZoomed ? 20 : 24;
        steps.push({
          startFrame,
          endFrame: startFrame + dur,
          fromCx: curCx,
          fromCy: curCy,
          fromScale: curScale,
          toCx: clamped.cx,
          toCy: clamped.cy,
          toScale: targetScale,
          targetAfter: d.payload.target,
        });
        zoomTarget = d.payload.target;
      }
    } else if (d.payload.type === 'pan') {
      const rect = resolveSceneElementRect(
        segment,
        scene,
        activeDirectives,
        width,
        height,
        isVertical,
        d.payload.target,
      );
      const clamped = clampCamCenterWithSafeBounds(
        rect?.x ?? width / 2,
        rect?.y ?? height / 2,
        curScale,
        width,
        height,
        rect?.width ?? 100,
        rect?.height ?? 100,
        bounds,
      );
      steps.push({
        startFrame,
        endFrame: startFrame + 20,
        fromCx: curCx,
        fromCy: curCy,
        fromScale: curScale,
        toCx: clamped.cx,
        toCy: clamped.cy,
        toScale: curScale,
        targetAfter: zoomTarget ?? d.payload.target,
      });
    }
  }

  // Auto-restore 12 frames before scene crossfade if still zoomed/panned
  const endFrame = Math.round(segment.endS * fps);
  const autoStart = Math.max(0, endFrame - 12);
  const beforeEnd = evalStateAt(steps, autoStart);
  if (
    beforeEnd.scale > 1.02 ||
    Math.abs(beforeEnd.cx - width / 2) > 2 ||
    Math.abs(beforeEnd.cy - height / 2) > 2
  ) {
    steps.push({
      startFrame: autoStart,
      endFrame,
      fromCx: beforeEnd.cx,
      fromCy: beforeEnd.cy,
      fromScale: beforeEnd.scale,
      toCx: width / 2,
      toCy: height / 2,
      toScale: 1,
      targetAfter: null,
    });
  }

  const out = evalStateAt(steps, frame);
  return Number.isFinite(out.scale) ? out : defaultState;
}

export const Camera: React.FC<{
  width: number;
  height: number;
  camera: CameraState;
  children: React.ReactNode;
}> = ({ width, height, camera, children }) => {
  return (
    <div
      style={{
        position: 'relative',
        width,
        height,
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transform: `translate(${width / 2}px, ${height / 2}px) scale(${camera.scale}) translate(${-camera.cx}px, ${-camera.cy}px)`,
          transformOrigin: '0 0',
        }}
      >
        {children}
      </div>
    </div>
  );
};
