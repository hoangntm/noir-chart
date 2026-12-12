// Plain data so the same fixtures can drive either adapter, SSR and no-JavaScript snapshots.
export const series = [
  { key: 'desktop', label: 'Desktop' },
  { key: 'mobile', label: 'Mobile' },
] as const;

export const visits = [
  { month: 'Jan', desktop: 36, mobile: 22 },
  { month: 'Feb', desktop: 53, mobile: 32 },
  { month: 'Mar', desktop: 45, mobile: 40 },
  { month: 'Apr', desktop: 76, mobile: 35 },
  { month: 'May', desktop: 52, mobile: 57 },
  { month: 'Jun', desktop: 88, mobile: 49 },
  { month: 'Jul', desktop: 72, mobile: 62 },
  { month: 'Aug', desktop: 94, mobile: 68 },
];

export const barData = visits.map(({ month, desktop, mobile }, index) => ({
  month,
  desktop: index % 3 === 0 ? -desktop : desktop,
  mobile,
}));

export const shares = [
  { name: 'Direct', value: 42 },
  { name: 'Search', value: 26 },
  { name: 'Referral', value: 19 },
  { name: 'Social', value: 13 },
];

export const progress = [
  { name: 'Read', value: 78 },
  { name: 'Write', value: 55 },
  { name: 'Review', value: 34 },
];

export const trend = [18, 21, 19, 29, 25, 33, 39, 35, 44, 42, 53, 49, 60, 58, 65];

export const samples = [
  { x: 32, desktop: 51, mobile: 61 },
  { x: 7, desktop: 19, mobile: 29 },
  { x: 14, desktop: 38, mobile: 27 },
  { x: 27, desktop: 42, mobile: 51 },
  { x: 21, desktop: 58, mobile: 45 },
  { x: 42, desktop: 57, mobile: 78 },
  { x: 49, desktop: 84, mobile: 66 },
  { x: 35, desktop: 71, mobile: 46 },
];
