import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  dumpPerfReportToDisk,
  getPerfTelemetrySnapshot,
  resetPerfTelemetry,
} from './common/perf-telemetry';
import { DatabaseService } from './database/database.service';
import { ActorsService } from './actors/actors.service';
import { MediaIntegrationService } from './integrations/media-integration.service';
import { SeasonsIntegrationService } from './integrations/seasons-integration.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly db: DatabaseService,
    private readonly actors: ActorsService,
    private readonly seasons: SeasonsIntegrationService,
    private readonly media: MediaIntegrationService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Health check for Lemon Boards API and connected neurons' })
  async getHealth() {
    const [actorsStatus, seasonsStatus, mediaStatus] = await Promise.all([
      this.actors.getStatus(),
      this.seasons.getStatus(),
      this.media.getStatus(),
    ]);
    return {
      status: this.db.isAvailable ? 'ok' : 'degraded',
      service: 'lemon-boards-api',
      dbConnected: this.db.isAvailable,
      actors: actorsStatus,
      seasons: seasonsStatus,
      mediaHub: mediaStatus,
      timestamp: new Date().toISOString(),
    };
  }

  @Get('perf')
  @ApiOperation({ summary: 'Performance telemetry snapshot (enabled via PERF_LOG_ENABLED=1)' })
  getPerfSnapshot() {
    return getPerfTelemetrySnapshot();
  }

  @Post('perf/reset')
  @ApiOperation({ summary: 'Reset in-memory performance telemetry counters' })
  resetPerf() {
    resetPerfTelemetry();
    return { reset: true, timestamp: new Date().toISOString() };
  }

  @Post('perf/dump')
  @ApiOperation({ summary: 'Persist a combined FE+BE performance snapshot into .verify/perf-reports/' })
  dumpPerf(@Body() body: { label?: string; url?: string; frontend?: unknown }) {
    return dumpPerfReportToDisk(body ?? {});
  }
}
