import React, { useState } from 'react';
import { PenHighlight } from './ui/PenShadowLine';
import { WorkflowArchitectureCanvas, type CanvasStepData } from './WorkflowArchitectureCanvas';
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
    simStatus: 'Topology ready · 5 simulated components',
    metrics: [
      { label: 'Services', value: '5 Mapped' },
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
    simStatus: 'AI Remediation Applied · 9 simulated components',
    metrics: [
      { label: 'Saturation', value: '94% → 14%', trend: '-85%' },
      { label: 'p95 Latency', value: '380ms → 22ms', trend: '-94%' },
      { label: 'Availability', value: '99.99%', trend: 'Restored' },
    ],
    nodes: [
      { id: 'client', label: 'Client Traffic', type: 'Edge Client', badge: 'Protected', status: 'normal', latency: '12ms', load: '50.0k rps', icon: CircleDot, x: 6, y: 50 },
      { id: 'gateway', label: 'API Gateway', type: 'Kong Envoy', badge: 'Healed Routing', status: 'normal', latency: '16ms', load: '50.0k rps', icon: GitBranch, x: 24, y: 50 },
      { id: 'orders', label: 'Order Service', type: 'Microservice', badge: 'Balanced', status: 'normal', latency: '24ms', load: '13.0k rps', icon: Server, x: 46, y: 15 },
      { id: 'orders-replica', label: 'Order Replica', type: 'Microservice', badge: 'New Instance', status: 'injected', latency: '25ms', load: '12.0k rps', icon: Server, x: 46, y: 38 },
      { id: 'payments', label: 'Payment Service', type: 'Microservice', badge: 'Queue-backed', status: 'normal', latency: '32ms', load: '13.0k rps', icon: Cpu, x: 46, y: 64 },
      { id: 'payments-replica', label: 'Payment Replica', type: 'Microservice', badge: 'New Instance', status: 'injected', latency: '33ms', load: '12.0k rps', icon: Cpu, x: 46, y: 88 },
      { id: 'redis', label: 'Redis Cache', type: 'In-Memory Tier', badge: '98% Hit Rate', status: 'injected', latency: '4ms', load: '25k hits', icon: Layers, x: 70, y: 25 },
      { id: 'kafka', label: 'Kafka Queue Buffer', type: 'Event Broker', badge: 'Decoupled', status: 'injected', latency: '8ms', load: '25k msgs', icon: Boxes, x: 70, y: 75 },
      { id: 'db', label: 'Postgres + Replicas', type: 'HA Cluster', badge: '1 Primary / 2 Read', status: 'normal', latency: '9ms', load: '14% Pool', icon: Database, x: 93, y: 50 },
    ],
    connections: [
      { from: 'client', to: 'gateway', flowStatus: 'healthy' },
      { from: 'gateway', to: 'orders', flowStatus: 'rerouted' },
      { from: 'gateway', to: 'orders-replica', flowStatus: 'rerouted' },
      { from: 'gateway', to: 'payments', flowStatus: 'rerouted' },
      { from: 'gateway', to: 'payments-replica', flowStatus: 'rerouted' },
      { from: 'orders', to: 'redis', flowStatus: 'healthy' },
      { from: 'orders-replica', to: 'redis', flowStatus: 'healthy' },
      { from: 'payments', to: 'kafka', flowStatus: 'healthy' },
      { from: 'payments-replica', to: 'kafka', flowStatus: 'healthy' },
      { from: 'redis', to: 'db', flowStatus: 'healthy' },
      { from: 'kafka', to: 'db', flowStatus: 'healthy' },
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
  const currentStep = WORKFLOW_STEPS[activeStepIndex];

  return (
    <section
      id="steps-section"
      className="relative overflow-hidden bg-slate-50/60 dark:bg-[#0b0b0b] px-4 pt-24 pb-16 text-slate-900 dark:text-white sm:px-6 sm:pt-32 sm:pb-24 lg:px-12 select-none font-sans transition-colors"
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
                          : 'bg-slate-900 shadow-[0_0_6px_rgba(15,23,42,0.35)]'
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

        <div data-landing-reveal className="mb-12 sm:mb-16">
          <WorkflowArchitectureCanvas
            step={currentStep}
            baseline={WORKFLOW_STEPS[0]}
            stageIndex={activeStepIndex}
            isDark={isDarkMode}
          />
        </div>
      </div>
    </section>
  );
};

export const WorkflowSteps = React.memo(WorkflowStepsComponent);
export default WorkflowSteps;
