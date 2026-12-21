import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ResolvedWeatherView } from './satellite-weather.service';

@Component({
  selector: 'app-board-satellite-weather-body',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board-satellite-weather-body.component.html',
})
export class BoardSatelliteWeatherBodyComponent {
  readonly weather = input.required<ResolvedWeatherView>();
  readonly active = input(false);
  readonly dragging = input(false);

  readonly signalClass = computed(() => {
    const w = this.weather();
    if (w.condition === 'CLEAR') return w.isDay ? 'sat-wx--sunny' : 'sat-wx--moon';
    if (w.condition === 'PARTLY_CLOUDY') return 'sat-wx--partly';
    if (w.condition === 'CLOUDY') return 'sat-wx--cloudy';
    if (w.condition === 'FOG') return 'sat-wx--fog';
    if (w.condition === 'RAIN') return 'sat-wx--rain';
    if (w.condition === 'STORM') return 'sat-wx--storm';
    return 'sat-wx--snow';
  });

  readonly tempLabel = computed(() => {
    const t = this.weather().temperatureC;
    return t > 0 ? `+${t}°` : `${t}°`;
  });

  readonly tooltip = computed(() => {
    const w = this.weather();
    return `${w.icon} ${w.label} ${this.tempLabel()} · ${w.locationName} (клик — настройки, перетаскивание — новая орбита)`;
  });
}
