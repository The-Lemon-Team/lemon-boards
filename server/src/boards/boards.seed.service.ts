import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { CreateNoteInput } from '@lemon/boards-sdk';
import { SEED_IDENTITY } from '../common/request-context';
import { DatabaseService } from '../database/database.service';
import { SeedMediaService } from '../seed-media/seed-media.service';
import { BoardsRepository } from './boards.repository';
import { BoardsService } from './boards.service';
import { NotesService } from './notes.service';

interface SeedNote extends CreateNoteInput {
  tags?: string[];
}

@Injectable()
export class BoardsSeedService implements OnModuleInit {
  private readonly logger = new Logger(BoardsSeedService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly repo: BoardsRepository,
    private readonly boards: BoardsService,
    private readonly notes: NotesService,
    private readonly seedMedia: SeedMediaService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!this.db.isAvailable) return;
    try {
      const media = await this.seedMedia.ensureSeedMedia();
      if ((await this.repo.countBoards()) > 0) return;
      this.logger.log('Empty boards database — seeding the Lemon Boards demo stand.');

      await this.boards.createBoard(
        {
          title: 'Рабочая доска · Идеи',
          slug: 'ideas',
          description:
            'Живая доска команды: идеи, ссылки на TimeLines, медиа и чек-листы. Публичная и открыта персонажам.',
          width: 1920,
          height: 1080,
          privacy: 'PUBLIC',
          allowAgents: true,
          defaultActorId: 'actor-alexey',
          towerElement: 'EARTH',
          isDefault: true,
          seasonsEnabled: false,
          style: { preset: 'pastel-day' },
        },
        SEED_IDENTITY,
      );

      const ideas: SeedNote[] = [
        {
          x: 280,
          y: 450,
          style: 'MESSAGE',
          accentColor: 'lavender',
          actorId: 'actor-alexey',
          workstationUser: 'ПК-1',
          isPinned: true,
          statusEmoji: '💡',
          content:
            '**LT-1**: доска должна оставаться живой. Клик по пустому месту — новая заметка, а закреплённые держим наверху.',
          tags: ['идеи', 'задачи'],
          linkTitle: 'TimeLines · Идеи',
          linkUrl: 'http://localhost:4210/timelines',
        },
        {
          x: 760,
          y: 430,
          style: 'CLUSTER',
          accentColor: 'mint',
          actorId: 'actor-alisa',
          workstationUser: 'ПК-2',
          content: 'Собрать облако тегов: интерфейс, персонажи, сезоны, плеер и прогресс задач.',
          tags: ['ИИ-агенты', 'Интерфейс', 'Заметки'],
        },
        {
          x: 1240,
          y: 450,
          style: 'STICKY',
          accentColor: 'lemon',
          actorId: 'actor-easy',
          workstationUser: 'ПК-3',
          hasPin: false,
          content: 'Плеер: один клик — и музыка играет. Видео и фото открываются в той же карточке.',
          tags: ['плеер'],
        },
        {
          x: 280,
          y: 900,
          style: 'TODO',
          accentColor: 'peach',
          actorId: 'actor-professor',
          workstationUser: 'ПК-1',
          content: 'Чек-лист запуска доски',
          tags: ['задачи', 'релиз'],
          todoItems: [
            { title: 'Собрать заметки с ПК-1 и ПК-2', completed: true, priority: 'HIGH' },
            { title: 'Прикрепить медиа-плеер к доске', completed: true, priority: 'MEDIUM' },
            { title: 'Проверить прогресс todo-бара', completed: false, priority: 'HIGH' },
            { title: 'Связать доску с lemon-seasons-neurons', completed: false, priority: 'MEDIUM' },
            { title: 'Открыть allowAgents для публичной доски', completed: false, priority: 'LOW' },
          ],
        },
        {
          x: 760,
          y: 900,
          style: 'PHOTO',
          accentColor: 'sky',
          actorId: 'actor-ansy',
          workstationUser: 'ПК-2',
          content: 'Настроение доски: пастельный город на рассвете.',
          tags: ['настроение', 'дизайн'],
          media: [
            {
              url: media.imageUrl,
              kind: 'IMAGE',
              mimeType: 'image/svg+xml',
              filename: 'lemon-boards-demo.svg',
              caption: 'Пастельный город · рассвет',
            },
          ],
        },
        {
          x: 1240,
          y: 900,
          style: 'AUDIO',
          accentColor: 'rose',
          actorId: 'actor-yunosha',
          workstationUser: 'ПК-3',
          content: 'Тихий фон для работы: включи и не отвлекайся.',
          tags: ['музыка', 'фокус'],
          media: [
            {
              url: media.audioUrl,
              kind: 'AUDIO',
              mimeType: 'audio/wav',
              filename: 'lemon-boards-ambient.wav',
              caption: 'Эмбиент · 6 секунд',
              durationSeconds: 6,
            },
          ],
        },
      ];

      for (const note of ideas) {
        await this.notes.createNote('ideas', note, SEED_IDENTITY, { skipSeasonsSync: true });
      }

      await this.boards.createBoard(
        {
          title: 'Личный дневник',
          slug: 'personal',
          description:
            'Приватная доска: заметки видны только владельцу, а AI-агенты и MCP полностью отключены.',
          width: 1440,
          height: 900,
          privacy: 'PRIVATE',
          allowAgents: false,
          defaultActorId: 'actor-alexey',
          seasonsEnabled: false,
          style: { preset: 'midnight-ink' },
        },
        SEED_IDENTITY,
      );

      await this.notes.createNote(
        'personal',
        {
          x: 720,
          y: 430,
          style: 'MESSAGE',
          accentColor: 'lavender',
          actorId: 'actor-alexey',
          workstationUser: 'ПК-1',
          isPinned: true,
          statusEmoji: '🔒',
          content:
            'Личное. Здесь можно хранить мысли и ссылки: доска закрыта для агентов, MCP и токенов — как приватный дневник в TimeLines.',
          tags: ['личное', 'приватность'],
        },
        SEED_IDENTITY,
        { skipSeasonsSync: true },
      );

      this.logger.log('Lemon Boards demo seed created (ideas + personal).');
    } catch (err) {
      this.logger.warn(`Seeding skipped: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
