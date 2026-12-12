import { useMemo, useState } from 'react';
import { Activity, CodeXml, Network, Pause, Play, UsersRound, Zap } from 'lucide-react';
import { useReducedMotion } from 'framer-motion';
import { runSimulation } from '../../../backend/src/simulation/engine';
import type { ArchitectureNode, ComponentType } from '../../../backend/src/simulation/types';

function service(id: string, name: string, type: ComponentType, x: number, y: number,
  capacityPerSecond: number, baselineLatencyMs: number): ArchitectureNode {
  return {
    id, name, type, position: { x, y }, capacityPerSecond, workerCount: 1, enabled: true,
    config: { baselineLatencyMs, maxQueueSize: 2000, overflowPolicy: 'reject' },
  };
}

const nodes = [
  service('clients', 'Users', 'load_generator', 66, 228, 20000, 0),
  service('gateway', 'Load balancer', 'gateway', 222, 133, 12000, 4),
  service('api', 'API server', 'service', 367, 222, 8000, 14),
  service('cache', 'Cache', 'cache', 550, 112, 12000, 2),
  service('db', 'Database', 'database', 550, 332, 2200, 19),
  service('queue', 'Queue', 'service', 184, 332, 3000, 6),
];

function route(source: string, target: string, requestsPerInput = 1) {
  return { id: source + target, source, target, requestsPerInput, enabled: true };
}

const edges = [
  route('clients', 'gateway'), route('gateway', 'api'), route('api', 'cache'),
  route('api', 'db', 0.4), route('api', 'queue', 0.25),
];

function Materials() {
  return (
    <defs>
      <linearGradient id="pearl" x2="0.6" y2="1">
        <stop stopColor="#fff"/><stop offset="1" stopColor="#f3f5ff"/>
      </linearGradient>
      <linearGradient id="porcelain">
        <stop stopColor="#c7d0ef"/><stop offset=".44" stopColor="#e4e9ff"/>
        <stop offset=".51" stopColor="#c4d1f5"/><stop offset=".92" stopColor="#a2b1df"/><stop offset="1" stopColor="#bbc7eb"/>
      </linearGradient>
      <linearGradient id="indigo" x1="0" y1="0" x2=".82" y2="1">
        <stop stopColor="#939aff"/><stop offset=".54" stopColor="#6565ff"/><stop offset="1" stopColor="#4235e4"/>
      </linearGradient>
      <linearGradient id="cobalt">
        <stop stopColor="#5250fa"/><stop offset=".44" stopColor="#5850f6"/>
        <stop offset=".52" stopColor="#372acb"/><stop offset=".95" stopColor="#21199c"/><stop offset="1" stopColor="#3526c4"/>
      </linearGradient>
      <linearGradient id="steel">
        <stop stopColor="#7683ff"/><stop offset=".33" stopColor="#b4c0ff"/>
        <stop offset=".64" stopColor="#5969ec"/><stop offset="1" stopColor="#3841b8"/>
      </linearGradient>
      <path id="tile" d="M-53 -7 -12 -31 Q0 -38 12 -31 L53 -7 Q65 0 53 7 L12 31 Q0 38 -12 31 L-53 7 Q-65 0 -53 -7Z"/>
      <path id="rim" d="M-59 0V14 Q-59 18 -53 21 L-12 45 Q0 52 12 45 L53 21 Q59 18 59 14 V0Z"/>
      <g id="base-tile">
        <use href="#rim" fill="url(#porcelain)" stroke="#a7b5dc"/>
        <use href="#tile" fill="url(#pearl)" stroke="#c6cfee"/>
        <use href="#tile" transform="scale(.96)" fill="none" stroke="white" strokeWidth="1.7"/>
        <path d="M-46 16l9 5" stroke="#8495cd" strokeWidth="3" strokeLinecap="round"/>
        <circle cx="-30" cy="25.5" r="2" fill="#5166ed"/>
      </g>
      <g id="rack">
        <use href="#rim" fill="url(#cobalt)" stroke="#3e36cb"/>
        <use href="#tile" fill="url(#indigo)" stroke="#b2beff" strokeWidth="1.25"/>
        <path d="M-46 16l13 7.5" stroke="#b0faff" strokeWidth="3" strokeLinecap="round"/>
        <path d="M33 23l11 -6.3" stroke="#21159f" strokeWidth="3" strokeLinecap="round"/>
        <circle cx="-26" cy="27.5" r="1.6" fill="white"/>
      </g>
    </defs>
  );
}

