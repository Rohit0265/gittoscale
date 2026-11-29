import React, { useEffect, useRef, useState } from 'react';
import { PenHighlight } from './ui/PenShadowLine';
import {
  Boxes,
  CircleDot,
  Cpu,
  Database,
  GitBranch,
  Layers,
  Server,
  Zap,
} from 'lucide-react';

export interface WorkflowStepsProps {
  onSelectTestSite?: () => void;
  onSelectUseRepository?: () => void;
  onOpenRecommender?: () => void;
  isDark?: boolean;
}

interface CanvasStepData {
  id: string;
  stepNumber: string;
  tabLabel: string;
  tagline: string;
  title: string;
  description: string;
  canvasTitle: string;
  simStatus: string;
  metrics: {
    label: string;
    value: string;
    trend?: string;
  }[];
  nodes: {
    id: string;
    label: string;
    type: string;
    badge: string;
    status: 'normal' | 'warning' | 'critical' | 'injected';
    latency: string;
    load: string;
    icon: React.ElementType;
    x: number;
    y: number;
  }[];
  connections: {
    from: string;
    to: string;
    flowStatus: 'healthy' | 'stressed' | 'rerouted';
  }[];
  aiRecommendation?: {
    action: string;
    impact: string;
    observed: string;
  };
}

