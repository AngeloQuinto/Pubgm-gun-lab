import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Easing,
  AccessibilityInfo,
  type GestureResponderEvent,
} from 'react-native';
import Svg, {
  Path,
  Circle,
  Line,
  Defs,
  RadialGradient,
  Stop,
  Image as SvgImage,
} from 'react-native-svg';
import { Play, Pause, RotateCcw, Crosshair } from 'lucide-react-native';
import { RecoilAnalysis } from '../utils/recoilEngine';
import { colors } from '../theme';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';

const SHOOTING_TARGET_IMAGE = require('../../assets/shooting_target.png');

interface Props {
  analysis: RecoilAnalysis;
  weaponName: string;
  onDrillDraggingChange?: (dragging: boolean) => void;
}

type Status = 'playing' | 'paused' | 'done';
type Pt = { x: number; y: number };

/* ------------------------------------------------------------------ */
/* Tuning constants                                                    */
/* ------------------------------------------------------------------ */
const POP_MS = 220; // bullet-hole pop-in duration
const RIPPLE_MS = 420; // impact ripple lifetime
const TAIL_MS = RIPPLE_MS + 40; // extra time after last shot so ripples finish
const BRIGHT_TAIL_POINTS = 7; // how many recent points stay "hot" in the trail
const SPEEDS = [1, 0.5, 0.25];

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/**
 * Checks if a bullet coordinate falls within the head hitbox
 * (Head Zone A & Head Zone B critical headshot kill zone).
 * Torso/chest hits remain standard amber.
 */
function isLethalHitbox(x: number, y: number): boolean {
  // Target placement in SVG:
  // x: 76, y: 20, width: 148, height: 243
  // Center is at X = 150

  // Head Zone A & Zone B only (Critical Headshot Kill Zone)
  // Image coords: X=61..128, Y=5..66 -> SVG coords: X=123.5..175.7, Y=23.9..71.4
  return x >= 123 && x <= 177 && y >= 24 && y <= 72;
}

function isBodyHitbox(x: number, y: number): boolean {
  return x >= 116 && x <= 184 && y >= 24 && y <= 235;
}

/** Catmull-Rom -> cubic Bezier so the spray trail curves instead of zig-zagging. */
function smoothPath(pts: Pt[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  const f = (n: number) => Math.round(n * 100) / 100;
  let d = `M ${f(pts[0].x)} ${f(pts[0].y)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${f(c1x)} ${f(c1y)} ${f(c2x)} ${f(c2y)} ${f(p2.x)} ${f(p2.y)}`;
  }
  return d;
}

