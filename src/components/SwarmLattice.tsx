/**
 * The swarm lattice — the desk and its agents: a hub with orbital rings,
 * two cluster sub-hubs, curved links, a slow radar sweep, and packets
 * riding the mesh. Colors follow the INSTANCE_* theme vars; animation is
 * pure CSS (globals.css), so prefers-reduced-motion stills it for free.
 */
export default function SwarmLattice() {
  return (
    <svg className="lattice" viewBox="0 0 420 316" aria-hidden="true">
      <defs>
        <radialGradient id="swarm-halo">
          <stop offset="0%" style={{ stopColor: "var(--accent)", stopOpacity: 0.18 }} />
          <stop offset="45%" style={{ stopColor: "var(--accent)", stopOpacity: 0.08 }} />
          <stop offset="100%" style={{ stopColor: "var(--accent)", stopOpacity: 0 }} />
        </radialGradient>
        <radialGradient id="swarm-halo-b">
          <stop offset="0%" style={{ stopColor: "var(--accent-2)", stopOpacity: 0.2 }} />
          <stop offset="45%" style={{ stopColor: "var(--accent-2)", stopOpacity: 0.09 }} />
          <stop offset="100%" style={{ stopColor: "var(--accent-2)", stopOpacity: 0 }} />
        </radialGradient>
      </defs>

      {/* orbital rings + radar sweep */}
      <circle className="ring" cx="210" cy="158" r="78" />
      <circle className="ring" cx="210" cy="158" r="126" />
      <path className="sweep" d="M319 95 A126 126 0 0 1 307 239" />

      {/* mesh links */}
      <g>
        <path d="M210 158 Q168 130 126 102" />
        <path d="M210 158 Q252 186 296 214" />
        <path d="M126 102 Q108 90 88 76" />
        <path d="M126 102 Q140 84 146 66" />
        <path d="M126 102 Q114 118 100 130" />
        <path d="M296 214 Q310 202 322 186" />
        <path d="M296 214 Q326 228 352 242" />
        <path d="M296 214 Q282 238 262 258" />
        <path d="M210 158 Q171 158 132 158" />
        <path d="M210 158 Q210 119 210 80" />
        <path d="M210 158 Q249 158 288 158" />
        <path d="M210 158 Q210 197 210 236" />
        <path d="M210 80 Q164 72 121 69" />
        <path d="M210 80 Q210 56 210 32" />
        <path d="M288 158 Q312 158 336 158" />
        <path d="M210 236 Q254 240 299 247" />
        <path d="M210 236 Q210 260 210 284" />
        <path d="M132 158 Q108 158 84 158" />
      </g>

      {/* packets riding the mesh */}
      <g>
        <path className="packet" d="M210 158 Q252 186 296 214" />
        <path className="packet b" d="M210 158 Q168 130 126 102" />
        <path className="packet c" d="M288 158 Q312 158 336 158" />
      </g>

      {/* glow halos around hubs */}
      <circle cx="210" cy="158" r="21" fill="url(#swarm-halo)" />
      <circle cx="126" cy="102" r="14" fill="url(#swarm-halo-b)" />
      <circle cx="296" cy="214" r="14" fill="url(#swarm-halo-b)" />

      {/* agents: ring nodes + cluster nodes */}
      <g>
        <circle cx="210" cy="158" r="7" className="node-a" />
        <circle cx="126" cy="102" r="5" className="node-b" />
        <circle cx="296" cy="214" r="5" className="node-b" />
        <circle cx="84" cy="158" r="3.5" className="node" />
        <circle cx="210" cy="32" r="3" className="node" />
        <circle cx="336" cy="158" r="4" className="node node-a pulse-node" />
        <circle cx="210" cy="284" r="3.5" className="node" />
        <circle cx="121" cy="69" r="3" className="node node-b" />
        <circle cx="299" cy="247" r="3" className="node" />
        <circle cx="132" cy="158" r="3" className="node" />
        <circle
          cx="210"
          cy="80"
          r="3.5"
          className="node node-b pulse-node"
          style={{ animationDelay: "-1.2s" }}
        />
        <circle cx="288" cy="158" r="3" className="node" />
        <circle cx="210" cy="236" r="3" className="node" />
        <circle cx="100" cy="130" r="2.5" className="node" />
        <circle cx="146" cy="66" r="2.5" className="node" />
        <circle
          cx="88"
          cy="76"
          r="3"
          className="node node-a pulse-node"
          style={{ animationDelay: "-0.6s" }}
        />
        <circle cx="322" cy="186" r="2.5" className="node" />
        <circle cx="352" cy="242" r="2.5" className="node" />
        <circle
          cx="262"
          cy="258"
          r="3"
          className="node node-a pulse-node"
          style={{ animationDelay: "-2s" }}
        />
      </g>
    </svg>
  );
}
