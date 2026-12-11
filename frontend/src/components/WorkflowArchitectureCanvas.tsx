import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  Handle,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  getBezierPath,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
  type OnNodeDrag,
  type XYPosition,
} from '@xyflow/react';
import { Maximize2, Minus, Plus, RotateCcw } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import '@xyflow/react/dist/style.css';

type NodeStatus = 'normal' | 'warning' | 'critical' | 'injected';
type FlowStatus = 'healthy' | 'stressed' | 'rerouted';

export interface CanvasStepData {
  id: string;
  stepNumber: string;
  tabLabel: string;
  tagline: string;
  title: string;
  description: string;
  canvasTitle: string;
  simStatus: string;
  metrics: { label: string; value: string; trend?: string }[];
  nodes: {
    id: string;
    label: string;
    type: string;
    badge: string;
    status: NodeStatus;
    latency: string;
    load: string;
    icon: React.ElementType;
    x: number;
    y: number;
  }[];
  connections: { from: string; to: string; flowStatus: FlowStatus }[];
  aiRecommendation?: { action: string; impact: string; observed: string };
}

type ArchitectureData = {
  label: string;
  type: string;
  badge: string;
  description: string;
  status: NodeStatus;
  latency: string;
  load: string;
  icon: React.ElementType;
  mobile: boolean;
  dark: boolean;
};
type ArchitectureNodeType = Node<ArchitectureData, 'architecture'>;
type TrafficData = { status: FlowStatus | 'critical'; density: number; speed: number; dark: boolean; reducedMotion: boolean };
type TrafficEdgeType = Edge<TrafficData, 'traffic'>;

const DESCRIPTIONS: Record<string, string> = {
  client: 'Incoming client requests',
  gateway: 'Routes and balances traffic',
  orders: 'Processes order requests',
  'orders-replica': 'Additional order capacity',
  payments: 'Handles payment jobs',
  'payments-replica': 'Additional payment capacity',
  db: 'Persistent transaction data',
  redis: 'Hot read cache',
  kafka: 'Buffers asynchronous jobs',
};

const DESKTOP_POSITIONS: Record<string, XYPosition> = {
  client: { x: 0, y: 208 },
  gateway: { x: 225, y: 208 },
  orders: { x: 500, y: 75 },
  payments: { x: 500, y: 340 },
  'orders-replica': { x: 505, y: 205 },
  'payments-replica': { x: 505, y: 470 },
  redis: { x: 770, y: 125 },
  kafka: { x: 770, y: 390 },
  db: { x: 1040, y: 260 },
};

const STANDARD_DESKTOP_POSITIONS: Record<string, XYPosition> = {
  ...DESKTOP_POSITIONS,
  orders: { x: 500, y: 75 },
  payments: { x: 500, y: 340 },
  db: { x: 790, y: 208 },
};

const MOBILE_ORDER = ['client', 'gateway', 'orders', 'orders-replica', 'payments', 'payments-replica', 'redis', 'kafka', 'db'];

function defaultPosition(id: string, mobile: boolean, stageIndex: number): XYPosition {
  if (mobile) {
    const ordered = stageIndex === 3
      ? MOBILE_ORDER
      : ['client', 'gateway', 'orders', 'payments', 'db'];
    return { x: 65, y: Math.max(0, ordered.indexOf(id)) * 154 };
  }
  return (stageIndex === 3 ? DESKTOP_POSITIONS : STANDARD_DESKTOP_POSITIONS)[id] ?? { x: 500, y: 200 };
}

function interpolateMetric(from: string, to: string, progress: number): string {
  const fromValue = Number.parseFloat(from);
  const toValue = Number.parseFloat(to);
  if (!Number.isFinite(fromValue) || !Number.isFinite(toValue)) return to;
  const value = fromValue + (toValue - fromValue) * progress;
  const suffix = to.replace(/^[-\d.]+/, '');
  return `${value.toFixed(suffix.startsWith('ms') || suffix.startsWith('%') ? 0 : 1)}${suffix}`;
}

function nodeData(
  node: CanvasStepData['nodes'][number],
  stageIndex: number,
  progress: number,
  mobile: boolean,
  dark: boolean,
  baseline: CanvasStepData
): ArchitectureData {
  const initial = baseline.nodes.find((item) => item.id === node.id);
  const ramping = stageIndex === 1 && initial;
  const status = ramping
    ? progress < 0.35 ? 'normal' : progress < 0.72 ? 'warning' : node.status
    : node.status;
  return {
    ...node,
    description: DESCRIPTIONS[node.id] ?? node.type,
    status,
    badge: ramping && progress < 0.35 ? initial.badge : node.badge,
    latency: ramping ? interpolateMetric(initial.latency, node.latency, progress) : node.latency,
    load: ramping ? interpolateMetric(initial.load, node.load, progress) : node.load,
    mobile,
    dark,
  };
}

