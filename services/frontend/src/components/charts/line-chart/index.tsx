import { useId, useMemo, useState, useRef } from 'react';

export type ChartTone = 'primary' | 'secondary' | 'accent' | 'info' | 'error';

export interface LineChartSeries {
  key: string;
  label: string;
  color?: ChartTone;
}

export interface LineChartProps {
  data: Array<Record<string, string | number>>;
  xKey: string;
  series: LineChartSeries[];
  height?: number;
  area?: boolean;
  valueFormatter?: (value: number) => string;
  emptyMessage?: string;
}

const DEFAULT_TONES: ChartTone[] = ['primary', 'secondary', 'accent', 'info', 'error'];

const TONE_VAR: Record<ChartTone, string> = {
  primary: 'var(--color-primary)',
  secondary: 'var(--color-secondary)',
  accent: 'var(--color-accent)',
  info: 'var(--color-info)',
  error: 'var(--color-error)',
};

const PADDING = { top: 16, right: 16, bottom: 28, left: 48 };
const Y_TICKS = 4;
const VIEWBOX_WIDTH = 640;

export default function LineChart({
  data,
  xKey,
  series,
  height = 240,
  area = true,
  valueFormatter = (value) => String(value),
  emptyMessage = 'Sem dados para o período selecionado.',
}: LineChartProps) {
  const gradientId = useId();
  // Referência para o container principal para calcular a posição do mouse
  const containerRef = useRef<HTMLDivElement>(null);
  
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  // Novo estado para guardar as coordenadas X e Y do mouse
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  const innerWidth = VIEWBOX_WIDTH - PADDING.left - PADDING.right;
  const innerHeight = height - PADDING.top - PADDING.bottom;

  const resolvedSeries = useMemo(
    () =>
      series.map((s, i) => ({
        ...s,
        color: s.color ?? DEFAULT_TONES[i % DEFAULT_TONES.length],
      })),
    [series],
  );

  const { min, max } = useMemo(() => {
    const values = data.flatMap((d) => resolvedSeries.map((s) => Number(d[s.key]) || 0));
    const lo = Math.min(0, ...values);
    const hi = Math.max(0, ...values);
    return hi === lo ? { min: lo - 1, max: hi + 1 } : { min: lo, max: hi };
  }, [data, resolvedSeries]);

  if (data.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-dashed border-base-300 bg-base-200/50 text-sm text-base-content/50"
        style={{ height }}
      >
        {emptyMessage}
      </div>
    );
  }

  const xStep = data.length > 1 ? innerWidth / (data.length - 1) : 0;
  const xScale = (index: number) => PADDING.left + index * xStep;
  const yScale = (value: number) =>
    PADDING.top + innerHeight - ((value - min) / (max - min)) * innerHeight;

  const linePath = (key: string) =>
    data
      .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i)} ${yScale(Number(d[key]) || 0)}`)
      .join(' ');

  const areaPath = (key: string) =>
    `${linePath(key)} L ${xScale(data.length - 1)} ${yScale(0)} L ${xScale(0)} ${yScale(0)} Z`;

  const yTicks = Array.from({ length: Y_TICKS + 1 }, (_, i) => min + ((max - min) * i) / Y_TICKS);

  // Função para capturar o movimento do mouse e atualizar a posição do tooltip
  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setMousePos({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
    }
  };

  return(
    <div ref={containerRef} className="relative flex flex-col gap-3">
      <svg
        viewBox={`0 0 ${VIEWBOX_WIDTH} ${height}`}
        width="100%"
        height={height}
        className="overflow-visible"
        onMouseLeave={() => setActiveIndex(null)}
        onMouseMove={handleMouseMove} // Captura o mouse
      >
        <defs>
          <clipPath id={gradientId}>
            <rect x={PADDING.left} y={0} width={innerWidth} height={height} />
          </clipPath>
        </defs>

        {yTicks.map((tick) => (
          <g key={tick}>
            <line
              x1={PADDING.left}
              x2={VIEWBOX_WIDTH - PADDING.right}
              y1={yScale(tick)}
              y2={yScale(tick)}
              stroke="var(--color-base-300)"
              strokeDasharray="4 4"
            />
            <text
              x={PADDING.left - 8}
              y={yScale(tick)}
              textAnchor="end"
              dominantBaseline="middle"
              className="fill-base-content/50 text-[10px]"
            >
              {valueFormatter(Math.round(tick))}
            </text>
          </g>
        ))}

        <g clipPath={`url(#${gradientId})`}>
          {resolvedSeries.map((s) => (
            <g key={s.key}>
              {area && (
                <path d={areaPath(s.key)} fill={TONE_VAR[s.color]} opacity={0.12} stroke="none" />
              )}
              <path d={linePath(s.key)} fill="none" stroke={TONE_VAR[s.color]} strokeWidth={2} />
              {data.map((d, i) => (
                <circle
                  key={i}
                  cx={xScale(i)}
                  cy={yScale(Number(d[s.key]) || 0)}
                  r={activeIndex === i ? 4 : 3}
                  fill={TONE_VAR[s.color]}
                  className="transition-all duration-200" // Pequena animação no raio do círculo
                />
              ))}
            </g>
          ))}
        </g>

        {data.map((d, i) => (
          <text
            key={i}
            x={xScale(i)}
            y={height - PADDING.bottom + 16}
            textAnchor="middle"
            className="fill-base-content/50 text-[10px]"
          >
            {String(d[xKey])}
          </text>
        ))}

        {/* Faixas invisíveis para detectar hover por ponto */}
        {data.map((_, i) => (
          <rect
            key={i}
            x={xScale(i) - (xStep || innerWidth) / 2}
            y={PADDING.top}
            width={xStep || innerWidth}
            height={innerHeight}
            fill="transparent"
            onMouseEnter={() => setActiveIndex(i)}
          />
        ))}
      </svg>

      {/* TOOLTIP FLUTUANTE (Em vez de empurrar a legenda pra baixo) */}
      {activeIndex !== null && (
        <div 
          className="pointer-events-none absolute z-50 rounded-md border border-base-300 bg-base-100 px-3 py-2 text-xs shadow-lg transition-transform duration-75"
          style={{
            // Posiciona à direita (+15px de margem do cursor) e centralizado verticalmente no mouse
            left: mousePos.x + 15,
            top: mousePos.y - 30,
          }}
        >
          <div className="mb-1 font-medium text-base-content/70">
            {String(data[activeIndex][xKey])}
          </div>
          <div className="flex flex-col gap-0.5">
            {resolvedSeries.map((s) => (
              <div key={s.key} className="flex items-center gap-2">
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: TONE_VAR[s.color] }}
                />
                <span className="text-base-content/70">{s.label}:</span>
                <span className="font-medium">
                  {valueFormatter(Number(data[activeIndex][s.key]) || 0)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* LEGENDA (Continua estática em baixo, sem "pular" quando o card aparece) */}
      {resolvedSeries.length > 1 && (
        <div className="flex flex-wrap gap-4 mt-2">
          {resolvedSeries.map((s) => (
            <div key={s.key} className="flex items-center gap-2 text-xs text-base-content/70">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: TONE_VAR[s.color] }}
              />
              {s.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}