import React, { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  AlertTriangle,
  CheckCircle2,
  OctagonAlert,
  TrendingUp,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import type { SprayStatus, WeatherDailyPoint } from '../types';

interface WeatherTrendChartProps {
  daily: WeatherDailyPoint[];
  locationName: string;
  loading: boolean;
  error?: string;
}

type TrendMetricMode = 'temp_rain' | 'wind_humidity';

function getSprayMeta(status: SprayStatus) {
  switch (status) {
    case 'favorable':
      return { label: 'Favorable', colorClass: 'text-[#1B5E3A] dark:text-[#4ADE80]', Icon: CheckCircle2 };
    case 'caution':
      return { label: 'Use Caution', colorClass: 'text-[#B45309] dark:text-[#FBBF24]', Icon: AlertTriangle };
    case 'avoid':
      return { label: 'Avoid Spraying', colorClass: 'text-[#B91C1C] dark:text-[#F87171]', Icon: OctagonAlert };
  }
}

export const WeatherTrendChart: React.FC<WeatherTrendChartProps> = ({
  daily,
  locationName,
  loading,
  error,
}) => {
  const { tr } = useLanguage();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [metricMode, setMetricMode] = useState<TrendMetricMode>('temp_rain');
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [containerWidth, setContainerWidth] = useState<number>(460);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    setSelectedIndex(0);
  }, [locationName, daily.length]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const nextWidth = Math.floor(el.getBoundingClientRect().width);
      if (nextWidth > 0) {
        setContainerWidth(nextWidth);
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [loading, daily.length]);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || daily.length === 0 || containerWidth <= 0) return;

    const height = 256;
    const margin = { top: 20, right: 42, bottom: 34, left: 38 };
    const width = Math.max(containerWidth, 260);
    const innerWidth = Math.max(width - margin.left - margin.right, 120);
    const innerHeight = height - margin.top - margin.bottom;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();
    svg
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('width', width)
      .attr('height', height);

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const labels = daily.map((d, i) => (i === 0 ? 'Today' : d.dayName));
    const xBand = d3
      .scaleBand<string>()
      .domain(labels)
      .range([0, innerWidth])
      .padding(0.28);

    const xCenter = (i: number) =>
      (xBand(labels[i]) ?? 0) + xBand.bandwidth() / 2;

    const palette = {
      highlight: isDark ? '#1E2C23' : '#EEF2ED',
      grid: isDark ? '#26362C' : '#E4E6E0',
      labelPrimary: isDark ? '#F1F5F2' : '#18201B',
      labelMuted: isDark ? '#A5B5AA' : '#525E55',
      circleStroke: isDark ? '#131B16' : '#FFFFFF',
      green: isDark ? '#4ADE80' : '#1B5E3A',
      amber: isDark ? '#F59E0B' : '#B45309',
      cyan: isDark ? '#38BDF8' : '#0284C7',
      red: isDark ? '#F87171' : '#B91C1C',
    };

    // Crosshair background band for active selected day
    const safeIdx = Math.min(Math.max(selectedIndex, 0), daily.length - 1);
    g.append('rect')
      .attr('x', (xBand(labels[safeIdx]) ?? 0) - 4)
      .attr('y', 0)
      .attr('width', xBand.bandwidth() + 8)
      .attr('height', innerHeight)
      .attr('rx', 6)
      .attr('fill', palette.highlight)
      .attr('opacity', 0.85);

    if (metricMode === 'temp_rain') {
      const minVal = d3.min(daily, (d) => d.minTempC) ?? 10;
      const maxVal = d3.max(daily, (d) => d.maxTempC) ?? 35;
      const yTemp = d3
        .scaleLinear()
        .domain([Math.floor(minVal - 3), Math.ceil(maxVal + 3)])
        .nice()
        .range([innerHeight, 0]);

      const yRain = d3
        .scaleLinear()
        .domain([0, 100])
        .range([innerHeight, 0]);

      // Horizontal gridlines
      g.append('g')
        .selectAll('line')
        .data(yTemp.ticks(4))
        .join('line')
        .attr('x1', 0)
        .attr('x2', innerWidth)
        .attr('y1', (t) => yTemp(t))
        .attr('y2', (t) => yTemp(t))
        .attr('stroke', palette.grid)
        .attr('stroke-dasharray', '2,3');

      // Rain probability bars (right Y-axis)
      g.append('g')
        .selectAll('rect')
        .data(daily)
        .join('rect')
        .attr('x', (_d, i) => xCenter(i) - Math.min(xBand.bandwidth() * 0.34, 12))
        .attr('width', Math.min(xBand.bandwidth() * 0.68, 24))
        .attr('y', (d) => yRain(d.rainProbPct))
        .attr('height', (d) => Math.max(0, innerHeight - yRain(d.rainProbPct)))
        .attr('rx', 3)
        .attr('fill', palette.cyan)
        .attr('fill-opacity', isDark ? 0.22 : 0.18)
        .attr('stroke', palette.cyan)
        .attr('stroke-opacity', 0.45)
        .attr('stroke-width', 1);

      // Shaded area between Min & Max temperature
      const bandArea = d3
        .area<WeatherDailyPoint>()
        .x((_d, i) => xCenter(i))
        .y0((d) => yTemp(d.minTempC))
        .y1((d) => yTemp(d.maxTempC))
        .curve(d3.curveMonotoneX);

      g.append('path')
        .datum(daily)
        .attr('fill', palette.green)
        .attr('fill-opacity', isDark ? 0.14 : 0.1)
        .attr('d', bandArea);

      // Max temp line
      const maxLine = d3
        .line<WeatherDailyPoint>()
        .x((_d, i) => xCenter(i))
        .y((d) => yTemp(d.maxTempC))
        .curve(d3.curveMonotoneX);

      g.append('path')
        .datum(daily)
        .attr('fill', 'none')
        .attr('stroke', palette.amber)
        .attr('stroke-width', 2.5)
        .attr('d', maxLine);

      // Min temp line
      const minLine = d3
        .line<WeatherDailyPoint>()
        .x((_d, i) => xCenter(i))
        .y((d) => yTemp(d.minTempC))
        .curve(d3.curveMonotoneX);

      g.append('path')
        .datum(daily)
        .attr('fill', 'none')
        .attr('stroke', palette.green)
        .attr('stroke-width', 2)
        .attr('stroke-dasharray', '4,3')
        .attr('d', minLine);

      // Data points & Max temp labels
      g.append('g')
        .selectAll('circle.max-pt')
        .data(daily)
        .join('circle')
        .attr('class', 'max-pt')
        .attr('cx', (_d, i) => xCenter(i))
        .attr('cy', (d) => yTemp(d.maxTempC))
        .attr('r', (_d, i) => (i === safeIdx ? 5 : 3.5))
        .attr('fill', palette.amber)
        .attr('stroke', palette.circleStroke)
        .attr('stroke-width', 1.5);

      g.append('g')
        .selectAll('text.max-lbl')
        .data(daily)
        .join('text')
        .attr('class', 'max-lbl')
        .attr('x', (_d, i) => xCenter(i))
        .attr('y', (d) => yTemp(d.maxTempC) - 9)
        .attr('text-anchor', 'middle')
        .attr('fill', palette.labelPrimary)
        .style('font-family', '"JetBrains Mono", monospace')
        .style('font-size', '10px')
        .style('font-weight', '600')
        .text((d) => `${d.maxTempC}°`);

      g.append('g')
        .selectAll('circle.min-pt')
        .data(daily)
        .join('circle')
        .attr('class', 'min-pt')
        .attr('cx', (_d, i) => xCenter(i))
        .attr('cy', (d) => yTemp(d.minTempC))
        .attr('r', (_d, i) => (i === safeIdx ? 4.5 : 3))
        .attr('fill', palette.green)
        .attr('stroke', palette.circleStroke)
        .attr('stroke-width', 1.5);

      // Left axis (°C)
      const leftAxis = d3
        .axisLeft(yTemp)
        .ticks(4)
        .tickFormat((v) => `${v}°`);
      const leftAxisG = g.append('g').call(leftAxis);
      leftAxisG.select('.domain').remove();
      leftAxisG.selectAll('.tick line').remove();
      leftAxisG
        .selectAll('text')
        .attr('fill', palette.labelMuted)
        .style('font-family', '"JetBrains Mono", monospace')
        .style('font-size', '10px');

      // Right axis (Rain %)
      const rightAxis = d3
        .axisRight(yRain)
        .tickValues([0, 50, 100])
        .tickFormat((v) => `${v}%`);
      const rightAxisG = g
        .append('g')
        .attr('transform', `translate(${innerWidth},0)`)
        .call(rightAxis);
      rightAxisG.select('.domain').remove();
      rightAxisG.selectAll('.tick line').remove();
      rightAxisG
        .selectAll('text')
        .attr('fill', palette.cyan)
        .style('font-family', '"JetBrains Mono", monospace')
        .style('font-size', '10px');
    } else {
      const maxWind = Math.max(
        24,
        (d3.max(daily, (d) => Math.max(d.windSpeedKmh, d.windGustKmh)) ?? 20) + 4
      );
      const yWind = d3
        .scaleLinear()
        .domain([0, Math.ceil(maxWind / 5) * 5])
        .range([innerHeight, 0]);

      const yHumidity = d3
        .scaleLinear()
        .domain([0, 100])
        .range([innerHeight, 0]);

      // Horizontal gridlines
      g.append('g')
        .selectAll('line')
        .data(yWind.ticks(4))
        .join('line')
        .attr('x1', 0)
        .attr('x2', innerWidth)
        .attr('y1', (t) => yWind(t))
        .attr('y2', (t) => yWind(t))
        .attr('stroke', palette.grid)
        .attr('stroke-dasharray', '2,3');

      // 15 km/h Spray Drift Reference Threshold
      const driftY = yWind(15);
      g.append('line')
        .attr('x1', 0)
        .attr('x2', innerWidth)
        .attr('y1', driftY)
        .attr('y2', driftY)
        .attr('stroke', palette.amber)
        .attr('stroke-width', 1.25)
        .attr('stroke-dasharray', '5,3');

      g.append('text')
        .attr('x', innerWidth - 2)
        .attr('y', driftY - 5)
        .attr('text-anchor', 'end')
        .attr('fill', palette.amber)
        .style('font-family', '"DM Sans", sans-serif')
        .style('font-size', '10px')
        .style('font-weight', '600')
        .text('15 km/h drift limit');

      // Humidity bars/area (right Y-axis)
      const humArea = d3
        .area<WeatherDailyPoint>()
        .x((_d, i) => xCenter(i))
        .y0(innerHeight)
        .y1((d) => yHumidity(d.humidityPct))
        .curve(d3.curveMonotoneX);

      g.append('path')
        .datum(daily)
        .attr('fill', palette.cyan)
        .attr('fill-opacity', isDark ? 0.14 : 0.1)
        .attr('d', humArea);

      const humLine = d3
        .line<WeatherDailyPoint>()
        .x((_d, i) => xCenter(i))
        .y((d) => yHumidity(d.humidityPct))
        .curve(d3.curveMonotoneX);

      g.append('path')
        .datum(daily)
        .attr('fill', 'none')
        .attr('stroke', palette.cyan)
        .attr('stroke-width', 2)
        .attr('stroke-dasharray', '4,3')
        .attr('d', humLine);

      // Sustained wind speed line
      const windLine = d3
        .line<WeatherDailyPoint>()
        .x((_d, i) => xCenter(i))
        .y((d) => yWind(d.windSpeedKmh))
        .curve(d3.curveMonotoneX);

      g.append('path')
        .datum(daily)
        .attr('fill', 'none')
        .attr('stroke', palette.green)
        .attr('stroke-width', 2.5)
        .attr('d', windLine);

      // Wind points & km/h labels
      g.append('g')
        .selectAll('circle.wind-pt')
        .data(daily)
        .join('circle')
        .attr('class', 'wind-pt')
        .attr('cx', (_d, i) => xCenter(i))
        .attr('cy', (d) => yWind(d.windSpeedKmh))
        .attr('r', (_d, i) => (i === safeIdx ? 5 : 3.5))
        .attr('fill', (d) => (d.windSpeedKmh > 15 ? palette.red : palette.green))
        .attr('stroke', palette.circleStroke)
        .attr('stroke-width', 1.5);

      g.append('g')
        .selectAll('text.wind-lbl')
        .data(daily)
        .join('text')
        .attr('class', 'wind-lbl')
        .attr('x', (_d, i) => xCenter(i))
        .attr('y', (d) => yWind(d.windSpeedKmh) - 9)
        .attr('text-anchor', 'middle')
        .attr('fill', palette.labelPrimary)
        .style('font-family', '"JetBrains Mono", monospace')
        .style('font-size', '10px')
        .style('font-weight', '600')
        .text((d) => `${d.windSpeedKmh}`);

      // Left axis (km/h)
      const leftAxis = d3
        .axisLeft(yWind)
        .ticks(4)
        .tickFormat((v) => `${v}`);
      const leftAxisG = g.append('g').call(leftAxis);
      leftAxisG.select('.domain').remove();
      leftAxisG.selectAll('.tick line').remove();
      leftAxisG
        .selectAll('text')
        .attr('fill', palette.green)
        .style('font-family', '"JetBrains Mono", monospace')
        .style('font-size', '10px');

      // Right axis (Humidity %)
      const rightAxis = d3
        .axisRight(yHumidity)
        .tickValues([0, 50, 100])
        .tickFormat((v) => `${v}%`);
      const rightAxisG = g
        .append('g')
        .attr('transform', `translate(${innerWidth},0)`)
        .call(rightAxis);
      rightAxisG.select('.domain').remove();
      rightAxisG.selectAll('.tick line').remove();
      rightAxisG
        .selectAll('text')
        .attr('fill', palette.cyan)
        .style('font-family', '"JetBrains Mono", monospace')
        .style('font-size', '10px');
    }

    // Bottom X-axis (Days)
    const xAxis = d3.axisBottom(xBand).tickSize(0);
    const xAxisG = g
      .append('g')
      .attr('transform', `translate(0,${innerHeight + 8})`)
      .call(xAxis);
    xAxisG.select('.domain').remove();
    xAxisG
      .selectAll('text')
      .attr('fill', (_d, i) => (i === safeIdx ? palette.labelPrimary : palette.labelMuted))
      .style('font-family', '"DM Sans", sans-serif')
      .style('font-size', '11px')
      .style('font-weight', (_d, i) => (i === safeIdx ? '700' : '500'));

    // Interactive invisible hit zones for hover / tap selection
    g.append('g')
      .selectAll('rect.day-hit')
      .data(daily)
      .join('rect')
      .attr('class', 'day-hit')
      .attr('x', (_d, i) => (xBand(labels[i]) ?? 0) - 4)
      .attr('y', 0)
      .attr('width', xBand.bandwidth() + 8)
      .attr('height', innerHeight + 28)
      .attr('fill', 'transparent')
      .style('cursor', 'pointer')
      .on('mouseenter', (_event, d) => {
        const idx = daily.indexOf(d);
        if (idx >= 0) setSelectedIndex(idx);
      })
      .on('click', (_event, d) => {
        const idx = daily.indexOf(d);
        if (idx >= 0) setSelectedIndex(idx);
      });
  }, [daily, metricMode, selectedIndex, containerWidth, isDark]);

  const activeDay = daily[Math.min(selectedIndex, Math.max(daily.length - 1, 0))];
  const sprayMeta = activeDay ? getSprayMeta(activeDay.sprayStatus) : null;

  return (
    <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] overflow-hidden flex flex-col h-full">
      {/* Header */}
      <div className="p-5 sm:p-6 border-b border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-[#525E55] dark:text-[#A5B5AA]">
              <TrendingUp className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80]" />
              <span>{tr('7-Day Climate Trend', '७-दिवसीय हवामान कल')}</span>
            </div>
            <h3 className="text-lg font-bold text-[#18201B] dark:text-[#F1F5F2]">
              {locationName || tr('Local', 'स्थानिक')} {tr('Weekly Pattern', 'साप्ताहिक कल')}
            </h3>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#EEF2ED] dark:bg-[#131B16] border border-[#E4E6E0] dark:border-[#243329] shrink-0">
            <button
              type="button"
              onClick={() => setMetricMode('temp_rain')}
              className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                metricMode === 'temp_rain'
                  ? 'bg-white dark:bg-[#1E2C23] text-[#18201B] dark:text-[#F1F5F2] shadow-sm'
                  : 'text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2]'
              }`}
            >
              {tr('Temp & Rain', 'तापमान व पाऊस')}
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('wind_humidity')}
              className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                metricMode === 'wind_humidity'
                  ? 'bg-white dark:bg-[#1E2C23] text-[#18201B] dark:text-[#F1F5F2] shadow-sm'
                  : 'text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2]'
              }`}
            >
              {tr('Wind & RH', 'वारा व आर्द्रता')}
            </button>
          </div>
        </div>

        {/* Unboxed Inline Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#525E55] dark:text-[#A5B5AA]">
          {metricMode === 'temp_rain' ? (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#B45309] dark:bg-[#F59E0B] inline-block" />
                <span>{tr('Max °C', 'कमाल °C')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-[#1B5E3A] dark:border-[#4ADE80] inline-block" />
                <span>{tr('Min °C', 'किमान °C')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0284C7]/25 border border-[#0284C7]/50 dark:bg-[#38BDF8]/25 dark:border-[#38BDF8]/50 inline-block" />
                <span>{tr('Rain %', 'पाऊस %')}</span>
              </span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#1B5E3A] dark:bg-[#4ADE80] inline-block" />
                <span>{tr('Wind km/h', 'वारा km/h')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-[#B45309] dark:border-[#F59E0B] inline-block" />
                <span>{tr('15 km/h Drift Limit', '१५ km/h मर्यादा')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-[#0284C7] dark:border-[#38BDF8] inline-block" />
                <span>{tr('Humidity %', 'आर्द्रता %')}</span>
              </span>
            </>
          )}
        </div>
      </div>

      {/* D3 SVG Chart Body */}
      <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-4">
        {loading && daily.length === 0 ? (
          <div className="h-[256px] w-full rounded-lg bg-[#EEF2ED] dark:bg-[#1E2C23] animate-pulse" />
        ) : error && daily.length === 0 ? (
          <div className="h-[256px] flex items-center justify-center text-center text-xs text-[#525E55] dark:text-[#A5B5AA]">
            {tr(
              '7-day trend chart unavailable until weather loads.',
              'हवामान लोड होईपर्यंत ७-दिवसांचा तक्ता उपलब्ध नाही.'
            )}
          </div>
        ) : (
          <div ref={containerRef} className="w-full min-h-[256px]">
            <svg
              ref={svgRef}
              role="img"
              aria-label={`7-day ${
                metricMode === 'temp_rain'
                  ? 'temperature and rain probability'
                  : 'wind speed and relative humidity'
              } trend chart for ${locationName}`}
              className="w-full h-[256px] overflow-visible select-none"
            />
          </div>
        )}

        {/* Selected Day Readout Panel */}
        {activeDay && sprayMeta && (
          <div className="pt-4 border-t border-[#E4E6E0] dark:border-[#243329] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold text-[#18201B] dark:text-[#F1F5F2]">
                  {selectedIndex === 0 ? tr('Today', 'आज') : activeDay.dayName} · {activeDay.dateLabel}
                </span>
                <span aria-hidden="true" className="text-[#707D73] dark:text-[#8E9F94]">·</span>
                <span className="text-[#525E55] dark:text-[#A5B5AA]">{activeDay.conditionText}</span>
              </div>
              <span
                className={`inline-flex items-center gap-1 text-xs font-semibold ${sprayMeta.colorClass}`}
              >
                <sprayMeta.Icon className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {activeDay.sprayStatus === 'favorable'
                    ? tr('Favorable', 'अनुकूल')
                    : activeDay.sprayStatus === 'caution'
                    ? tr('Use Caution', 'सावधगिरी')
                    : tr('Avoid Spraying', 'फवारणी टाळा')}
                </span>
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2 text-xs">
              <div>
                <span className="text-[11px] text-[#707D73] dark:text-[#8E9F94] block">{tr('High / Low', 'कमाल / किमान')}</span>
                <span className="font-mono tabular-nums font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                  {activeDay.maxTempC}° / {activeDay.minTempC}°
                </span>
              </div>
              <div>
                <span className="text-[11px] text-[#707D73] dark:text-[#8E9F94] block">{tr('Rain Risk', 'पाऊस शक्यता')}</span>
                <span className="font-mono tabular-nums font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                  {activeDay.rainProbPct}% ({activeDay.rainQpfMm} mm)
                </span>
              </div>
              <div>
                <span className="text-[11px] text-[#707D73] dark:text-[#8E9F94] block">{tr('Wind / Gust', 'वारा / झोत')}</span>
                <span className="font-mono tabular-nums font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                  {activeDay.windSpeedKmh} / {activeDay.windGustKmh} km/h
                </span>
              </div>
              <div>
                <span className="text-[11px] text-[#707D73] dark:text-[#8E9F94] block">{tr('Humidity', 'आर्द्रता')}</span>
                <span className="font-mono tabular-nums font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                  {activeDay.humidityPct}%
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
