import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Sun,
} from 'lucide-react';
import type { WeatherInfo } from '../types';

export function WeatherIcon({
  icon,
  className = 'w-6 h-6',
}: {
  icon: WeatherInfo['icon'];
  className?: string;
}) {
  switch (icon) {
    case 'sun':
      return <Sun className={`${className} text-amber-500`} />;
    case 'partly-cloudy':
      return <CloudSun className={`${className} text-amber-500`} />;
    case 'cloudy':
      return <Cloud className={`${className} text-slate-500`} />;
    case 'fog':
      return <CloudFog className={`${className} text-slate-400`} />;
    case 'drizzle':
      return <CloudDrizzle className={`${className} text-sky-500`} />;
    case 'rain':
      return <CloudRain className={`${className} text-sky-600`} />;
    case 'snow':
      return <CloudSnow className={`${className} text-cyan-500`} />;
    case 'storm':
      return <CloudLightning className={`${className} text-indigo-600`} />;
  }
}
