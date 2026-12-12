import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Background,
  Handle,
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
  const scrollLock = useRef<{
    element: HTMLElement;
    scrollTop: number;
    scrollLeft: number;
    onScroll: () => void;
  } | null>(null);
  const { fitView, setViewport } = useReactFlow<ArchitectureNodeType, TrafficEdgeType>();
  const nodeExtent: [[number, number], [number, number]] = [
    [0, 0],
    [
      mobile ? Math.max(canvasWidth - 176, 0) : 1040,
      mobile ? 1240 : stageIndex === 3 ? 490 : 400,
    ],
  ];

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

  const onNodeDragStart = useCallback<OnNodeDrag<ArchitectureNodeType>>((event) => {
    event.preventDefault();
    const scrollParent = hostRef.current?.closest<HTMLElement>('[class*="overflow-y-scroll"]');
    if (scrollParent) {
      const scrollTop = scrollParent.scrollTop;
      const scrollLeft = scrollParent.scrollLeft;
      const onScroll = () => scrollParent.scrollTo(scrollLeft, scrollTop);
      scrollLock.current = { element: scrollParent, scrollTop, scrollLeft, onScroll };
      scrollParent.addEventListener('scroll', onScroll, { passive: true });
    }
    document.body.style.userSelect = 'none';
  }, []);

  const onNodeDragStop = useCallback<OnNodeDrag<ArchitectureNodeType>>((_, node) => {
    savedPositions.current[mobile ? 'mobile' : 'desktop'][node.id] = node.position;
    if (scrollLock.current) {
      scrollLock.current.element.removeEventListener('scroll', scrollLock.current.onScroll);
      scrollLock.current = null;
    }
    document.body.style.userSelect = '';
  }, [mobile]);

  return (
    <div
      ref={hostRef}
      onWheelCapture={(event) => event.preventDefault()}
      onTouchMoveCapture={(event) => event.preventDefault()}
      className="relative h-[560px] w-full touch-none overflow-hidden overscroll-contain bg-transparent sm:h-[520px]"
    >
        <ReactFlow<ArchitectureNodeType, TrafficEdgeType>
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeDragStart={onNodeDragStart}
          onNodeDragStop={onNodeDragStop}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          nodesDraggable
          nodeExtent={nodeExtent}
          nodesConnectable={false}
          elementsSelectable
          panOnDrag={false}
          autoPanOnNodeDrag={false}
          preventScrolling
          zoomOnPinch={false}
          zoomOnScroll={false}
          zoomOnDoubleClick={false}
          fitView
          fitViewOptions={{ padding: 0.2, maxZoom: 1.05 }}
          proOptions={{ hideAttribution: true }}
          className="!bg-transparent touch-none select-none"
        >
          <Background gap={24} size={1} color={isDark ? '#242424' : '#d9e0e8'} />
        </ReactFlow>
    </div>
  );
}

export function WorkflowArchitectureCanvas(props: CanvasProps) {
  return <ReactFlowProvider><CanvasInner {...props} /></ReactFlowProvider>;
}