function ArchitectureNode({ data, selected }: NodeProps<ArchitectureNodeType>) {
  const reducedMotion = useReducedMotion();
  const Icon = data.icon;
  const tone = {
    normal: data.dark ? 'border-neutral-700/80 bg-[#151515] text-neutral-100' : 'border-slate-300 bg-white text-slate-900',
    warning: data.dark ? 'border-amber-500/70 bg-[#211a10] text-amber-100' : 'border-amber-400 bg-amber-50 text-amber-950',
    critical: data.dark ? 'border-red-500/75 bg-[#241416] text-red-100' : 'border-red-400 bg-red-50 text-red-950',
    injected: data.dark ? 'border-emerald-500/70 bg-[#132019] text-emerald-100' : 'border-emerald-400 bg-emerald-50 text-emerald-950',
  }[data.status];
  const port = data.status === 'critical' ? '!bg-red-400 !border-red-200' : data.status === 'warning' ? '!bg-amber-400 !border-amber-200' : data.status === 'injected' ? '!bg-emerald-400 !border-emerald-200' : '!bg-cyan-400 !border-cyan-200';

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.28 }}
      className={`relative w-[176px] select-none rounded-xl border p-3 shadow-lg shadow-black/10 transition-colors ${tone} ${selected ? 'ring-2 ring-cyan-400/70' : ''}`}
    >
      <Handle type="target" id="target" position={data.mobile ? Position.Top : Position.Left} isConnectable={false} className={`!h-2.5 !w-2.5 !rounded-full !border-2 ${port}`} />
      <Handle type="source" id="source" position={data.mobile ? Position.Bottom : Position.Right} isConnectable={false} className={`!h-2.5 !w-2.5 !rounded-full !border-2 ${port}`} />
      <div className="mb-2 flex items-start justify-between gap-2">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-current/20 bg-white/5">
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <span className="max-w-[112px] truncate rounded-full border border-current/20 px-1.5 py-0.5 font-mono text-[9px] opacity-80" title={data.badge}>{data.badge}</span>
      </div>
      <p className="truncate text-xs font-semibold tracking-tight" title={data.label}>{data.label}</p>
      <p className="truncate font-mono text-[10px] opacity-70">{data.type}</p>
      <p className="mt-1 truncate text-[10px] opacity-65" title={data.description}>{data.description}</p>
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-current/15 pt-2 font-mono text-[10px]">
        <span>{data.latency}</span>
        <span className="truncate font-semibold">{data.load}</span>
      </div>
    </motion.div>
  );
}

function TrafficEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps<TrafficEdgeType>) {
  const [path] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, curvature: 0.35 });
  const status = data?.status ?? 'healthy';
  const color = status === 'critical' ? '#f87171' : status === 'stressed' ? '#fbbf24' : '#67e8f9';
  const pathId = `traffic-path-${id}`;
  const count = data?.reducedMotion ? 0 : data?.density ?? 1;

  return (
    <g className="pointer-events-none">
      <path id={pathId} d={path} fill="none" stroke={color} strokeWidth="2" strokeOpacity={data?.dark ? 0.45 : 0.7} strokeDasharray="5 7" />
      {Array.from({ length: count }, (_, index) => (
        <circle key={index} r={index === 0 ? 3.2 : 2.4} fill={color} opacity={index === 0 ? 0.95 : 0.7}>
          <animateMotion dur={`${data?.speed ?? 2.5}s`} begin={`${-(index * (data?.speed ?? 2.5)) / count}s`} repeatCount="indefinite" rotate="auto">
            <mpath href={`#${pathId}`} />
          </animateMotion>
        </circle>
      ))}
    </g>
  );
}

const nodeTypes = { architecture: ArchitectureNode };
const edgeTypes = { traffic: TrafficEdge };

interface CanvasProps {
  step: CanvasStepData;
  baseline: CanvasStepData;
  stageIndex: number;
  isDark: boolean;
}