const WORKFLOW_STEPS: CanvasStepData[] = [
  {
    id: 'step-1',
    stepNumber: '01 / MAP',
    tabLabel: '01. Map & Ingest',
    tagline: 'Text to Architecture & Codebase Discovery',
    title: 'Design from text prompt or scan your repo.',
    description:
      'Describe any distributed system in natural language or import a GitHub repository. GitToScale parses topology, service boundaries, and data contracts into an interactive visual canvas.',
    canvasTitle: 'e-commerce-fleet-topology.gts',
    simStatus: 'Topology Synced · 12 Services Mapped',
    metrics: [
      { label: 'Services', value: '12 Active' },
      { label: 'Protocols', value: 'gRPC / HTTPS' },
      { label: 'Graph Depth', value: '4 Tiers' },
    ],
    nodes: [
      {
        id: 'client',
        label: 'Client Traffic',
        type: 'Edge Client',
        badge: 'Global Edge',
        status: 'normal',
        latency: '14ms',
        load: '15.4k rps',
        icon: CircleDot,
        x: 7,
        y: 50,
      },
      {
        id: 'gateway',
        label: 'API Gateway',
        type: 'Kong Envoy',
        badge: 'Load Balancer',
        status: 'normal',
        latency: '22ms',
        load: '15.4k rps',
        icon: GitBranch,
        x: 27,
        y: 50,
      },
      {
        id: 'orders',
        label: 'Order Service',
        type: 'Microservice',
        badge: 'Node / Go',
        status: 'normal',
        latency: '48ms',
        load: '9.2k rps',
        icon: Server,
        x: 58,
        y: 25,
      },
      {
        id: 'payments',
        label: 'Payment Service',
        type: 'Microservice',
        badge: 'Python Worker',
        status: 'normal',
        latency: '62ms',
        load: '6.2k rps',
        icon: Cpu,
        x: 58,
        y: 75,
      },
      {
        id: 'db',
        label: 'Primary Postgres',
        type: 'Relational DB',
        badge: 'Storage',
        status: 'normal',
        latency: '8ms',
        load: '42% Pool',
        icon: Database,
        x: 91,
        y: 50,
      },
    ],
    connections: [
      { from: 'client', to: 'gateway', flowStatus: 'healthy' },
      { from: 'gateway', to: 'orders', flowStatus: 'healthy' },
      { from: 'gateway', to: 'payments', flowStatus: 'healthy' },
      { from: 'orders', to: 'db', flowStatus: 'healthy' },
      { from: 'payments', to: 'db', flowStatus: 'healthy' },
    ],
  },
  {
    id: 'step-2',
    stepNumber: '02 / SIMULATE',
    tabLabel: '02. Stress Simulation',
    tagline: 'Realistic Distributed Load Testing',
    title: 'Stress-test before production does.',
    description:
      'Inject synthetic traffic spikes from 1k to 100k RPS. Trace cascading latency across every network hop and observe queue saturation, rate limits, and database pool depletion live.',
    canvasTitle: 'traffic-surge-simulation-10x.sim',
    simStatus: 'Simulation Active · 45,000 req/s Surge',
    metrics: [
      { label: 'Incoming Load', value: '45,200 RPS', trend: '+900%' },
      { label: 'p95 Latency', value: '380ms', trend: '+420%' },
      { label: 'Error Rate', value: '4.8%', trend: 'Spike' },
    ],
    nodes: [
      {
        id: 'client',
        label: 'Spike Traffic',
        type: 'Synthetic Load',
        badge: '45k RPS Surge',
        status: 'warning',
        latency: '34ms',
        load: '45.2k rps',
        icon: Zap,
        x: 7,
        y: 50,
      },
      {
        id: 'gateway',
        label: 'API Gateway',
        type: 'Kong Envoy',
        badge: 'Rate Limit 80%',
        status: 'warning',
        latency: '82ms',
        load: '45.2k rps',
        icon: GitBranch,
        x: 27,
        y: 50,
      },
      {
        id: 'orders',
        label: 'Order Service',
        type: 'Microservice',
        badge: 'CPU 91%',
        status: 'critical',
        latency: '240ms',
        load: '28.1k rps',
        icon: Server,
        x: 58,
        y: 25,
      },
      {
        id: 'payments',
        label: 'Payment Service',
        type: 'Microservice',
        badge: 'Thread Pool Starved',
        status: 'critical',
        latency: '380ms',
        load: '17.1k rps',
        icon: Cpu,
        x: 58,
        y: 75,
      },
      {
        id: 'db',
        label: 'Primary Postgres',
        type: 'Relational DB',
        badge: 'Conn Pool 96%',
        status: 'critical',
        latency: '112ms',
        load: '96% Pool',
        icon: Database,
        x: 91,
        y: 50,
      },
    ],
    connections: [
      { from: 'client', to: 'gateway', flowStatus: 'stressed' },
      { from: 'gateway', to: 'orders', flowStatus: 'stressed' },
      { from: 'gateway', to: 'payments', flowStatus: 'stressed' },
      { from: 'orders', to: 'db', flowStatus: 'stressed' },
      { from: 'payments', to: 'db', flowStatus: 'stressed' },
    ],
  },
  {
    id: 'step-3',
    stepNumber: '03 / DIAGNOSE',
    tabLabel: '03. Bottleneck Analysis',
    tagline: 'Automated Root-Cause Diagnostics',
    title: 'Find the bottleneck before the outage.',
    description:
      'GitToScale automatically audits your system topology during load, identifying single points of failure (SPOFs), unbuffered synchronous calls, and memory saturation before deployment.',
    canvasTitle: 'root-cause-diagnostics-report.log',
    simStatus: 'Audit Completed · 3 Critical Hazards Found',
    metrics: [
      { label: 'Identified Hazards', value: '3 Bottlenecks' },
      { label: 'SPOF Risk', value: 'Critical (Primary DB)' },
      { label: 'Backpressure', value: 'Unbuffered Sync' },
    ],
    nodes: [
      {
        id: 'client',
        label: 'Client Traffic',
        type: 'Edge Client',
        badge: 'Normal Flow',
        status: 'normal',
        latency: '18ms',
        load: '20.0k rps',
        icon: CircleDot,
        x: 7,
        y: 50,
      },
      {
        id: 'gateway',
        label: 'API Gateway',
        type: 'Kong Envoy',
        badge: 'Passing',
        status: 'normal',
        latency: '24ms',
        load: '20.0k rps',
        icon: GitBranch,
        x: 27,
        y: 50,
      },
      {
        id: 'orders',
        label: 'Order Service',
        type: 'Microservice',
        badge: 'SPOF Warning',
        status: 'warning',
        latency: '140ms',
        load: '12.0k rps',
        icon: Server,
        x: 58,
        y: 25,
      },
      {
        id: 'payments',
        label: 'Payment Service',
        type: 'Microservice',
        badge: 'Queue Required',
        status: 'critical',
        latency: '290ms',
        load: '8.0k rps',
        icon: Cpu,
        x: 58,
        y: 75,
      },
      {
        id: 'db',
        label: 'Primary Postgres',
        type: 'Relational DB',
        badge: 'Connection Starvation',
        status: 'critical',
        latency: '94ms',
        load: '94% Limit',
        icon: Database,
        x: 91,
        y: 50,
      },
    ],
    connections: [
      { from: 'client', to: 'gateway', flowStatus: 'healthy' },
      { from: 'gateway', to: 'orders', flowStatus: 'stressed' },
      { from: 'gateway', to: 'payments', flowStatus: 'stressed' },
      { from: 'orders', to: 'db', flowStatus: 'stressed' },
      { from: 'payments', to: 'db', flowStatus: 'stressed' },
    ],
  },
  {
    id: 'step-4',
    stepNumber: '04 / HEAL',
    tabLabel: '04. AI Auto-Scaling',
    tagline: 'Autonomous Architectural Healing & Scale',
    title: 'Design with AI, scale, and auto-heal bottlenecks.',
    description:
      'With one click or conversational prompt, the AI Architect injects Kafka queue buffers, provisioned Redis cache tiers, and auto-scaled read replicas to restore 99.99% availability.',
    canvasTitle: 'ai-healed-resilient-topology.flow',
    simStatus: 'AI Remediation Applied · Zero Dropped Packets',
    metrics: [
      { label: 'Saturation', value: '94% → 14%', trend: '-85%' },
      { label: 'p95 Latency', value: '380ms → 22ms', trend: '-94%' },
      { label: 'Availability', value: '99.99%', trend: 'Restored' },
    ],
    nodes: [
      {
        id: 'client',
        label: 'Client Traffic',
        type: 'Edge Client',
        badge: 'Protected',
        status: 'normal',
        latency: '12ms',
        load: '50.0k rps',
        icon: CircleDot,
        x: 6,
        y: 50,
      },
      {
        id: 'gateway',
        label: 'API Gateway',
        type: 'Kong Envoy',
        badge: 'Healed Routing',
        status: 'normal',
        latency: '16ms',
        load: '50.0k rps',
        icon: GitBranch,
        x: 24,
        y: 50,
      },
      {
        id: 'redis',
        label: 'Redis Cache',
        type: 'In-Memory Tier',
        badge: '⚡ Injected 98% Hit',
        status: 'injected',
        latency: '4ms',
        load: '32k hits',
        icon: Layers,
        x: 50,
        y: 25,
      },
      {
        id: 'kafka',
        label: 'Kafka Queue Buffer',
        type: 'Event Broker',
        badge: '⚡ Decoupled Buffer',
        status: 'injected',
        latency: '8ms',
        load: '18k msgs',
        icon: Boxes,
        x: 50,
        y: 75,
      },
      {
        id: 'workers',
        label: 'Scaled Worker Fleet',
        type: 'Consumer Pool',
        badge: '⚡ Auto-Scaled 4x',
        status: 'injected',
        latency: '18ms',
        load: '18k rps',
        icon: Cpu,
        x: 72,
        y: 75,
      },
      {
        id: 'db',
        label: 'Postgres + Replicas',
        type: 'HA Cluster',
        badge: '1 Primary / 2 Read',
        status: 'normal',
        latency: '9ms',
        load: '14% Healthy',
        icon: Database,
        x: 92,
        y: 50,
      },
    ],
    connections: [
      { from: 'client', to: 'gateway', flowStatus: 'healthy' },
      { from: 'gateway', to: 'redis', flowStatus: 'rerouted' },
      { from: 'gateway', to: 'kafka', flowStatus: 'rerouted' },
      { from: 'kafka', to: 'workers', flowStatus: 'rerouted' },
      { from: 'redis', to: 'db', flowStatus: 'healthy' },
      { from: 'workers', to: 'db', flowStatus: 'healthy' },
    ],
    aiRecommendation: {
      action: 'Injected Kafka queue buffer, Redis read cache, and 2x Postgres Read Replicas',
      impact: 'p95 latency reduced from 380ms to 22ms. Database pool load dropped from 94% to 14%.',
      observed: 'Zero dropped requests at 50,000 RPS peak load.',
    },
  },
];

