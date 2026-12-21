import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { BOARD_SATELLITE_CATALOG, BoardSatelliteCatalogEntry, LiveWeatherSnapshot } from '@lemon/boards-sdk';
import { WeatherService } from './weather.service';

@ApiTags('Satellites')
@Controller('satellites')
export class SatellitesController {
  constructor(private readonly weather: WeatherService) {}

  @Get('catalog')
  @ApiOperation({ summary: 'List available and upcoming canvas satellite types' })
  listCatalog(): readonly BoardSatelliteCatalogEntry[] {
    return BOARD_SATELLITE_CATALOG;
  }

  @Get('weather')
  @ApiOperation({ summary: 'Fetch live cached weather snapshot for the Weather Satellite (Open-Meteo proxy)' })
  @ApiQuery({ name: 'location', required: false, description: 'City name (default: Москва)' })
  @ApiQuery({ name: 'refresh', required: false, description: 'Bypass cache when "1" or "true"' })
  getWeather(
    @Query('location') location?: string,
    @Query('refresh') refresh?: string,
  ): Promise<LiveWeatherSnapshot> {
    const force = refresh === '1' || refresh === 'true';
    return this.weather.getCurrentWeather(location, force);
  }
}
