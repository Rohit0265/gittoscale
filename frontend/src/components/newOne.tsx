import React from 'react';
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

export const NewOne: React.FC<NewOneProps> = ({ onStartBlankProject, onSelectTestSite, onSelectUseRepository }) => (
  <section className="flex min-h-[calc(78svh-80px)] w-full flex-col items-center justify-center overflow-hidden px-4 text-slate-900 dark:text-white sm:px-6">
    <div className="flex w-full max-w-5xl -translate-y-5 flex-col items-center py-20 text-center">
        <h1 className="max-w-4xl font-sans text-[clamp(2.75rem,6vw,5rem)] font-semibold leading-[1.06] tracking-[-0.035em] text-slate-950 dark:text-white">
          <span className="block">Scale your system</span>
          <span className="block text-slate-500 dark:text-neutral-400">before disaster.</span>
        </h1>
        <p className="mt-6 max-w-2xl font-sans text-base leading-relaxed text-slate-600 dark:text-neutral-400 sm:text-lg">
          Turn text prompts into interactive system architectures or scan your GitHub repository. Simulate traffic, stress-test microservices, and eliminate bottlenecks before production.
        </p>
        <div className="mt-9 flex flex-wrap items-center justify-center gap-3 max-sm:gap-2.5">
          <button type="button" onClick={onStartBlankProject ?? onSelectTestSite} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#171717] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#363636] dark:bg-white dark:text-[#171717] dark:hover:bg-[#e5e5e5] max-sm:w-full max-sm:max-w-[300px]">
            <Plus size={17} aria-hidden="true" /> Start Blank Project
          </button>
          <span className="text-sm font-semibold text-zinc-600 dark:text-neutral-300 max-sm:w-full">or</span>
          <button type="button" onClick={onSelectUseRepository} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-5 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-200 dark:border-neutral-600 dark:bg-[#292929] dark:text-neutral-100 dark:hover:bg-[#383838] max-sm:w-full max-sm:max-w-[300px]">
            <Github size={17} aria-hidden="true" /> Scan GitHub repository
          </button>
        </div>
    </div>
  </section>
);

export default NewOne;