function Hardware({ id }: { id: string }) {
  if (id === 'api') return (
    <g transform="translate(0,-26) scale(1.28)">
      <use href="#rack"/><use href="#rack" y="-18"/><use href="#rack" y="-36"/>
      <CodeXml x="-23" y="-23" size={46} color="white" strokeWidth={2.6} transform="translate(0,-36) scale(1,.7)"/>
    </g>
  );
  return (
    <g transform="translate(0,-18)">
      <use href="#base-tile"/>
      {id === 'clients' && <UsersRound x="-21" y="-23" size={42} strokeWidth={2.35} color="#4655cd"/>}
      {id === 'gateway' && <Network x="-20" y="-21" size={40} color="#554aea" strokeWidth={2.3}/>}
      {id === 'db' && [0,-17,-34].map(y => (
        <g key={y} transform={`translate(0,${y})`}>
          <path d="M-32 -16 v15 a32 15 0 0 0 64 0 v-15Z" fill="url(#steel)" stroke="#dee4ff" strokeWidth="1.5"/>
          <ellipse cy="-16" rx="32" ry="15" fill="#ced7ff" stroke="#f6f8ff" strokeWidth="2"/>
          <ellipse cy="-16" rx="25" ry="11" fill="#b0bfff"/>
          <circle cx="19" cy="3" r="1.6" fill="white"/>
        </g>
      ))}
      {id === 'cache' && [0,-12,-24].map(y => (
        <g key={y} transform={`translate(0,${y}) scale(.65)`}>
          <use href="#rim" fill="#c1384e"/><use href="#tile" fill="#ff696d" stroke="#fff" strokeWidth="2"/>
          <Zap x="-20" y="-19" size={40} fill="white" color="white" transform="scale(1 .8)"/>
        </g>
      ))}
      {id === 'queue' && [-1,0,1].map(i => (
        <g key={i} transform={`translate(${i * 19},${i * 11 - 10})`}>
          <path d="M-16 0 9 -15 16 -11 16 9 -9 24 -16 20Z" fill="#f59b35" stroke="#fff" strokeWidth="2"/>
          <path d="M-9 4 16 -11V9L-9 24Z" fill="#ee8516"/>
          <path d="M-16 0 9 -15 16 -11 -9 4Z" fill="#ffcb79"/>
        </g>
      ))}
    </g>
  );
}

const stateNames = { normal: 'Healthy', warning: 'High load', overloaded: 'Overloaded', disabled: 'Disabled' };

export function TrafficPlayground() {
  const [traffic, setTraffic] = useState(3500);
  const reducedMotion = useReducedMotion();
  const [paused, setPaused] = useState<boolean>();
  const [selected, setSelected] = useState('');
  const stop = paused ?? !!reducedMotion;
  const { nodeResults, bottlenecks } = useMemo(() => runSimulation({
    nodes, edges, incomingTrafficRate: traffic, durationSeconds: 60,
  }), [traffic]);
  const focus = nodeResults[selected];
  const state = focus ?? nodeResults[bottlenecks[0]?.nodeId] ?? nodeResults.api;
  const latency = focus?.estimatedLatencyMs ?? nodeResults.gateway.estimatedLatencyMs +
    nodeResults.api.estimatedLatencyMs + Math.max(...['cache','queue','db'].map(id => nodeResults[id].estimatedLatencyMs));

  return (
    <section className="playground" aria-label="Interactive traffic simulation">
      <div className="topology">
        <svg viewBox="0 0 620 418" aria-hidden="true">
          <Materials/>
          {edges.map(({ id, source, target }) => {
            const start = nodes.find(n => n.id === source)!.position;
            const end = nodes.find(n => n.id === target)!.position;
            const path = `M${start.x} ${start.y}L${end.x} ${end.y}`;
            return (
              <g key={id} className={`route ${nodeResults[target].status}`}>
                <path d={path} stroke="currentColor" strokeWidth="8" opacity=".1"/>
                <path d={path} stroke="currentColor" strokeWidth="2.4"/>
                {[0, 1].map(i => (
                  <circle key={i} r="4.6" stroke="white" strokeWidth="1.6" fill="currentColor"
                    style={{ offsetPath: `path('${path}')`, animationDuration: `${3.5 - traffic / 4000}s`,
                      animationPlayState: stop ? 'paused' : 'running', offsetDistance: i ? '65%' : '35%' }}/>
                ))}
              </g>
            );
          })}
          {nodes.map(({ id, position: { x, y } }) => (
            <g key={id} transform={`translate(${x},${y})`} className="hardware">
              <Hardware id={id}/>
            </g>
          ))}
        </svg>
        {nodes.map(({ id, name, position }) => (
          <button key={id} className={`node-label ${nodeResults[id].status}`}
            style={{ left: position.x / 620 * 100 + '%', top: (position.y + (id === 'api' ? 57 : 47)) / 418 * 100 + '%' }}
            onClick={() => setSelected(selected === id ? '' : id)} aria-pressed={selected === id}
            aria-label={`${name}, ${stateNames[nodeResults[id].status]}, inspect latency`}>
            <i/>{name}
          </button>
        ))}
      </div>
      <div className="traffic-console">
        <button className="pause-flow" onClick={() => setPaused(!stop)}
          aria-label={stop ? 'Play traffic animation' : 'Pause traffic animation'}>
          {stop ? <Play size={15} fill="currentColor"/> : <Pause size={15} fill="currentColor"/>}
        </button>
        <label className="traffic-slider">
          <span><Activity size={15}/>Traffic <strong>{traffic.toLocaleString('en-US')} <small>req/s</small></strong></span>
          <input type="range" min="100" max="10000" step="100" value={traffic}
            aria-label="Incoming requests per second" onChange={e => setTraffic(+e.target.value)}
            style={{ backgroundSize: (traffic - 100) / 99 + '% 5px' }}/>
        </label>
        <div className="readout" aria-live="polite">
          <span>Latency<strong>{latency} ms</strong></span>
          <span>{focus?.name ?? (bottlenecks.length ? state.name : 'Status')}
            <strong className={state.status}><i/>{stateNames[state.status]}</strong>
          </span>
        </div>
      </div>
    </section>
  );
}
