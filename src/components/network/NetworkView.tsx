import { OnScreen } from '@/components/ui/OnScreen';
import { ArrowLeft, ArrowRight, ExternalLink, Minus, Plus, Route, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Segmented } from '@/components/ui/Controls';
import { useSim } from '@/state/SimulationContext';
import { SOURCE_COLORS } from '@/utils/colors';
import { PowerNetwork, VOLTAGE_COLORS, type ColorMode, type Measure } from './PowerNetwork';
import { TOUR, describePart, type PartId } from './parts';

const PANEL_W = 316;

const KEYS: Record<ColorMode, { c: string; l: string }[]> = {
  source: [
    { c: SOURCE_COLORS.grid, l: 'Utility' },
    { c: SOURCE_COLORS.pv, l: 'Solar' },
    { c: SOURCE_COLORS.wind, l: 'Wind' },
    { c: SOURCE_COLORS.battery, l: 'Battery' },
    { c: SOURCE_COLORS.diesel, l: 'Diesel' },
    { c: SOURCE_COLORS.load, l: 'Consumers' },
  ],
  voltage: [
    { c: VOLTAGE_COLORS.v33, l: '33 kV' },
    { c: VOLTAGE_COLORS.v11, l: '11 kV' },
    { c: VOLTAGE_COLORS.v04, l: '415 V AC' },
    { c: VOLTAGE_COLORS.dc, l: 'DC' },
  ],
};

/** On phones the explanation sits under the diagram instead of floating over it. */
function useNarrow() {
  const q = '(max-width: 760px)';
  const [narrow, setNarrow] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setNarrow(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return narrow;
}

/** The network diagram with its toolbar, legend, explanation panel and guided tour. */
export function NetworkView({ part, onPart }: { part?: PartId | null; onPart?: (id: PartId | null) => void }) {
  const { state: s, update } = useSim();
  const [own, setOwn] = useState<PartId | null>(null);
  const selected = part === undefined ? own : part;
  const select = (id: PartId | null) => (onPart ? onPart(id) : setOwn(id));
  const [colorBy, setColorBy] = useState<ColorMode>('source');
  const [measure, setMeasure] = useState<Measure>('power');
  const [zoom, setZoom] = useState(1);
  const [tour, setTour] = useState(-1);
  const stage = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const narrow = useNarrow();
  const info = selected ? describePart(selected, s) : null;

  useLayoutEffect(() => {
    if (!selected || !stage.current) return setPos(null);
    const place = () => {
      const box = stage.current!.getBoundingClientRect();
      const el = stage.current!.querySelector(`[data-part="${selected}"]`);
      if (!el) return;
      const r = el.getBoundingClientRect();
      // busbars are wide: anchor the panel to their middle instead of their edge
      const wide = r.width > 400;
      const right = wide ? r.left + r.width / 2 - box.left : r.right - box.left + 12;
      const left = right + PANEL_W > box.width ? (wide ? right - PANEL_W : r.left - box.left - PANEL_W - 12) : right;
      setPos({ left: Math.max(6, left), top: Math.max(6, wide ? r.bottom - box.top + 10 : Math.min(r.top - box.top, box.height - 350)) });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [selected, zoom]);

  // bring the selected part into view when the diagram is wider than the screen
  useEffect(() => {
    if (!selected) return;
    const sc = scroller.current;
    const el = sc?.querySelector(`[data-part="${selected}"]`);
    if (!sc || !el || sc.scrollWidth <= sc.clientWidth) return;
    const r = el.getBoundingClientRect();
    const b = sc.getBoundingClientRect();
    sc.scrollBy({ left: r.left + r.width / 2 - (b.left + b.width / 2), behavior: 'smooth' });
  }, [selected, zoom]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && (setTour(-1), select(null));
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  });

  const step = (i: number) => {
    if (i < 0 || i >= TOUR.length) {
      setTour(-1);
      select(null);
    } else {
      setTour(i);
      select(TOUR[i]);
    }
  };

  const panel = info && (
    <aside className="nw-panel" style={narrow || !pos ? undefined : { left: pos.left, top: pos.top, width: PANEL_W }} aria-live="polite">
      <button className="nw-close" aria-label="Close" onClick={() => step(-1)}>
        <X size={15} />
      </button>
      <div className="nw-kind">{info.kind}</div>
      <h4>{info.title}</h4>
      <p>{info.what}</p>
      <p className="nw-now">
        <strong>Now:</strong> {info.now}
      </p>
      <dl className="kv">
        {info.rows.map(([k, v]) => (
          <div key={k} style={{ display: 'contents' }}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {tour >= 0 ? (
        <div className="row between">
          <button className="btn sm" disabled={tour === 0} onClick={() => step(tour - 1)}>
            <ArrowLeft size={13} /> Back
          </button>
          <span className="xs muted">
            {tour + 1} of {TOUR.length}
          </span>
          <button className="btn sm primary" onClick={() => step(tour + 1)}>
            {tour === TOUR.length - 1 ? 'Finish' : 'Next'} <ArrowRight size={13} />
          </button>
        </div>
      ) : (
        <div className="row wrap">
          {info.op && (
            <button className={`btn sm ${info.op.danger ? 'danger' : 'success'}`} onClick={() => update(info.op!.apply)}>
              {info.op.label}
            </button>
          )}
          {info.page && (
            <Link className="btn sm ghost" to={info.page}>
              Details <ExternalLink size={12} />
            </Link>
          )}
        </div>
      )}
    </aside>
  );

  return (
    <div className="nw-view">
      <div className="nw-tools">
        <span className="row">
          <span className="xs muted">Colour by</span>
          <Segmented options={['source', 'voltage'] as const} value={colorBy} onChange={setColorBy} />
        </span>
        <span className="row">
          <span className="xs muted">Show</span>
          <Segmented options={['power', 'current'] as const} value={measure} onChange={setMeasure} />
        </span>
        <span className="row">
          <button className="btn icon sm" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z - 0.25))}>
            <Minus size={14} />
          </button>
          <span className="mono xs" style={{ width: 38, textAlign: 'center' }}>
            {Math.round(zoom * 100)}%
          </span>
          <button className="btn icon sm" aria-label="Zoom in" disabled={zoom >= 2} onClick={() => setZoom((z) => Math.min(2, z + 0.25))}>
            <Plus size={14} />
          </button>
        </span>
        <button className="btn sm primary" onClick={() => step(0)}>
          <Route size={14} /> Guided tour
        </button>
      </div>
      <p className="swipe-hint">Swipe sideways to see the whole diagram</p>
      <div className="nw-scroll" ref={scroller}>
        <div className="nw-stage" ref={stage} style={{ width: `${zoom * 100}%`, ['--nw-zoom' as string]: zoom }}>
          <OnScreen>
            <PowerNetwork
              s={s}
              colorBy={colorBy}
              measure={measure}
              selected={selected}
              onSelect={(id) => {
                setTour(-1);
                select(id === selected ? null : id);
              }}
            />
          </OnScreen>
          {!narrow && pos && panel}
        </div>
      </div>
      {narrow && panel}
      <div className="nw-legend">
        {KEYS[colorBy].map((k) => (
          <span key={k.l}>
            <i style={{ background: k.c }} />
            {k.l}
          </span>
        ))}
        <span>
          <i className="dead" />
          No voltage
        </span>
        <span className="muted">Moving marks show the direction of the power. They move faster when more power flows. Click any part to learn about it.</span>
      </div>
    </div>
  );
}
