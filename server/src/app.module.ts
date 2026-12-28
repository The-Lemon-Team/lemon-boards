import { Module } from '@nestjs/common';
import { ActorsController } from './actors/actors.controller';
import { ActorsService } from './actors/actors.service';
import { ArtifactsController } from './artifacts/artifacts.controller';
import { ArtifactsRepository } from './artifacts/artifacts.repository';
import { ArtifactsService } from './artifacts/artifacts.service';
import { BoardAccessService } from './boards/board-access.service';
import { BoardEventsService } from './boards/board-events.service';
import { BoardFoldersController } from './boards/board-folders.controller';
import { BoardsController } from './boards/boards.controller';
import { BoardsMcpExecutor } from './mcp/boards-mcp.executor';
import { BoardsMcpController } from './mcp/boards-mcp.controller';
import { BoardsRepository } from './boards/boards.repository';
import { BoardsSeedService } from './boards/boards.seed.service';
import { BoardsService } from './boards/boards.service';
import { NotesController } from './boards/notes.controller';
import { NotesCommentsService } from './boards/notes-comments.service';
import { NotesLikesService } from './boards/notes-likes.service';
import { NotesService } from './boards/notes.service';
import { DatabaseModule } from './database/database.module';
import { HealthController } from './health.controller';
import { MediaIntegrationService } from './integrations/media-integration.service';
import { MediaController } from './integrations/media.controller';
import { SeasonsIntegrationService } from './integrations/seasons-integration.service';
import { TimelinesCompatController } from './integrations/timelines-compat.controller';
import { TimelinesImportService } from './integrations/timelines-import.service';
import { TimelinesIntegrationService } from './integrations/timelines-integration.service';
import { QuestsController } from './quests/quests.controller';
import { QuestsPredictorBridgeService } from './quests/quests-predictor-bridge.service';
import { QuestsRepository } from './quests/quests.repository';
import { QuestsService } from './quests/quests.service';
import { QuestsTasksBridgeService } from './quests/quests-tasks-bridge.service';
import { SeedMediaService } from './seed-media/seed-media.service';

@Module({
  imports: [DatabaseModule],
  controllers: [
    HealthController,
    BoardFoldersController,
    BoardsController,
    NotesController,
    ActorsController,
    MediaController,
    BoardsMcpController,
    TimelinesCompatController,
    QuestsController,
    ArtifactsController,
  ],
  providers: [
    BoardsRepository,
    BoardAccessService,
    BoardEventsService,
    ActorsService,
    SeasonsIntegrationService,
    TimelinesIntegrationService,
    TimelinesImportService,
    MediaIntegrationService,
    SeedMediaService,
    BoardsService,
    NotesService,
    NotesLikesService,
    NotesCommentsService,
    BoardsSeedService,
    QuestsRepository,
    QuestsTasksBridgeService,
    QuestsPredictorBridgeService,
    QuestsService,
    ArtifactsRepository,
    ArtifactsService,
    BoardsMcpExecutor,
  ],
})
export class AppModule {}
