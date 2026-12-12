export const presets = {
  'line-chart': 'Line chart',
  'area-chart': 'Area chart',
  'bar-chart': 'Bar chart',
  'pie-chart': 'Pie chart',
  'radial-chart': 'Radial chart',
  sparkline: 'Sparkline',
  'scatter-chart': 'Scatter chart',
  'chart-tooltip': 'Chart tooltip',
  'chart-legend': 'Chart legend',
  'chart-theme': 'Chart theme',
} as const;

export type Preset = keyof typeof presets;