const WorkflowStepsComponent: React.FC<WorkflowStepsProps> = ({
  onSelectTestSite: _onSelectTestSite,
  onSelectUseRepository: _onSelectUseRepository,
  onOpenRecommender: _onOpenRecommender,
  isDark,
}) => {
  const isDarkMode = isDark ?? (typeof document !== 'undefined' && document.documentElement.classList.contains('dark'));
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  // Keep the whole architecture diagram inside the viewport on any screen width.
  useEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;

    const fit = () => {
      // On phones scale to fit; on larger screens render above natural size so the diagram feels substantial.
      const scale = Math.max(0.78, Math.min(1.12, parent.clientWidth / 1000));
      canvas.style.transform = `scale(${scale})`;

      // Match the wrapper height to the scaled canvas so no empty band is left below it.
      const scaledHeight = 480 * scale;
      const wrapper = parent.parentElement;
      if (wrapper) wrapper.style.minHeight = `${scaledHeight + 16}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(parent);
    return () => observer.disconnect();
  }, []);

  const currentStep = WORKFLOW_STEPS[activeStepIndex];

  // Helper to compute smooth horizontal tree S-curve paths between nodes
  const getPathCoordinates = (
    fromNode: (typeof currentStep.nodes)[0],
    toNode: (typeof currentStep.nodes)[0]
  ) => {
    const x1 = fromNode.x * 10;
    const y1 = fromNode.y * 5;
    const x2 = toNode.x * 10;
    const y2 = toNode.y * 5;

    // Card half-width in 1000x500 coordinates
    const cardHalfWidth = 76;
    const startX = x1 + cardHalfWidth;
    const startY = y1;
    const endX = x2 - cardHalfWidth;
    const endY = y2;

    const dx = Math.max(30, (endX - startX) * 0.5);
    return {
      startX,
      startY,
      endX,
      endY,
      d: `M ${startX} ${startY} C ${startX + dx} ${startY}, ${endX - dx} ${endY}, ${endX} ${endY}`,
    };
  };

  return (
    <section
      id="steps-section"
      className="relative overflow-hidden bg-slate-50/60 dark:bg-black px-4 py-16 text-slate-900 dark:text-white sm:px-6 sm:py-24 lg:px-12 select-none font-sans transition-colors"
    >
      <div className="relative mx-auto max-w-7xl">
        {/* Top Header Section */}
        <div className="mb-10 sm:mb-14 text-center max-w-3xl mx-auto flex flex-col items-center">

          <h2 className="text-3xl xs:text-4xl sm:text-5xl md:text-6xl font-bold leading-[0.96] tracking-[-0.04em] text-slate-900 dark:text-white">
            {/* Mobile/Tablet View (< md): 3 lines so every line has its own highlight */}
            <span className="md:hidden flex flex-col items-center">
              <PenHighlight className="mx-auto block w-fit" highlightClassName={isDarkMode ? "bg-neutral-500/85" : "bg-indigo-100 text-slate-900"}>
                Design, simulate, and
              </PenHighlight>
              <PenHighlight className="mx-auto mt-1 block w-fit" highlightClassName={isDarkMode ? "bg-neutral-500/85" : "bg-indigo-100 text-slate-900"}>
                scale with visual
              </PenHighlight>
              <PenHighlight className="mx-auto mt-1 block w-fit" highlightClassName={isDarkMode ? "bg-neutral-500/85" : "bg-indigo-100 text-slate-900"}>
                control.
              </PenHighlight>
            </span>
            {/* Desktop View (>= md): 2 lines */}
            <span className="hidden md:block">
              <PenHighlight className="mx-auto block w-fit" highlightClassName={isDarkMode ? "bg-neutral-500/85" : "bg-indigo-100 text-slate-900"}>
                Design, simulate, and
              </PenHighlight>
              <PenHighlight className="mx-auto mt-1 block w-fit" highlightClassName={isDarkMode ? "bg-neutral-500/85" : "bg-indigo-100 text-slate-900"}>
                scale with visual control.
              </PenHighlight>
            </span>
          </h2>
          <p className="mt-4 text-base sm:text-lg text-slate-600 dark:text-neutral-400 max-w-2xl leading-relaxed">
            A unified visual canvas for drafting distributed architectures from natural language or code,
            stress-testing microservices under synthetic load, and healing bottlenecks with AI.
          </p>
        </div>

        {/* Voiceflow-Style Navigation Tab Switcher */}
        <div className="mb-6 flex items-center justify-center">
          <div className="inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-slate-100/90 dark:bg-[#0f0f13] border border-slate-200 dark:border-neutral-800 shadow-sm max-w-full overflow-x-auto">
            {WORKFLOW_STEPS.map((step, idx) => {
              const isActive = activeStepIndex === idx;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => {
                    setActiveStepIndex(idx);
                    setSelectedNodeId(null);
                  }}
                  className={`relative flex items-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl font-mono text-xs sm:text-sm font-medium transition-all duration-200 cursor-pointer ${
                    isActive
                      ? 'bg-white text-slate-900 dark:bg-neutral-800 dark:text-white shadow-sm border border-slate-200 dark:border-neutral-700/80'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 dark:text-neutral-400 dark:hover:text-neutral-200 dark:hover:bg-neutral-900/60'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isActive
                        ? isDarkMode
                          ? 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)]'
                          : 'bg-indigo-600 shadow-[0_0_6px_rgba(99,102,241,0.6)]'
                        : isDarkMode
                        ? 'bg-neutral-600'
                        : 'bg-slate-400'
                    }`}
                  />
                  <span>{step.tabLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Voiceflow-Style Main Workflow Builder Canvas Showcase */}
        <div className="relative rounded-2xl border border-slate-200 dark:border-neutral-800 bg-white dark:bg-[#0c0c10] shadow-xl overflow-hidden mb-12 sm:mb-16">
          {/* Interactive Canvas Area */}
          <div className="relative bg-slate-50/60 dark:bg-[#07070a] p-4 sm:p-6 flex flex-col justify-between">
            {/* Horizontal Tree Canvas: scaled down on narrow screens so the full graph is visible without horizontal scrolling */}
            <div className="relative z-10 w-full py-2" style={{ minHeight: '480px' }}>
              <div
                className="relative mx-auto select-none origin-top-left sm:origin-center"
                ref={canvasRef}
                style={{ width: '1040px', height: '480px', minHeight: '480px' }}
              >
                {/* SVG Tree Connector Lines & Animated Left-to-Right Traffic Packets */}
                <svg
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  viewBox="0 0 1000 500"
                  preserveAspectRatio="none"
                >
                  {currentStep.connections.map((conn, idx) => {
                    const fromNode = currentStep.nodes.find((n) => n.id === conn.from);
                    const toNode = currentStep.nodes.find((n) => n.id === conn.to);
                    if (!fromNode || !toNode) return null;

                    const { d, endX, endY } = getPathCoordinates(fromNode, toNode);

                    const isStressed = conn.flowStatus === 'stressed';
                    const isHealed = conn.flowStatus === 'rerouted';

                    const speed = isStressed ? '0.8s' : isHealed ? '1.4s' : '1.8s';
                    const delay2 = isStressed ? '0.4s' : isHealed ? '0.7s' : '0.9s';

                    const baseStroke = isStressed
                      ? 'rgba(244, 63, 94, 0.3)'
                      : isHealed
                      ? 'rgba(16, 185, 129, 0.3)'
                      : isDarkMode
                      ? 'rgba(255, 255, 255, 0.15)'
                      : 'rgba(15, 23, 42, 0.12)';

                    const dashStroke = isStressed
                      ? '#f43f5e'
                      : isHealed
                      ? '#10b981'
                      : isDarkMode
                      ? '#38bdf8'
                      : '#4f46e5';

                    const particleColor = isStressed
                      ? '#fb7185'
                      : isHealed
                      ? '#34d399'
                      : isDarkMode
                      ? '#7dd3fc'
                      : '#6366f1';

                    const pathId = `flow-${conn.from}-${conn.to}-${idx}`;

                    return (
                      <g key={pathId}>
                        {/* Base conduit pipe line */}
                        <path
                          d={d}
                          fill="none"
                          stroke={baseStroke}
                          strokeWidth="2.5"
                          strokeLinecap="round"
                        />

                        {/* Animated Dash flow moving Left to Right */}
                        <path
                          d={d}
                          fill="none"
                          stroke={dashStroke}
                          strokeWidth="2"
                          strokeDasharray="6 8"
                          strokeOpacity={isStressed ? 0.95 : 0.8}
                          strokeLinecap="round"
                        >
                          <animate
                            attributeName="stroke-dashoffset"
                            from="28"
                            to="0"
                            dur={speed}
                            repeatCount="indefinite"
                          />
                        </path>

                        {/* Direct Arrowhead at destination port (no url markers to avoid CSS errors) */}
                        <polygon
                          points={`${endX - 7},${endY - 4} ${endX},${endY} ${endX - 7},${endY + 4}`}
                          fill={dashStroke}
                        />

                        {/* Traffic Packets - Active on md+ screens to save mobile CPU */}
                        <g className="hidden md:inline">
                          {/* Primary Traffic Packet moving along the curve from left to right */}
                          <circle r={isStressed ? 4.5 : 4} fill={particleColor}>
                            <animateMotion
                              path={d}
                              dur={speed}
                              begin="0s"
                              repeatCount="indefinite"
                            />
                          </circle>

                          {/* Secondary Traffic Packet trailing behind */}
                          <circle r={isStressed ? 3.5 : 3} fill={particleColor} opacity="0.75">
                            <animateMotion
                              path={d}
                              dur={speed}
                              begin={delay2}
                              repeatCount="indefinite"
                            />
                          </circle>
                        </g>
                      </g>
                    );
                  })}
                </svg>

                {/* Horizontal Tree Node Cards */}
                {currentStep.nodes.map((node) => {
                  const NodeIcon = node.icon;
                  const isSelected = selectedNodeId === node.id;

                  const hasIncoming = currentStep.connections.some((c) => c.to === node.id);
                  const hasOutgoing = currentStep.connections.some((c) => c.from === node.id);

                  const statusStyles = {
                    normal: isDarkMode
                      ? 'border-neutral-800 bg-[#121218]/95 text-neutral-200 hover:border-neutral-600 shadow-md'
                      : 'border-slate-200/90 bg-white/95 text-slate-800 hover:border-slate-300 shadow-sm',
                    warning: isDarkMode
                      ? 'border-amber-700/60 bg-[#16120e]/95 text-amber-200 hover:border-amber-500/80 ring-1 ring-amber-500/30 shadow-lg shadow-amber-950/20'
                      : 'border-amber-300 bg-amber-50/90 text-amber-900 hover:border-amber-400 ring-1 ring-amber-400/30 shadow-sm',
                    critical: isDarkMode
                      ? 'border-rose-700/70 bg-[#180e12]/95 text-rose-200 hover:border-rose-500/90 ring-1 ring-rose-500/40 shadow-lg shadow-rose-950/25'
                      : 'border-rose-300 bg-rose-50/90 text-rose-900 hover:border-rose-400 ring-1 ring-rose-400/30 shadow-sm',
                    injected: isDarkMode
                      ? 'border-emerald-600/70 bg-[#0c1612]/95 text-emerald-200 hover:border-emerald-400 ring-1 ring-emerald-500/50 shadow-lg shadow-emerald-950/30'
                      : 'border-emerald-300 bg-emerald-50/90 text-emerald-900 hover:border-emerald-400 ring-1 ring-emerald-400/30 shadow-sm',
                  }[node.status];

                  const badgeStyles = {
                    normal: isDarkMode ? 'text-neutral-400 bg-neutral-900 border-neutral-800' : 'text-slate-600 bg-slate-100 border-slate-200',
                    warning: isDarkMode ? 'text-amber-300 bg-amber-950/80 border-amber-800/60' : 'text-amber-700 bg-amber-100 border-amber-200',
                    critical: isDarkMode ? 'text-rose-300 bg-rose-950/80 border-rose-800/60' : 'text-rose-700 bg-rose-100 border-rose-200',
                    injected: isDarkMode ? 'text-emerald-300 bg-emerald-950/80 border-emerald-700/60 font-bold' : 'text-emerald-700 bg-emerald-100 border-emerald-200 font-bold',
                  }[node.status];

                  return (
                    <div
                      key={node.id}
                      style={{
                        position: 'absolute',
                        left: `${node.x}%`,
                        top: `${node.y}%`,
                      }}
                      className="-translate-x-1/2 -translate-y-1/2 z-20 pointer-events-auto"
                    >
                      <div
                        onClick={() => setSelectedNodeId(isSelected ? null : node.id)}
                        className={`w-[145px] sm:w-[155px] p-3 rounded-2xl border backdrop-blur-md cursor-pointer transition-transform duration-150 hover:scale-[1.03] select-none ${statusStyles} ${
                          isSelected ? (isDarkMode ? 'ring-2 ring-white border-white' : 'ring-2 ring-indigo-500 border-indigo-500') : ''
                        }`}
                      >
                        {/* Input Port (Left Anchor) */}
                        {hasIncoming && (
                          <span
                            aria-hidden="true"
                            className={`absolute -left-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 z-30 ${
                              node.status === 'injected'
                                ? 'bg-emerald-500 border-emerald-300 shadow-[0_0_8px_rgba(16,185,129,0.8)]'
                                : node.status === 'warning'
                                ? 'bg-amber-500 border-amber-300 shadow-[0_0_8px_rgba(245,158,11,0.8)]'
                                : node.status === 'critical'
                                ? 'bg-rose-500 border-rose-300 shadow-[0_0_8px_rgba(244,63,94,0.8)]'
                                : isDarkMode
                                ? 'bg-neutral-800 border-neutral-500'
                                : 'bg-slate-300 border-slate-400'
                            }`}
                          />
                        )}

                        {/* Output Port (Right Anchor) */}
                        {hasOutgoing && (
                          <span
                            aria-hidden="true"
                            className={`absolute -right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 z-30 ${
                              node.status === 'injected'
                                ? 'bg-emerald-500 border-emerald-300 shadow-[0_0_8px_rgba(16,185,129,0.8)]'
                                : node.status === 'warning'
                                ? 'bg-amber-500 border-amber-300 shadow-[0_0_8px_rgba(245,158,11,0.8)]'
                                : node.status === 'critical'
                                ? 'bg-rose-500 border-rose-300 shadow-[0_0_8px_rgba(244,63,94,0.8)]'
                                : isDarkMode
                                ? 'bg-neutral-800 border-neutral-500'
                                : 'bg-slate-300 border-slate-400'
                            }`}
                          />
                        )}

                        {/* Node Header: Icon & Badge */}
                        <div className="flex items-center justify-between gap-1.5 mb-2.5">
                          <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 text-slate-700 dark:text-neutral-300 flex items-center justify-center shrink-0">
                            <NodeIcon className="w-3.5 h-3.5" />
                          </div>
                          <span
                            className={`text-[9px] font-mono px-1.5 py-0.5 rounded-full border truncate max-w-[95px] ${badgeStyles}`}
                            title={node.badge}
                          >
                            {node.badge}
                          </span>
                        </div>

                        {/* Node Titles */}
                        <div className="mb-2">
                          <p className="text-xs font-bold text-slate-900 dark:text-white tracking-tight truncate" title={node.label}>
                            {node.label}
                          </p>
                          <span className="text-[10px] font-mono text-slate-500 dark:text-neutral-300 truncate block">
                            {node.type}
                          </span>
                        </div>

                        {/* Node Telemetry Footer */}
                        <div className="pt-1.5 border-t border-slate-100 dark:border-neutral-800/80 flex items-center justify-between text-[9.5px] font-mono text-slate-500 dark:text-neutral-300">
                          <span>{node.latency}</span>
                          <span className="font-semibold text-slate-800 dark:text-neutral-100">{node.load}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* 4 Feature Value Pillars below Canvas (Voiceflow Bento style) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {WORKFLOW_STEPS.map((step, idx) => {
            const isCurrent = activeStepIndex === idx;
            return (
              <div
                key={step.id}
                id={step.id}
                onClick={() => {
                  setActiveStepIndex(idx);
                  setSelectedNodeId(null);
                }}
                className={`group p-5 sm:p-6 rounded-2xl border transition-all duration-200 flex flex-col justify-between cursor-pointer ${
                  isCurrent
                    ? 'border-indigo-400 dark:border-neutral-600 bg-white dark:bg-[#121217] shadow-lg ring-1 ring-indigo-500/20 dark:ring-0'
                    : 'border-slate-200/90 dark:border-neutral-800/80 bg-white/80 dark:bg-[#0c0c10] hover:border-slate-300 dark:hover:border-neutral-700 hover:bg-white dark:hover:bg-[#101014] shadow-sm'
                }`}
              >
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight mb-2">
                    {step.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-neutral-400 leading-relaxed">
                    {step.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export const WorkflowSteps = React.memo(WorkflowStepsComponent);
export default WorkflowSteps;
