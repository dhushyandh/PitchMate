import { Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import type { CareerSummaryV3 } from '../../../shared/scoring-engine/career-v3';
import { useTheme } from '../lib/theme';
import { Body, Card, Heading } from './ui';

export function CareerCharts({ summary }: { summary: CareerSummaryV3 }) {
  const { palette, isDark } = useTheme();
  const barColor = palette.accent;
  const lineColor = isDark ? '#C89BF2' : '#6A38AE';
  const wicketColor = isDark ? '#F6A4B7' : '#C2335A';
  const econColor = isDark ? '#7DD3C0' : '#0D7D6E';

  const runsSeries = summary.runProgression.slice(-10);
  const wktSeries = summary.wicketProgression.slice(-10);
  const econSeries = summary.economyTrend.slice(-10);

  return (
    <View style={{ gap: 12 }}>
      {/* Boundary Breakdown */}
      {summary.runs > 0 && (
        <Card style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Heading>Boundary percentage</Heading>
            <Text style={{ fontSize: 13, fontWeight: '800', color: palette.accent }}>
              {summary.boundaryPct !== null ? `${summary.boundaryPct}%` : '—'}
            </Text>
          </View>
          <View style={{ height: 14, flexDirection: 'row', borderRadius: 8, overflow: 'hidden', backgroundColor: palette.divider }}>
            {summary.fours > 0 && <View style={{ flex: summary.fours * 4, backgroundColor: barColor }} />}
            {summary.sixes > 0 && <View style={{ flex: summary.sixes * 6, backgroundColor: wicketColor }} />}
            {summary.runs - summary.boundaryRuns > 0 && (
              <View style={{ flex: summary.runs - summary.boundaryRuns, backgroundColor: palette.chipBg }} />
            )}
          </View>
          <Body muted>
            4s: {summary.fours * 4} runs ({summary.fours}) · 6s: {summary.sixes * 6} runs ({summary.sixes}) · Running: {summary.runs - summary.boundaryRuns}
          </Body>
        </Card>
      )}

      {/* Recent Form (Runs per innings) */}
      {runsSeries.length > 0 && (
        <Card style={{ gap: 8 }}>
          <Heading>Recent form (runs)</Heading>
          <MiniBarChart
            values={runsSeries.map((r) => r.runs)}
            labels={runsSeries.map((r) => r.label)}
            color={barColor}
            subColor={palette.sub}
            inkColor={palette.ink}
          />
        </Card>
      )}

      {/* Run Progression (Cumulative line chart) */}
      {runsSeries.length > 1 && (
        <Card style={{ gap: 8 }}>
          <Heading>Run progression</Heading>
          <MiniLineChart
            values={runsSeries.map((r) => r.cumulative)}
            stroke={lineColor}
            grid={palette.divider}
            inkColor={palette.ink}
          />
        </Card>
      )}

      {/* Wicket Progression */}
      {wktSeries.length > 0 && (
        <Card style={{ gap: 8 }}>
          <Heading>Wickets per spell</Heading>
          <MiniBarChart
            values={wktSeries.map((w) => w.wickets)}
            labels={wktSeries.map((w) => w.label)}
            color={wicketColor}
            subColor={palette.sub}
            inkColor={palette.ink}
          />
        </Card>
      )}

      {/* Bowling Economy Trend */}
      {econSeries.length > 0 && (
        <Card style={{ gap: 8 }}>
          <Heading>Bowling economy trend</Heading>
          <MiniBarChart
            values={econSeries.map((e) => e.economy)}
            labels={econSeries.map((e) => e.label)}
            color={econColor}
            subColor={palette.sub}
            inkColor={palette.ink}
            formatVal={(v) => v.toFixed(1)}
          />
        </Card>
      )}
    </View>
  );
}

function MiniBarChart({
  values,
  labels,
  color,
  subColor,
  inkColor,
  formatVal = String,
}: {
  values: number[];
  labels: string[];
  color: string;
  subColor: string;
  inkColor: string;
  formatVal?: (v: number) => string;
}) {
  const w = 300;
  const h = 110;
  const max = Math.max(1, ...values);
  const gap = 8;
  const barW = Math.max(12, (w - gap * (values.length - 1)) / values.length);

  return (
    <View style={{ gap: 4 }}>
      <Svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`}>
        {values.map((v, i) => {
          const bh = Math.max(4, (v / max) * (h - 24));
          const x = i * (barW + gap);
          const y = h - bh - 4;
          return <Rect key={i} x={x} y={y} width={barW} height={bh} rx={5} fill={color} opacity={v === 0 ? 0.3 : 1} />;
        })}
      </Svg>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {values.map((v, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center' }}>
            <Text style={{ fontSize: 10.5, fontWeight: '800', color: inkColor }}>{formatVal(v)}</Text>
            <Text style={{ fontSize: 9.5, color: subColor }} numberOfLines={1}>
              {labels[i]}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function MiniLineChart({
  values,
  stroke,
  grid,
  inkColor,
}: {
  values: number[];
  stroke: string;
  grid: string;
  inkColor: string;
}) {
  const w = 300;
  const h = 110;
  const pad = 12;
  const max = Math.max(1, ...values);
  const stepX = values.length > 1 ? (w - pad * 2) / (values.length - 1) : 0;

  const pts = values.map((v, i) => ({
    x: pad + i * stepX,
    y: h - pad - (v / max) * (h - pad * 2),
  }));
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  return (
    <View style={{ gap: 4 }}>
      <Svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`}>
        <Line x1={pad} y1={h - pad} x2={w - pad} y2={h - pad} stroke={grid} strokeWidth={1} />
        <Line x1={pad} y1={h / 2} x2={w - pad} y2={h / 2} stroke={grid} strokeWidth={1} strokeDasharray="4 4" />
        <Path d={d} stroke={stroke} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        {pts.map((p, i) => (
          <Circle key={i} cx={p.x} cy={p.y} r={4} fill={stroke} />
        ))}
      </Svg>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: 10.5, color: inkColor, fontWeight: '700' }}>Start: {values[0]}</Text>
        <Text style={{ fontSize: 10.5, color: stroke, fontWeight: '800' }}>Total: {values.at(-1)}</Text>
      </View>
    </View>
  );
}
