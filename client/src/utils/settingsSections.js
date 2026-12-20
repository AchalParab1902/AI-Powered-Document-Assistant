import { Bell, HardDrive, MonitorSmartphone, Palette, ShieldCheck, TriangleAlert, UserRound } from 'lucide-react';

// The pages under /settings, in the order of their tabs.
export const SETTINGS_SECTIONS = [
  { id: 'profile', label: 'Profile', icon: UserRound },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'security', label: 'Security', icon: ShieldCheck },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'usage', label: 'Storage & usage', icon: HardDrive },
  { id: 'devices', label: 'Active sessions', icon: MonitorSmartphone },
  { id: 'danger', label: 'Danger zone', icon: TriangleAlert, danger: true },
];