function CanvasInner({ step, baseline, stageIndex, isDark }: CanvasProps) {
  const reducedMotion = useReducedMotion() ?? false;
  const hostRef = useRef<HTMLDivElement>(null);
  const savedPositions = useRef<{ desktop: Record<string, XYPosition>; mobile: Record<string, XYPosition> }>({ desktop: {}, mobile: {} });
  const layoutKeyRef = useRef('desktop-0');
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth < 640);
  const [canvasWidth, setCanvasWidth] = useState(0);
  const [progress, setProgress] = useState(0);
  const [nodes, setNodes, onNodesChange] = useNodesState<ArchitectureNodeType>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<TrafficEdgeType>([]);
  const { fitView, setViewport, zoomIn, zoomOut } = useReactFlow<ArchitectureNodeType, TrafficEdgeType>();

  const focusMobileLayout = useCallback(() => {
    const zoom = 0.9;
    const x = (canvasWidth - 176 * zoom) / 2 - 65 * zoom;
    setViewport({ x, y: 24, zoom }, { duration: reducedMotion ? 0 : 350 });
  }, [canvasWidth, reducedMotion, setViewport]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      setCanvasWidth(width);
      setMobile(width < 640);
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (stageIndex !== 1 || reducedMotion) {
      setProgress(stageIndex === 1 ? 1 : 0);
      return;
    }
    setProgress(0);
    const start = performance.now();
    const interval = window.setInterval(() => {
      const next = Math.min(1, (performance.now() - start) / 3000);
      setProgress(next);
      if (next >= 1) window.clearInterval(interval);
    }, 100);
    return () => window.clearInterval(interval);
  }, [stageIndex, reducedMotion]);

  useEffect(() => {
    const mode = mobile ? 'mobile' : 'desktop';
    const key = `${mode}-${stageIndex}`;
    const layoutChanged = layoutKeyRef.current !== key;
    layoutKeyRef.current = key;
    setNodes((previous) => step.nodes.map((item) => {
      const existing = previous.find((node) => node.id === item.id);
      return {
        id: item.id,
        type: 'architecture',
        position: layoutChanged
          ? savedPositions.current[mode][item.id] ?? defaultPosition(item.id, mobile, stageIndex)
          : existing?.position ?? savedPositions.current[mode][item.id] ?? defaultPosition(item.id, mobile, stageIndex),
        data: nodeData(item, stageIndex, progress, mobile, isDark, baseline),
        selected: existing?.selected ?? false,
      };
    }));

    const trafficStep = stageIndex === 1 ? Math.floor(progress * 3) : 0;
    setEdges(step.connections.map((connection) => {
      const critical = (stageIndex === 2 || (stageIndex === 1 && progress >= 0.72)) &&
        (connection.to === 'orders' || connection.to === 'payments' || connection.to === 'db');
      const status: TrafficData['status'] = critical ? 'critical' : stageIndex === 1 && progress < 0.35 ? 'healthy' : connection.flowStatus;
      const density = stageIndex === 1 ? 1 + trafficStep : status === 'critical' ? 3 : status === 'stressed' ? 2 : 1;
      return {
        id: `${connection.from}-${connection.to}`,
        source: connection.from,
        target: connection.to,
        sourceHandle: 'source',
        targetHandle: 'target',
        type: 'traffic',
        data: { status, density, speed: stageIndex === 1 ? 2.8 - trafficStep * 0.55 : status === 'critical' ? 1.1 : status === 'stressed' ? 1.65 : 2.7, dark: isDark, reducedMotion },
      };
    }));
  }, [step, baseline, stageIndex, progress, mobile, isDark, reducedMotion, setNodes, setEdges]);

  useEffect(() => {
    if (!canvasWidth) return;
    const frame = requestAnimationFrame(() => {
      if (mobile) focusMobileLayout();
      else fitView({ padding: 0.2, maxZoom: 1.05, duration: reducedMotion ? 0 : 350 });
    });
    return () => cancelAnimationFrame(frame);
  }, [canvasWidth, mobile, fitView, focusMobileLayout, reducedMotion]);

  useEffect(() => {
    if (stageIndex !== 3 || mobile) return;
    const frame = requestAnimationFrame(() => {
      fitView({ padding: 0.16, maxZoom: 1, duration: reducedMotion ? 0 : 350 });
    });
    return () => cancelAnimationFrame(frame);
  }, [stageIndex, mobile, fitView, reducedMotion]);

  const onNodeDragStop = useCallback<OnNodeDrag<ArchitectureNodeType>>((_, node) => {
    savedPositions.current[mobile ? 'mobile' : 'desktop'][node.id] = node.position;
  }, [mobile]);

  const resetLayout = useCallback(() => {
    const mode = mobile ? 'mobile' : 'desktop';
    savedPositions.current[mode] = {};
    setNodes((current) => current.map((node) => ({ ...node, position: defaultPosition(node.id, mobile, stageIndex) })));
    requestAnimationFrame(() => {
      if (mobile) focusMobileLayout();
      else fitView({ padding: 0.2, duration: reducedMotion ? 0 : 350 });
    });
  }, [mobile, stageIndex, setNodes, fitView, focusMobileLayout, reducedMotion]);

  const controls = useMemo(() => [
    { label: 'Zoom out', icon: Minus, action: () => zoomOut({ duration: 180 }) },
    { label: 'Zoom in', icon: Plus, action: () => zoomIn({ duration: 180 }) },
    { label: 'Fit architecture', icon: Maximize2, action: () => fitView({ padding: 0.2, duration: 350 }) },
    { label: 'Reset layout', icon: RotateCcw, action: resetLayout },
  ], [zoomOut, zoomIn, fitView, resetLayout]);

  const simulatedRps = Math.round(15400 + (45200 - 15400) * progress).toLocaleString();
  const statusText = stageIndex === 1 ? `Simulated traffic ramp · ${simulatedRps} req/s` : step.simStatus;
  const visibleMetrics = stageIndex === 1 ? [
    { label: 'Incoming Load', value: `${simulatedRps} RPS` },
    { label: 'p95 Latency', value: `${Math.round(62 + 318 * progress)}ms` },
    { label: 'Error Rate', value: `${(0.1 + 4.7 * progress).toFixed(1)}%` },
  ] : step.metrics;

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-neutral-800 dark:bg-[#0c0c10]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-neutral-800 sm:px-5">
        <div className="min-w-0">
          <p className="truncate font-mono text-[11px] font-semibold text-slate-800 dark:text-neutral-100">{step.canvasTitle}</p>
          <p aria-live="polite" className="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">{statusText}</p>
        </div>
        <span className="shrink-0 rounded-full border border-slate-300 px-2 py-1 font-mono text-[9px] font-semibold uppercase tracking-wider text-slate-500 dark:border-neutral-700 dark:text-neutral-400">Simulated data</span>
      </div>
      <div ref={hostRef} className="relative h-[560px] w-full overflow-hidden bg-slate-50/60 dark:bg-[#07070a] sm:h-[520px]">
        <ReactFlow<ArchitectureNodeType, TrafficEdgeType>
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeDragStop={onNodeDragStop}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          nodesDraggable
          nodesConnectable={false}
          elementsSelectable
          panOnDrag
          zoomOnPinch
          zoomOnScroll
          minZoom={0.35}
          maxZoom={1.6}
          fitView
          fitViewOptions={{ padding: 0.2, maxZoom: 1.05 }}
          proOptions={{ hideAttribution: true }}
          className="!bg-transparent touch-none select-none"
        >
          <Background gap={24} size={1} color={isDark ? '#242424' : '#d9e0e8'} />
          <Panel position="bottom-right" className="!m-3">
            <div className="flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-md dark:border-neutral-700 dark:bg-[#181818]/95">
              {controls.map(({ label, icon: Icon, action }) => (
                <button key={label} type="button" onClick={action} aria-label={label} title={label} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 dark:text-neutral-300 dark:hover:bg-neutral-700 dark:hover:text-white">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </button>
              ))}
            </div>
          </Panel>
        </ReactFlow>
      </div>
      <div className="grid grid-cols-3 gap-0 border-t border-slate-200 dark:border-neutral-800">
        {visibleMetrics.map((metric) => (
          <div key={metric.label} className="min-w-0 border-r border-slate-200 px-3 py-3 last:border-r-0 dark:border-neutral-800 sm:px-5">
            <p className="truncate font-mono text-[9px] uppercase tracking-wide text-slate-500 dark:text-neutral-500">{metric.label}</p>
            <p className="mt-1 truncate font-mono text-[11px] font-semibold text-slate-800 dark:text-neutral-100 sm:text-xs" title={metric.value}>{metric.value}</p>
          </div>
        ))}
      </div>
      {step.aiRecommendation && (
        <p className="border-t border-slate-200 px-4 py-3 text-xs text-slate-600 dark:border-neutral-800 dark:text-neutral-300 sm:px-5">
          <span className="font-semibold text-slate-900 dark:text-white">Simulated AI scaling:</span> {step.aiRecommendation.action}
        </p>
      )}
    </div>
  );
}

export function WorkflowArchitectureCanvas(props: CanvasProps) {
  return <ReactFlowProvider><CanvasInner {...props} /></ReactFlowProvider>;
}
