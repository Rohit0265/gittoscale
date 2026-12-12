import React, { useState } from 'react';
import { ArrowRight, CirclePlay, Github, Plus } from 'lucide-react';
import { Fotter } from './Fotter';
import { FloatingFeedbackButton } from './FloatingFeedbackButton';
import WorkflowSteps from './WorkflowSteps';
import { LandingPricingSection } from './LandingPricingSection';
import { LandingHeader } from './LandingHeader';
import { TrafficPlayground } from './TrafficPlayground';
import './LandingPage.css';

const StartProjectModal = React.lazy(() => import('./StartProjectModal').then(m => ({default: m.StartProjectModal})));

interface LandingPageProps {
  onSelectTestSite: () => void;
  onSelectUseRepository: () => void;
  onOpenRecommender?: () => void;
  onOpenAuth?: () => void;
  onOpenSignUp?: () => void;
  onStartProject?: (prompt: string) => void;
  onStartBlankProject?: () => void;
  children?: React.ReactNode;
  isDark?: boolean;
  onToggleTheme?: () => void;
  isAppDomain?: boolean;
  user?: any;
  onSignOut?: () => void;
  onNavigate?: (route: string) => void;
  onOpenHistory?: () => void;
}


const questions = [
  ['How can I start a design?', 'Describe a system in plain language, import a GitHub repository or start with a blank canvas. You can move services, change their capacity and edit the links between them.'],
  ['Does the simulation send traffic to my servers?', 'No. GitToScale models requests using the capacities, queues and connections in your diagram. It estimates throughput, latency and dropped requests without contacting your services.'],
  ['How do I find a bottleneck?', 'Increase incoming traffic or choose a scenario like a flash sale. Inspect the highlighted services to see how utilization, queue length and rejected requests change.'],
  ['What does the AI Architect do?', 'It suggests a topology based on your requirements. You can refine the design, change worker counts or add a cache, then compare simulation results against your baseline.'],
  ['How can I share a design?', 'Export a diagram or report, share a snapshot in the community feed, or invite your team to a collaborative room to edit a design together.'],
];

export function LandingPage({
  isDark, onToggleTheme, onOpenAuth, onOpenSignUp, onOpenHistory, onSignOut,
  onNavigate, onSelectUseRepository, onStartProject, onStartBlankProject,
  onSelectTestSite, onOpenRecommender, children,
}: LandingPageProps) {
  const [creating, setCreating] = useState(false);
  const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  });

  return (
    <div className="home-page h-dvh overflow-y-scroll overflow-x-hidden">
      <a href="#main-content" className="sr-only focus:not-sr-only">Skip to main content</a>
      <LandingHeader {...{isDark, onToggleTheme, onOpenAuth, onOpenSignUp, onOpenHistory, onSignOut, onNavigate}}
        onGoHome={() => goTo('top')} onSection={goTo}/>
      <main id="main-content">
        <section id="top" className="hero">
          <div className="home-width hero-grid">
            <div className="hero-intro">
              <h1>Design systems.<br/><em>Test their limits.</em></h1>
              <p>Turn a prompt or GitHub repo into an interactive architecture. Simulate traffic and find bottlenecks before you deploy.</p>
              <div className="hero-actions">
                <button className="action primary" onClick={() => setCreating(true)}>Start designing <ArrowRight size={18}/></button>
                <button className="action secondary" onClick={onSelectUseRepository}><Github size={18}/> Import repository</button>
              </div>
              <button className="demo-link" onClick={onSelectTestSite}><CirclePlay size={19}/> Try a sample project</button>
            </div>
            <TrafficPlayground/>
          </div>
        </section>
        <WorkflowSteps {...{isDark, onStartProject, onStartBlankProject, onSelectTestSite, onSelectUseRepository, onOpenRecommender}}/>
        <LandingPricingSection {...{isDark, onOpenSignUp, onOpenAuth, onNavigate}}/>
        {children}
        <section className="home-width questions" id="faq">
          <h2>Frequently asked questions</h2>
          <div>{questions.map(([title, answer]) => (
            <details key={title}>
              <summary>{title}<Plus size={19}/></summary>
              <p>{answer}</p>
            </details>
          ))}</div>
        </section>
      </main>
      <Fotter brandName="GitToScale" isDark={isDark} onNavigate={onNavigate}/>
      <FloatingFeedbackButton className="home-feedback"/>
      {creating && <React.Suspense fallback={null}>
        <StartProjectModal isOpen onClose={() => setCreating(false)} isDark={isDark}
          onSubmitPrompt={prompt => onStartProject?.(prompt)} onStartBlankProject={onStartBlankProject}
          onOpenImportRepo={onSelectUseRepository}/>
      </React.Suspense>}
    </div>
  );
}

export default LandingPage;
