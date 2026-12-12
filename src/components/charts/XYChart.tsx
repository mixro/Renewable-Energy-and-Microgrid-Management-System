import { CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CHART } from '@/utils/colors';
import { fmt } from '@/utils/format';

interface XYChartProps {
  data: { x: number; y: number }[];
  color: string;
  xLabel: string;
  yLabel: string;
  xUnit?: string;
  yUnit?: string;
  points?: { x: number; y: number; label: string; color?: string }[];
  height?: number;
  yDigits?: number;
  xDigits?: number;
  yDomain?: [number, number];
}

/** Characteristic-curve chart (power curve, efficiency curve) with live operating points. */
export function XYChart({ data, color, xLabel, yLabel, xUnit = '', yUnit = '', points = [], height = 240, yDigits = 0, xDigits = 0, yDomain }: XYChartProps) {
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 10, right: 16, bottom: 18, left: 0 }}>
          <CartesianGrid stroke={CHART.grid} vertical={false} />
          <XAxis
            dataKey="x"
            type="number"
            domain={['dataMin', 'dataMax']}
            stroke={CHART.axis}
            tick={{ fill: CHART.text, fontSize: 11 }}
            tickLine={false}
            tickFormatter={(v: number) => fmt(v, xDigits)}
            label={{ value: xLabel, position: 'insideBottom', offset: -10, fill: CHART.text, fontSize: 11 }}
          />
          <YAxis
            stroke={CHART.axis}
            tick={{ fill: CHART.text, fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={52}
            domain={yDomain ?? ['auto', 'auto']}
            tickFormatter={(v: number) => fmt(v, yDigits)}
            label={{ value: yLabel, angle: -90, position: 'insideLeft', offset: 12, fill: CHART.text, fontSize: 11 }}
          />
          <Tooltip
            isAnimationActive={false}
            cursor={{ stroke: 'var(--st-idle)', strokeDasharray: '3 3' }}
            content={({ active, payload, label }) =>
              active && payload?.length ? (
                <div className="tt">
                  <div className="tt-title">
                    {xLabel}: {fmt(Number(label), xDigits || 1)} {xUnit}
                  </div>
                  <div className="tt-row">
                    <span className="k">{yLabel}</span>
                    <span className="v">
                      {fmt(Number(payload[0].value), yDigits || 1)} {yUnit}
                    </span>
                  </div>
                </div>
              ) : null
            }
          />
          <Line dataKey="y" stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} type="monotone" />
          {points.map((p, i) => (
            <ReferenceDot
              key={p.label}
              x={p.x}
              y={p.y}
              r={6}
              fill={p.color ?? 'var(--text-primary)'}
              stroke="var(--surface-1)"
              strokeWidth={2}
              label={{ value: p.label, position: (['top', 'bottom', 'right'] as const)[i % 3], fill: CHART.text, fontSize: 10 }}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
