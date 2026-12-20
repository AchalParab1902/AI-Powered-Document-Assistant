// A readable name for the browser that sent a request, from its User-Agent
// header. A hint for the user only: any program can send any text.
// Order matters: Edge also calls itself Chrome, and Chrome calls itself Safari.
const BROWSERS = [
  [/\bEdg(e|A|iOS)?\//, 'Edge'],
  [/\b(OPR|Opera)\//, 'Opera'],
  [/\bSamsungBrowser\//, 'Samsung Internet'],
  [/\b(Firefox|FxiOS)\//, 'Firefox'],
  [/\b(Chrome|CriOS|HeadlessChrome)\//, 'Chrome'],
  [/\bSafari\//, 'Safari'],
];
const SYSTEMS = [
  [/iPhone/, 'iPhone', 'mobile'],
  [/iPad/, 'iPad', 'tablet'],
  [/Android.*Mobile/, 'Android', 'mobile'],
  [/Android/, 'Android', 'tablet'],
  [/Windows/, 'Windows', 'desktop'],
  [/CrOS/, 'ChromeOS', 'desktop'],
  [/Macintosh|Mac OS X/, 'Mac', 'desktop'],
  [/Linux/, 'Linux', 'desktop'],
];

// Returns { device: 'Chrome on Windows', kind: 'desktop' }.
export function describeDevice(userAgent) {
  const text = String(userAgent ?? '').slice(0, 500);
  const browser = BROWSERS.find(([pattern]) => pattern.test(text))?.[1];
  const [, system, kind = 'unknown'] = SYSTEMS.find(([pattern]) => pattern.test(text)) ?? [];
  return { device: browser && system ? `${browser} on ${system}` : (browser ?? system ?? 'Unknown device'), kind };
}
