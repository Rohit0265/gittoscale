import React from 'react';
import { Github, Plus } from 'lucide-react';
import './newOne.css';

export interface NewOneProps {
  onSelectTestSite?: () => void;
  onSelectUseRepository?: () => void;
  onOpenRecommender?: () => void;
  onOpenAuth?: () => void;
  onStartProject?: (prompt: string) => void;
  onStartBlankProject?: () => void;
  isDark?: boolean;
}

function LiveSystemDiagram() {
  const edges = [
    { id: 'client-gateway', path: 'M126 180 H202' },
    { id: 'gateway-api', path: 'M332 180 H399' },
    { id: 'api-cache', path: 'M465 149 V84' },
    { id: 'api-database', path: 'M465 211 V278' },
  ];
  const nodes = [
    { id: 'client', x: 10, y: 149, width: 116, label: 'Client' },
    { id: 'gateway', x: 202, y: 149, width: 130, label: 'API Gateway' },
    { id: 'service', x: 399, y: 149, width: 132, label: 'App Service' },
    { id: 'cache', x: 399, y: 34, width: 132, label: 'Cache' },
    { id: 'database', x: 399, y: 278, width: 132, label: 'Database' },
  ];

  return (
    <svg className="gts-live-diagram" viewBox="0 0 550 360" role="img" aria-labelledby="gts-diagram-title gts-diagram-description">
      <title id="gts-diagram-title">Live system architecture</title>
      <desc id="gts-diagram-description">Client connects to API Gateway, then App Service. The service connects to Cache and Database.</desc>
      <g className="gts-diagram-edges">
        {edges.map((edge) => <path key={edge.id} id={edge.id} d={edge.path} />)}
      </g>
      <g className="gts-diagram-packets" aria-hidden="true">
        {edges.map((edge, index) => (
          <circle key={edge.id} r="3.5">
            <animateMotion dur={`${1.8 + index * 0.25}s`} begin={`${index * 0.4}s`} repeatCount="indefinite" path={edge.path} />
          </circle>
        ))}
      </g>
      <g className="gts-diagram-nodes">
        {nodes.map((node) => (
          <g key={node.id}>
            <rect x={node.x} y={node.y} width={node.width} height="62" rx="12" />
            <text x={node.x + node.width / 2} y={node.y + 32} textAnchor="middle" dominantBaseline="middle">{node.label}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}

export const NewOne: React.FC<NewOneProps> = ({ onStartBlankProject, onSelectTestSite, onSelectUseRepository }) => (
  <section className="gts-hero-section relative w-full min-h-[calc(100vh-80px)] text-slate-900 dark:text-white flex items-center px-4 sm:px-6 md:px-10 lg:px-14 overflow-hidden">
    <div className="gts-hero-grid absolute inset-0 pointer-events-none" aria-hidden="true" />
    <div className="relative z-10 w-full max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center py-20 lg:py-14">
      <div className="lg:col-span-7 flex flex-col items-center lg:items-start text-center lg:text-left">
        <h1 className="font-lora text-center lg:text-left text-4xl sm:text-5xl md:text-6xl lg:text-[70px] font-bold tracking-[-0.025em] leading-[1.08] text-slate-950 dark:text-white">
          <span className="block">Scale your system</span>
          <span className="block mt-1 text-slate-600 dark:text-slate-300">before disaster.</span>
        </h1>
        <p className="font-aleo text-center lg:text-left mx-auto lg:mx-0 mt-5 sm:mt-6 text-base sm:text-lg md:text-xl text-slate-700 dark:text-neutral-300 leading-relaxed max-w-xl">
          Turn text prompts into interactive system architectures or scan your GitHub repository. Simulate traffic, stress-test microservices, and eliminate bottlenecks before production.
        </p>
        <div className="gts-hero-actions mt-8 sm:mt-9">
          <button type="button" onClick={onStartBlankProject ?? onSelectTestSite} className="gts-hero-primary">
            <Plus size={17} aria-hidden="true" /> Start Blank Project
          </button>
          <span className="gts-hero-or">or</span>
          <button type="button" onClick={onSelectUseRepository} className="gts-hero-secondary">
            <Github size={17} aria-hidden="true" /> Scan GitHub repository
          </button>
        </div>
      </div>
      <div className="lg:col-span-5 w-full" aria-label="System diagram preview">
        <LiveSystemDiagram />
      </div>
    </div>
  </section>
);

export default NewOne;
