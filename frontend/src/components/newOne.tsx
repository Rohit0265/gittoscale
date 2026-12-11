import React, { useEffect, useRef, useState } from 'react';
import { Github, Plus } from 'lucide-react';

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
    <div ref={viewportRef} className="mx-auto w-full max-w-[640px] overflow-x-auto overflow-y-hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current [scrollbar-width:thin] [scrollbar-color:#777_transparent]" tabIndex={0} aria-label="System architecture diagram. Swipe or scroll horizontally to explore the branches.">
    <svg ref={diagramRef} className="mx-auto block h-auto w-full min-w-[620px] sm:min-w-0" viewBox="0 0 620 480" role="img" aria-labelledby="gts-diagram-title gts-diagram-description">
      <title id="gts-diagram-title">Live system architecture</title>
      <desc id="gts-diagram-description">Client connects to API Gateway, then App Service. The service connects to Cache and Database.</desc>
      <g>
        {edges.map((edge) => <path key={edge.id} d={edge.path} className="fill-none stroke-[#8b9097] stroke-[1.5] [stroke-linecap:round] dark:stroke-[#777b80]" />)}
      </g>
      <g className="motion-reduce:hidden" aria-hidden="true">
        {edges.map((edge) => (
          <path key={edge.id} d={edge.path} pathLength="100" data-active={isVisible} className="animate-diagram-flow fill-none stroke-[#252525] stroke-[3] [stroke-linecap:round] [stroke-dasharray:8_92] [stroke-dashoffset:100] [animation-play-state:paused] data-[active=true]:[animation-play-state:running] dark:stroke-[#f5f5f5]" style={{ animationDelay: `${edge.delay}s` }} />
        ))}
      </g>
      <g>
        {nodes.map((node) => (
          <g key={node.id}>
            <rect x={node.x} y={node.y} width={node.width} height="70" rx="16" className={`fill-[#f7f7f7] stroke-[#a8adb4] drop-shadow-md dark:fill-[#2b2d30] dark:stroke-[#777b80] ${node.id === 'service' ? 'stroke-2 dark:stroke-[#f5f5f5]' : 'stroke-[1.5]'}`} />
            <text x={node.x + node.width / 2} y={node.y + 36} textAnchor="middle" dominantBaseline="middle" className="fill-[#1b1b1b] font-sans text-[17px] font-semibold dark:fill-[#f5f5f5]">{node.label}</text>
          </g>
        ))}
      </g>
      <g aria-hidden="true">
        {[[310, 80], [310, 120], [310, 190], [310, 230], [310, 300], [145, 390], [475, 390]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="3.5" className="fill-[#252525] dark:fill-[#f5f5f5]" />)}
      </g>
    </svg>
    </div>
  );
}

export const NewOne: React.FC<NewOneProps> = ({ onStartBlankProject, onSelectTestSite, onSelectUseRepository }) => (
  <section className="relative flex min-h-[calc(100vh-80px)] w-full items-center overflow-hidden px-4 text-slate-900 dark:text-white sm:px-6 md:px-10 lg:px-14">
    <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(148,163,184,0.15)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,0.15)_1px,transparent_1px)] bg-[length:40px_40px] opacity-[.45] dark:opacity-[.25]" aria-hidden="true" />
    <div className="relative z-10 mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-10 py-20 lg:grid-cols-12 lg:gap-14 lg:py-14">
      <div className="flex flex-col items-center text-center lg:col-span-7 lg:items-start lg:text-left max-sm:min-h-[calc(100svh-176px)] max-sm:justify-center">
        <h1 className="font-lora text-center lg:text-left text-4xl sm:text-5xl md:text-6xl lg:text-[70px] font-bold tracking-[-0.025em] leading-[1.08] text-slate-950 dark:text-white">
          <span className="block">Scale your system</span>
          <span className="block mt-1 text-slate-600 dark:text-slate-300">before disaster.</span>
        </h1>
        <p className="font-aleo text-center lg:text-left mx-auto lg:mx-0 mt-5 sm:mt-6 text-base sm:text-lg md:text-xl text-slate-700 dark:text-neutral-300 leading-relaxed max-w-xl">
          Turn text prompts into interactive system architectures or scan your GitHub repository. Simulate traffic, stress-test microservices, and eliminate bottlenecks before production.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3 max-sm:gap-2.5 lg:justify-start sm:mt-9">
          <button type="button" onClick={onStartBlankProject ?? onSelectTestSite} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#171717] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#363636] dark:bg-white dark:text-[#171717] dark:hover:bg-[#e5e5e5] max-sm:w-full max-sm:max-w-[300px]">
            <Plus size={17} aria-hidden="true" /> Start Blank Project
          </button>
          <span className="text-sm font-semibold text-zinc-600 dark:text-neutral-300 max-sm:w-full">or</span>
          <button type="button" onClick={onSelectUseRepository} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-5 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-200 dark:border-neutral-600 dark:bg-[#292929] dark:text-neutral-100 dark:hover:bg-[#383838] max-sm:w-full max-sm:max-w-[300px]">
            <Github size={17} aria-hidden="true" /> Scan GitHub repository
          </button>
        </div>
      </div>
      <div className="w-full pt-12 sm:pt-0 lg:col-span-5" aria-label="System diagram preview">
        <LiveSystemDiagram />
      </div>
    </div>
  </section>
);

export default NewOne;
