import React, { useEffect, useRef, useState } from 'react';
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
  const diagramRef = useRef<SVGSVGElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const diagram = diagramRef.current;
    if (!diagram) return;
    const observer = new IntersectionObserver(([entry]) => setIsVisible(entry.isIntersecting), { threshold: 0.1 });
    observer.observe(diagram);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (viewport) viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2;
  }, []);

  const edges = [
    { id: 'client-gateway', path: 'M310 80 V120', delay: 0 },
    { id: 'gateway-service', path: 'M310 190 V230', delay: .42 },
    { id: 'service-cache', path: 'M310 300 V345 H145 V390', delay: .9 },
    { id: 'service-database', path: 'M310 300 V345 H475 V390', delay: 1.15 },
  ];
  const nodes = [
    { id: 'client', x: 245, y: 10, width: 130, label: 'Client' },
    { id: 'gateway', x: 235, y: 120, width: 150, label: 'API Gateway' },
    { id: 'service', x: 230, y: 230, width: 160, label: 'App Service' },
    { id: 'cache', x: 70, y: 390, width: 150, label: 'Cache' },
    { id: 'database', x: 400, y: 390, width: 150, label: 'Database' },
  ];

  return (
    <div ref={viewportRef} className="gts-diagram-viewport" tabIndex={0} aria-label="System architecture diagram. Swipe or scroll horizontally to explore the branches.">
    <svg ref={diagramRef} className="gts-live-diagram" data-visible={isVisible} viewBox="0 0 620 480" role="img" aria-labelledby="gts-diagram-title gts-diagram-description">
      <title id="gts-diagram-title">Live system architecture</title>
      <desc id="gts-diagram-description">Client connects to API Gateway, then App Service. The service connects to Cache and Database.</desc>
      <g className="gts-diagram-edges">
        {edges.map((edge) => <path key={edge.id} d={edge.path} />)}
      </g>
      <g className="gts-diagram-flow" aria-hidden="true">
        {edges.map((edge) => (
          <path key={edge.id} d={edge.path} pathLength="100" style={{ animationDelay: `${edge.delay}s` }} />
        ))}
      </g>
      <g className="gts-diagram-nodes">
        {nodes.map((node) => (
          <g key={node.id} className={`gts-node gts-node-${node.id}`}>
            <rect x={node.x} y={node.y} width={node.width} height="70" rx="16" />
            <text x={node.x + node.width / 2} y={node.y + 36} textAnchor="middle" dominantBaseline="middle">{node.label}</text>
          </g>
        ))}
      </g>
      <g className="gts-diagram-ports" aria-hidden="true">
        {[[310, 80], [310, 120], [310, 190], [310, 230], [310, 300], [145, 390], [475, 390]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="3.5" />)}
      </g>
    </svg>
    </div>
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