/* ------------------------------------------------------------------ */
/* Static backdrop: memoised so it never re-renders during the 60fps   */
/* animation loop (big perf win vs. re-rendering everything per shot)  */
/* ------------------------------------------------------------------ */
const Backdrop = React.memo(() => (
  <>
    <Defs>
      <RadialGradient id="targetGlow" cx="50%" cy="50%" r="50%">
        <Stop offset="0%" stopColor="#3B82F6" stopOpacity="0.25" />
        <Stop offset="100%" stopColor="#1E293B" stopOpacity="0" />
      </RadialGradient>
    </Defs>

    <Circle cx="150" cy="135" r="115" stroke="#334155" strokeWidth="1" strokeDasharray="4,4" fill="url(#targetGlow)" />
    <Circle cx="150" cy="135" r="75" stroke="#334155" strokeWidth="1" strokeDasharray="3,3" fill="none" />
    <Circle cx="150" cy="135" r="35" stroke="#475569" strokeWidth="1" fill="none" />
    <Line x1="150" y1="10" x2="150" y2="260" stroke="#334155" strokeWidth="1" />
    <Line x1="15" y1="135" x2="285" y2="135" stroke="#334155" strokeWidth="1" />

    <SvgImage
      href={SHOOTING_TARGET_IMAGE}
      x="76"
      y="20"
      width="148"
      height="243"
      opacity="0.5"
      preserveAspectRatio="xMidYMid meet"
    />

    {/* Start point marker */}
    <Circle cx="150" cy="250" r="7" stroke="#10B981" strokeWidth="2" fill="none" />
  </>
));
Backdrop.displayName = 'Backdrop';

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */
export const RecoilPatternView: React.FC<Props> = ({
  analysis,
  weaponName,
  onDrillDraggingChange,
}) => {
  const { recoilPath, stabilityScore, overallRating, recoilReductionPercent } = analysis;
  const shotCount = recoilPath.length;

  const intervalMs = useMemo(
    () => Math.max(35, Math.min(100, Math.round(1000 / (analysis.effectiveFireRateRps || 13)))),
    [analysis.effectiveFireRateRps],
  );
  const totalMs = Math.max(0, shotCount - 1) * intervalMs + TAIL_MS;

  const [mode, setMode] = useState<'SIMULATION' | 'DRILL'>('SIMULATION');
  const [elapsed, setElapsed] = useState<number>(totalMs);
  const [status, setStatus] = useState<Status>('done');
  const [speedIdx, setSpeedIdx] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);

  // Interactive recoil drill state
  const [dragOffset, setDragOffset] = useState<Pt>({ x: 0, y: 0 });
  const { isLandscape, height } = useResponsiveLayout();
  const landscapeCanvasHeight = Math.min(250, Math.max(175, height - 180));
  const landscapeCanvasWidth = Math.round(landscapeCanvasHeight * (300 / 270));

  const dragOffsetRef = useRef<Pt>({ x: 0, y: 0 });
  const dragOriginRef = useRef<Pt>({ x: 0, y: 0 });
  const [drillHits, setDrillHits] = useState<Pt[]>([]);
  const drillHitsRef = useRef<Pt[]>([]);
  const modeRef = useRef<'SIMULATION' | 'DRILL'>('SIMULATION');

  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);
  const elapsedRef = useRef<number>(0);
  const speedRef = useRef<number>(1);
  const totalRef = useRef<number>(totalMs);
  const recoilPathRef = useRef(recoilPath);
  const intervalMsRef = useRef(intervalMs);
  const statusRef = useRef<Status>(status);
  const onDrillDraggingChangeRef = useRef(onDrillDraggingChange);

  useEffect(() => {
    modeRef.current = mode;
    totalRef.current = totalMs;
    speedRef.current = SPEEDS[speedIdx];
    recoilPathRef.current = recoilPath;
    intervalMsRef.current = intervalMs;
    statusRef.current = status;
    onDrillDraggingChangeRef.current = onDrillDraggingChange;
  }, [mode, totalMs, speedIdx, recoilPath, intervalMs, status, onDrillDraggingChange]);

  const syncDrillHitsToElapsed = useCallback((el: number) => {
    if (modeRef.current !== 'DRILL') return;
    const path = recoilPathRef.current;
    const count = path.length;
    if (count === 0) return;
    const revealed = Math.min(count, Math.floor(el / intervalMsRef.current) + 1);
    const hits = drillHitsRef.current;
    if (hits.length >= revealed) return;

    const next = [...hits];
    for (let i = hits.length; i < revealed; i++) {
      const raw = path[i];
      const off = i === 0 ? { x: 0, y: 0 } : dragOffsetRef.current;
      next.push({
        x: Math.max(12, Math.min(288, Math.round((raw.x + off.x) * 10) / 10)),
        y: Math.max(12, Math.min(262, Math.round((raw.y + off.y) * 10) / 10)),
      });
    }
    drillHitsRef.current = next;
    setDrillHits(next);
  }, []);

  /* ---------------- Reduce-motion support ---------------- */
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => { });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub?.remove?.();
  }, []);

  /* ---------------- rAF loop (time-based, frame-rate independent) ---------------- */
  const stopLoop = useCallback(() => {
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    lastTsRef.current = null;
  }, []);

  const play = useCallback(() => {
    stopLoop();
    setStatus('playing');
    const step = (ts: number) => {
      if (lastTsRef.current == null) lastTsRef.current = ts;
      const dt = Math.min(ts - lastTsRef.current, 50);
      lastTsRef.current = ts;

      elapsedRef.current = Math.min(totalRef.current, elapsedRef.current + dt * speedRef.current);
      setElapsed(elapsedRef.current);
      syncDrillHitsToElapsed(elapsedRef.current);

      if (elapsedRef.current >= totalRef.current) {
        stopLoop();
        setStatus('done');
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  }, [stopLoop, syncDrillHitsToElapsed]);

  const restart = useCallback(() => {
    stopLoop();
    dragOffsetRef.current = { x: 0, y: 0 };
    setDragOffset({ x: 0, y: 0 });
    drillHitsRef.current = [];
    setDrillHits([]);
    if (modeRef.current === 'DRILL') {
      elapsedRef.current = 0;
      setElapsed(0);
      setStatus('paused');
      return;
    }
    if (reduceMotion) {
      elapsedRef.current = totalRef.current;
      setElapsed(totalRef.current);
      setStatus('done');
      return;
    }
    elapsedRef.current = 0;
    setElapsed(0);
    play();
  }, [play, reduceMotion, stopLoop]);

  const handleDrillGrant = (evt: GestureResponderEvent) => {
    if (modeRef.current !== 'DRILL') return;
    dragOriginRef.current = { x: evt.nativeEvent.pageX, y: evt.nativeEvent.pageY };
    onDrillDraggingChangeRef.current?.(true);
    if (statusRef.current !== 'playing') {
      stopLoop();
      dragOffsetRef.current = { x: 0, y: 0 };
      setDragOffset({ x: 0, y: 0 });
      const first = recoilPathRef.current[0];
      const initial = first ? [{ x: first.x, y: first.y }] : [];
      drillHitsRef.current = initial;
      setDrillHits(initial);
      elapsedRef.current = 0;
      setElapsed(0);
      play();
    }
  };

  const handleDrillMove = (evt: GestureResponderEvent) => {
    if (modeRef.current !== 'DRILL') return;
    const nextOffset = {
      x: evt.nativeEvent.pageX - dragOriginRef.current.x,
      y: evt.nativeEvent.pageY - dragOriginRef.current.y,
    };
    dragOffsetRef.current = nextOffset;
    setDragOffset(nextOffset);
  };

  const handleDrillEnd = () => {
    onDrillDraggingChangeRef.current?.(false);
  };

  const switchMode = (nextMode: 'SIMULATION' | 'DRILL') => {
    if (nextMode === mode) return;
    modeRef.current = nextMode;
    setMode(nextMode);
    restart();
  };

  const togglePlayPause = () => {
    if (status === 'playing') {
      stopLoop();
      setStatus('paused');
    } else if (status === 'paused') {
      play();
    } else {
      restart();
    }
  };

  // Auto-play whenever weapon / attachments change
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      restart();
    });
    return () => {
      cancelAnimationFrame(id);
      stopLoop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recoilPath, intervalMs]);

  /* ---------------- Pulsing FIRING dot ---------------- */
  const [pulse] = useState(() => new Animated.Value(1));
  const isPlaying = status === 'playing';
  useEffect(() => {
    if (!isPlaying) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.25, duration: 350, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 350, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [isPlaying, pulse]);

  /* ---------------- Derived animation frame ---------------- */
  const progress = Math.min(shotCount - 1, elapsed / intervalMs); // float shot index
  const idx = Math.max(0, Math.floor(progress));
  const frac = progress - idx;
  const activePoints: Pt[] = mode === 'DRILL' ? drillHits : recoilPath;
  const shotsRevealed = mode === 'DRILL'
    ? drillHits.length
    : Math.min(shotCount, idx + 1);

  // Smoothly interpolated aim point (the "reticle") between shot idx and idx+1
  const lead: Pt | null = useMemo(() => {
    if (shotCount === 0) return null;
    const a = recoilPath[idx];
    const b = recoilPath[Math.min(idx + 1, shotCount - 1)];
    const rawX = a.x + (b.x - a.x) * frac;
    const rawY = a.y + (b.y - a.y) * frac;
    if (mode === 'DRILL') {
      return {
        x: Math.max(12, Math.min(288, rawX + dragOffset.x)),
        y: Math.max(12, Math.min(262, rawY + dragOffset.y)),
      };
    }
    return { x: rawX, y: rawY };
  }, [recoilPath, idx, frac, shotCount, mode, dragOffset]);

  const trailPoints: Pt[] = useMemo(() => {
    const pts: Pt[] = activePoints.slice(0, shotsRevealed).map((p) => ({ x: p.x, y: p.y }));
    if (lead && frac > 0 && idx < shotCount - 1 && shotsRevealed > 0) pts.push(lead);
    return pts;
  }, [activePoints, shotsRevealed, lead, frac, idx, shotCount]);

  const ghostPathD = useMemo(() => smoothPath(trailPoints), [trailPoints]);
  const hotPathD = useMemo(
    () => smoothPath(trailPoints.slice(-BRIGHT_TAIL_POINTS)),
    [trailPoints],
  );

  const headshotsSoFar = useMemo(
    () => activePoints.slice(1, shotsRevealed).filter((p) => isLethalHitbox(p.x, p.y)).length,
    [activePoints, shotsRevealed],
  );

  const drillAccuracyPct = useMemo(() => {
    if (mode !== 'DRILL' || shotsRevealed === 0) return 0;
    const onTarget = activePoints
      .slice(0, shotsRevealed)
      .filter((p) => isBodyHitbox(p.x, p.y) || isLethalHitbox(p.x, p.y)).length;
    return Math.round((onTarget / shotsRevealed) * 100);
  }, [mode, activePoints, shotsRevealed]);

  const leadIsLethal = lead ? isLethalHitbox(lead.x, lead.y) : false;
  const reticleColor = leadIsLethal ? '#EF4444' : '#38BDF8';

  const getScoreColor = (score: number) => {
    if (score >= 78) return colors.success;
    if (score >= 58) return colors.amber;
    return colors.danger;
  };
  const statusColor = getScoreColor(stabilityScore);
  const progressPct = shotCount > 1 ? (shotsRevealed / shotCount) * 100 : 100;

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>{shotCount}-SHOT RECOIL PLOT</Text>
            {isPlaying && (
              <View style={styles.firingBadge}>
                <Animated.View style={[styles.firingDot, { opacity: pulse }]} />
                <Text style={styles.firingText}>FIRING</Text>
              </View>
            )}
          </View>
          <Text style={styles.subtitle}>
            {weaponName} · {mode === 'DRILL' ? 'Interactive Recoil Control Drill' : 'Full Auto Spray Simulation'}
          </Text>
        </View>

        <View style={[styles.badge, { borderColor: statusColor, backgroundColor: statusColor + '18' }]}>
          <Text style={[styles.badgeText, { color: statusColor }]}>{overallRating}</Text>
        </View>
      </View>

      {/* Mode Switcher: SIMULATION vs PRACTICE DRILL */}
      <View style={styles.modeSwitcher}>
        <TouchableOpacity
          style={[styles.modeTab, mode === 'SIMULATION' && styles.modeTabActive]}
          onPress={() => switchMode('SIMULATION')}
          activeOpacity={0.8}
        >
          <Text style={[styles.modeTabText, mode === 'SIMULATION' && styles.modeTabTextActive]}>
            AUTO SIMULATION
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.modeTab, mode === 'DRILL' && styles.modeTabActive]}
          onPress={() => switchMode('DRILL')}
          activeOpacity={0.8}
        >
          <Crosshair size={12} color={mode === 'DRILL' ? '#0F172A' : colors.textMuted} />
          <Text style={[styles.modeTabText, mode === 'DRILL' && styles.modeTabTextActive]}>
            PRACTICE DRILL
          </Text>
        </TouchableOpacity>
      </View>

      {mode === 'DRILL' && (
        <View style={styles.drillBanner}>
          <Text style={styles.drillBannerText}>
            {shotsRevealed === 0
              ? 'Hold & drag down inside target to fire and counter recoil'
              : `Spray Accuracy: ${drillAccuracyPct}% • Headshots: ${headshotsSoFar}/${shotsRevealed}`}
          </Text>
        </View>
      )}

      {/* Canvas */}
      <View
        style={styles.canvasWrapper}
        onStartShouldSetResponder={() => mode === 'DRILL'}
        onMoveShouldSetResponder={() => mode === 'DRILL'}
        onResponderTerminationRequest={() => false}
        onResponderGrant={handleDrillGrant}
        onResponderMove={handleDrillMove}
        onResponderRelease={handleDrillEnd}
        onResponderTerminate={handleDrillEnd}
      >
        <View
          style={[
            styles.svgBox,
            isLandscape
              ? { maxHeight: landscapeCanvasHeight, maxWidth: landscapeCanvasWidth }
              : styles.svgBoxPortrait,
          ]}
        >
          <Svg height="100%" width="100%" viewBox="0 0 300 270">
          <Backdrop />

          {/* Ghost trail: full path so far, soft */}
          <Path
            d={ghostPathD}
            fill="none"
            stroke="#F59E0B"
            strokeWidth="2"
            strokeOpacity="0.28"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Hot trail: glow + core on the most recent points */}
          <Path
            d={hotPathD}
            fill="none"
            stroke="#F59E0B"
            strokeWidth="7"
            strokeOpacity="0.16"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d={hotPathD}
            fill="none"
            stroke="#FCD34D"
            strokeWidth="2.5"
            strokeOpacity="0.95"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Impact ripples (expanding + fading rings per shot) */}
          {activePoints.slice(0, shotsRevealed).map((pt, i) => {
            const age = elapsed - i * intervalMs;
            if (age < 0 || age > RIPPLE_MS) return null;
            const t = easeOutCubic(clamp01(age / RIPPLE_MS));
            const lethal = i > 0 && isLethalHitbox(pt.x, pt.y);
            return (
              <Circle
                key={`rip-${i}`}
                cx={pt.x}
                cy={pt.y}
                r={4 + t * (lethal ? 18 : 13)}
                stroke={i === 0 ? '#10B981' : lethal ? '#EF4444' : '#FBBF24'}
                strokeWidth={lethal ? 2 : 1.5}
                fill="none"
                opacity={(1 - t) * 0.85}
              />
            );
          })}

          {/* Bullet holes with overshoot "pop" */}
          {activePoints.slice(0, shotsRevealed).map((pt, i) => {
            const age = elapsed - i * intervalMs;
            const pop = easeOutBack(clamp01(age / POP_MS));
            const isFirst = i === 0;
            const lethal = !isFirst && isLethalHitbox(pt.x, pt.y);
            const baseR = isFirst ? 5 : lethal ? 4.5 : 3.5;
            const fill = isFirst ? '#10B981' : lethal ? '#EF4444' : '#FBBF24';
            return (
              <Circle
                key={`hit-${i}`}
                cx={pt.x}
                cy={pt.y}
                r={Math.max(0.01, baseR * pop)}
                fill={fill}
                stroke="#0F172A"
                strokeWidth={lethal ? 1.5 : 1}
              />
            );
          })}

          {/* Aim reticle that glides along the spray (turns red over the head) */}
          {status !== 'done' && lead && (
            <>
              <Circle cx={lead.x} cy={lead.y} r={10} stroke={reticleColor} strokeWidth="1.5" fill="none" opacity="0.9" />
              <Circle cx={lead.x} cy={lead.y} r={1.8} fill={reticleColor} />
              <Line x1={lead.x - 16} y1={lead.y} x2={lead.x - 6} y2={lead.y} stroke={reticleColor} strokeWidth="1.5" strokeLinecap="round" />
              <Line x1={lead.x + 6} y1={lead.y} x2={lead.x + 16} y2={lead.y} stroke={reticleColor} strokeWidth="1.5" strokeLinecap="round" />
              <Line x1={lead.x} y1={lead.y - 16} x2={lead.x} y2={lead.y - 6} stroke={reticleColor} strokeWidth="1.5" strokeLinecap="round" />
              <Line x1={lead.x} y1={lead.y + 6} x2={lead.x} y2={lead.y + 16} stroke={reticleColor} strokeWidth="1.5" strokeLinecap="round" />
            </>
          )}
          </Svg>
        </View>

        <View style={styles.legendOverlay} pointerEvents="none">
          <Text style={styles.legendText}>• Start (Crosshair Origin)</Text>
          <Text style={[styles.legendText, { color: '#EF4444' }]}>• Headshot Hits (Head A & B)</Text>
          <Text style={[styles.legendText, { color: '#FBBF24' }]}>• Torso & Spread Hits</Text>
        </View>
      </View>

      {/* Progress bar */}
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
      </View>

      {/* Playback controls */}
      <View style={styles.controlsRow}>
        <View style={styles.controlsLeft}>
          <TouchableOpacity
            style={styles.controlButton}
            onPress={togglePlayPause}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={isPlaying ? 'Pause spray' : status === 'paused' ? 'Resume spray' : 'Replay spray'}
          >
            {isPlaying ? (
              <Pause size={14} color="#38BDF8" />
            ) : status === 'paused' ? (
              <Play size={14} color="#38BDF8" />
            ) : (
              <RotateCcw size={14} color="#38BDF8" />
            )}
            <Text style={styles.controlText}>
              {isPlaying ? 'Pause' : status === 'paused' ? 'Resume' : 'Replay'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.speedChip}
            onPress={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`Playback speed ${SPEEDS[speedIdx]}x`}
          >
            <Text style={styles.speedText}>{SPEEDS[speedIdx]}×</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.controlsRight}>
          <Text style={styles.counterText}>
            Shot <Text style={styles.counterStrong}>{shotsRevealed}</Text>/{shotCount}
          </Text>
          <Text style={styles.counterText}>
            Head <Text style={[styles.counterStrong, { color: '#EF4444' }]}>{headshotsSoFar}</Text>
          </Text>
        </View>
      </View>

      {/* Metrics */}
      <View style={styles.metricsContainer}>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>STABILITY INDEX</Text>
          <Text style={[styles.metricValue, { color: statusColor }]}>{stabilityScore}%</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>VERT COMP</Text>
          <Text style={styles.metricValue}>{analysis.effectiveVerticalRecoil}</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>HORIZ SHAKE</Text>
          <Text style={styles.metricValue}>{analysis.effectiveHorizontalRecoil}</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>KICK REDUCED</Text>
          <Text style={[styles.metricValue, { color: '#10B981' }]}>-{recoilReductionPercent}%</Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  firingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: colors.danger,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    gap: 4,
  },
  firingDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.danger },
  firingText: { color: colors.danger, fontSize: 9, fontWeight: '800', letterSpacing: 0.6 },
  title: { color: colors.text, fontSize: 14, fontWeight: '800', letterSpacing: 1.2 },
  subtitle: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, borderWidth: 1 },
  badgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  canvasWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 10,
    paddingHorizontal: 8,
    position: 'relative',
    overflow: 'hidden',
  },
  svgBox: {
    width: '100%',
    maxWidth: 300,
    aspectRatio: 300 / 270,
  },
  svgBoxPortrait: {
    maxWidth: 300,
    maxHeight: 270,
  },
  legendOverlay: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingTop: 6,
  },
  legendText: { color: colors.textMuted, fontSize: 10, fontWeight: '600' },
  progressTrack: {
    height: 3,
    backgroundColor: colors.border,
    borderRadius: 2,
    marginTop: 10,
    overflow: 'hidden',
  },
  progressFill: { height: 3, backgroundColor: colors.cyan, borderRadius: 2 },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  controlsLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  controlsRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  controlButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cyanTint,
    borderColor: colors.cyan,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    gap: 5,
  },
  controlText: { color: colors.cyan, fontSize: 10, fontWeight: '700' },
  speedChip: {
    borderColor: colors.border,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 14,
  },
  speedText: { color: colors.textMuted, fontSize: 10, fontWeight: '700' },
  counterText: { color: colors.textMuted, fontSize: 10, fontWeight: '600' },
  counterStrong: { color: colors.text, fontWeight: '800' },
  metricsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
    gap: 8,
  },
  metricCard: {
    flex: 1,
    backgroundColor: colors.bg,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  metricLabel: { color: colors.textMuted, fontSize: 9, fontWeight: '700', marginBottom: 2 },
  metricValue: { color: colors.text, fontSize: 15, fontWeight: '900' },
  modeSwitcher: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 3,
    marginBottom: 10,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 7,
    borderRadius: 8,
  },
  modeTabActive: {
    backgroundColor: colors.amber,
  },
  modeTabText: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  modeTabTextActive: {
    color: '#0F172A',
    fontWeight: '900',
  },
  drillBanner: {
    backgroundColor: colors.cyanTint,
    borderColor: colors.cyan,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 10,
    alignItems: 'center',
  },
  drillBannerText: {
    color: colors.cyan,
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
});