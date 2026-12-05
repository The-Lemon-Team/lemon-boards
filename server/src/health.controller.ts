import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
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
}
